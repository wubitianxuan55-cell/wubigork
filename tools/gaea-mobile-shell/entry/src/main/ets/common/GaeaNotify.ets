import hilog from '@ohos.hilog'
import preferences from '@ohos.data.preferences'
import { BusinessError } from '@kit.BasicServicesKit'
import { common, wantAgent } from '@kit.AbilityKit'
import { backgroundTaskManager } from '@kit.BackgroundTasksKit'
import { notificationManager } from '@kit.NotificationKit'
import notification from '@ohos.notification'
import { LOG_DOMAIN, LOG_TAG } from './GaeaNet'

// 后台任务提醒 + 为它服务的长时任务（2026-12-21）。
//
// 纯血鸿蒙没有 Web Push，壳一退后台页面 JS 立即冻结；挂上系统长时任务（continuous task，
// 类型 dataTransfer）之后页面照常运行、console 照常回传（真机两组对照钉死）。所以：
//   页面报「有会话在跑」（见 gaea-desktop 的 client/mobile/shellBridge.ts）→ 退后台时
//   挂长时任务；一轮答完 / 开始等审批时页面经 console 报上来 → 壳发一条本地通知，点它
//   回到那个会话（want.parameters.sessionId → EntryAbility → Index → 网页打开会话）。
//   人正看着（前台）一律不发——同类手机端的「在场不提醒」。
// 在跑数归零后留一口气（最后的消息落地）再摘任务；回前台即摘。
//
// 长时任务挂上时系统通知栏常驻一条「Gaea 正在后台运行」，由系统画。
// module.json5 的 ability 必须声明 backgroundModes: ["dataTransfer"]，否则
// startBackgroundRunning 报 9800005「bgMode is invalid」。

const BUNDLE: string = 'com.gaea.shell'
const ABILITY: string = 'EntryAbility'
// 一轮不足这个时长就答完的不提醒——刚退后台就答完的短问答是噪音（同类件有的取 30 秒，本件取 10 秒）
const MIN_TURN_MS: number = 10000
// 退后台不足这个时长发生的事件不提醒（切出去看一眼就回来的那种）
const MIN_BACKGROUND_MS: number = 3000
// 在跑数归零后留给最后几条消息落地的时间
const DRAIN_MS: number = 1500
  // 通知在通知栏里最多留这么久
const NOTIFY_LIFETIME_MS: number = 12 * 60 * 60 * 1000
// 同一会话的「在等你确认」两次提醒之间的最短间隔：一个多步流程会被连着问好几次，
// 23 秒里叠了三条同名通知（2026-12-21 真机）。再来的更新那一条，不另起、不响
const ASK_REPEAT_MS: number = 2 * 60 * 1000
// 通知授权「问过了」的落盘标记（与相机 / 麦克风预申请同一个 preferences 文件）
const PREF_NAME: string = 'gaea_shell'
const KEY_NOTIFY_ASKED: string = 'notify_asked'

export class GaeaNotify {
  private static busyCount: number = 0
  private static inBackground: boolean = false
  private static backgroundAt: number = 0
  private static keeping: boolean = false
  private static keepContext: common.UIAbilityContext | null = null
  private static drainTimer: number = -1
  // 长时任务的操作串行链与代次号、系统侧「任务真挂着」的账面（见 startKeeping）
  private static keepSeq: number = 0
  private static keepChain: Promise<void> = Promise.resolve()
  private static taskUp: boolean = false
  // 通知与 WantAgent 共用的序号：每条通知各一个 requestCode，互不覆盖
  private static code: number = 1000
  // 各会话上一次报「在等你确认」的时刻
  private static lastAsk: Map<string, number> = new Map<string, number>()

  // 本地通知要用户在系统弹窗里点一次「允许」。只在首次页面就绪时问一次，拒了不再纠缠
  static async requestOnce(ctx: common.UIAbilityContext): Promise<void> {
    let store: preferences.Preferences
    try {
      store = preferences.getPreferencesSync(ctx, { name: PREF_NAME })
    } catch (e) {
      return
    }
    try {
      if (store.getSync(KEY_NOTIFY_ASKED, false) === true) {
        return
      }
      // 先落「问过了」再问：弹窗期间进程被杀，也不至于此后每次启动都纠缠
      store.putSync(KEY_NOTIFY_ASKED, true)
      store.flushSync()
    } catch (e) {
      return
    }
    try {
      const enabled: boolean = await notificationManager.isNotificationEnabled()
      if (enabled) {
        return
      }
      await notificationManager.requestEnableNotification(ctx)
      hilog.info(LOG_DOMAIN, LOG_TAG, 'notifications enabled by the user')
    } catch (e) {
      // 用户拒了（1600004）或系统不让问：后台提醒就没有，其余照常
      hilog.info(LOG_DOMAIN, LOG_TAG, 'notifications not enabled: %{public}s', JSON.stringify(e))
    }
  }

  // 页面报上来的在跑会话数
  static setBusy(count: number): void {
    const before: number = GaeaNotify.busyCount
    GaeaNotify.busyCount = count > 0 ? count : 0
    if (GaeaNotify.busyCount !== before) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'busy sessions %{public}d -> %{public}d', before, GaeaNotify.busyCount)
    }
    if (GaeaNotify.inBackground && GaeaNotify.busyCount === 0 && GaeaNotify.keeping) {
      GaeaNotify.cancelDrain()
      GaeaNotify.drainTimer = setTimeout(() => {
        GaeaNotify.drainTimer = -1
        if (GaeaNotify.inBackground && GaeaNotify.busyCount === 0) {
          GaeaNotify.release()
        }
      }, DRAIN_MS)
    }
  }

  static onBackground(ctx: common.UIAbilityContext): void {
    GaeaNotify.inBackground = true
    GaeaNotify.backgroundAt = Date.now()
    // 只有页面说「有任务在跑」才值得挂：没任务时退后台照常冻结，不占系统资源
    if (GaeaNotify.busyCount > 0) {
      GaeaNotify.hold(ctx)
    }
  }

  static onForeground(ctx: common.UIAbilityContext): void {
    GaeaNotify.inBackground = false
    GaeaNotify.cancelDrain()
    GaeaNotify.release()
  }

  // 页面报上来的事件：一轮答完（done）/ 开始等审批或提问（ask）
  static event(ctx: common.UIAbilityContext, kind: string, sessionId: string, title: string, turnMs: number): void {
    if (!GaeaNotify.inBackground) {
      return
    }
    if (Date.now() - GaeaNotify.backgroundAt < MIN_BACKGROUND_MS) {
      return
    }
    if (kind !== 'ask' && kind !== 'done') {
      return
    }
    if (kind === 'done' && turnMs >= 0 && turnMs < MIN_TURN_MS) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'turn finished too fast to notify (%{public}d ms)', turnMs)
      return
    }
    const headline: string = kind === 'ask' ? '在等你确认' : '回答完成'
    if (kind === 'ask') {
      const last: number = GaeaNotify.lastAsk.get(sessionId) ?? 0
      if (Date.now() - last < ASK_REPEAT_MS) {
        hilog.info(LOG_DOMAIN, LOG_TAG, 'ask for this session reminded a moment ago, not repeated')
        return
      }
      GaeaNotify.lastAsk.set(sessionId, Date.now())
    }
    GaeaNotify.post(ctx, GaeaNotify.capped(title === '' ? 'Gaea' : title), headline, sessionId, kind)
  }

  // 标题是页面报上来的：截到通知标题的现实长度，伪造 / 超长的标题不该撑爆通知栏
  private static capped(title: string): string {
    return title.length > 60 ? title.slice(0, 60) : title
  }

  // 通知 id 按「类型 + 会话」固定：同一会话的同类通知来了就是更新那一条（系统按 id 覆盖）
  private static idOf(kind: string, sessionId: string): number {
    let hash: number = kind === 'ask' ? 17 : 31
    for (let i = 0; i < sessionId.length; i++) {
      hash = (hash * 31 + sessionId.charCodeAt(i)) % 2000000000
    }
    return hash + 1
  }

  private static post(ctx: common.UIAbilityContext, title: string, text: string, sessionId: string, kind: string): void {
    const code: number = ++GaeaNotify.code
    // 点通知回到壳时带上的参数：EntryAbility.takeOpenWant 读它
    const target: Record<string, Object> = { 'sessionId': sessionId } as Record<string, Object>
    const info: wantAgent.WantAgentInfo = {
      wants: [{ bundleName: BUNDLE, abilityName: ABILITY, parameters: target }],
      actionType: wantAgent.OperationType.START_ABILITY,
      requestCode: code,
      actionFlags: [wantAgent.WantAgentFlags.ONE_TIME_FLAG]
    }
    wantAgent.getWantAgent(info).then((agent: object) => {
      const request: notificationManager.NotificationRequest = {
        id: GaeaNotify.idOf(kind, sessionId),
        content: {
          // 这两枚枚举名以 SDK 声明为准（2026-12-21 编译器两次纠偏）：内容类型是
          // notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT；槽位类型是
          // @ohos.notification 的 SlotType（与 notificationManager 下的同名枚举不是同一个类型）
          notificationContentType: notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,
          normal: { title: title, text: text, additionalText: 'Gaea' }
        },
        slotType: notification.SlotType.SERVICE_INFORMATION,
        wantAgent: agent,
        tapDismissed: true,
        isAlertOnce: true,
        autoDeletedTime: Date.now() + NOTIFY_LIFETIME_MS
      }
      return notificationManager.publish(request)
    }).then((): void => {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'notification posted: %{public}s (%{public}s)', text, title)
    }).catch((err: BusinessError) => {
      // 没授权（1600004）或系统拒绝：只记一行，下次事件再试
      hilog.warn(LOG_DOMAIN, LOG_TAG, 'notification not posted: %{public}d %{public}s', err.code, err.message)
    })
  }

  private static cancelDrain(): void {
    if (GaeaNotify.drainTimer !== -1) {
      clearTimeout(GaeaNotify.drainTimer)
      GaeaNotify.drainTimer = -1
    }
  }

  private static hold(ctx: common.UIAbilityContext): void {
    if (GaeaNotify.keeping) {
      return
    }
    GaeaNotify.keeping = true
    GaeaNotify.keepContext = ctx
    GaeaNotify.cancelDrain()
    const seq: number = ++GaeaNotify.keepSeq
    GaeaNotify.keepChain = GaeaNotify.keepChain.then((): Promise<void> => {
      return GaeaNotify.startKeeping(ctx, seq)
    })
  }

  // 长时任务的挂与摘都排进 keepChain 串行跑，配一个代次号（keepSeq）：退后台 → 马上
  // 回前台的快切里，release 在 hold 的 start 还没落地时就把账面清了、把代次推走了——
  // 没有这道闸时，release 的 stop 会赶在 start 前面跑（失败被当「任务本来就没有」吞掉），
  // 随后 start 落地把任务真挂上了，账面却是清的，busyCount 归零也再没人去摘它：
  // DATA_TRANSFER 就此常驻到进程死。落地时核对代次，过期就当场补摘。
  private static startKeeping(ctx: common.UIAbilityContext, seq: number): Promise<void> {
    // 排到这一步时账面已翻篇（期间 release 过）：这场 hold 作废，release 自己会摘
    if (seq !== GaeaNotify.keepSeq) {
      return Promise.resolve()
    }
    const info: wantAgent.WantAgentInfo = {
      wants: [{ bundleName: BUNDLE, abilityName: ABILITY }],
      actionType: wantAgent.OperationType.START_ABILITY,
      requestCode: 1,
      actionFlags: [wantAgent.WantAgentFlags.UPDATE_PRESENT_FLAG]
    }
    return wantAgent.getWantAgent(info).then((agent: object) => {
      return backgroundTaskManager.startBackgroundRunning(ctx, backgroundTaskManager.BackgroundMode.DATA_TRANSFER, agent)
    }).then((): Promise<void> => {
      GaeaNotify.taskUp = true
      if (seq !== GaeaNotify.keepSeq) {
        // 挂上这会儿账面已改成要摘（挂期间回过前台）：当场摘掉，别把任务留在后台
        return GaeaNotify.stopKeeping(ctx)
      }
      hilog.info(LOG_DOMAIN, LOG_TAG, 'continuous task started (%{public}d running)', GaeaNotify.busyCount)
      return Promise.resolve()
    }).catch((err: BusinessError): void => {
      if (seq === GaeaNotify.keepSeq) {
        // 现役 hold 没挂上：账面退回「没在挂」——同一轮里再来忙碌事件时 hold() 能重试
        //（任务并没挂着，taskUp 仍是 false，release 不会白向系统要一次停止）
        GaeaNotify.keeping = false
        hilog.warn(LOG_DOMAIN, LOG_TAG, 'continuous task not started: %{public}s', JSON.stringify(err))
      } else {
        // 过期 hold 的失败不用回写账面：release 已经清过了
        hilog.info(LOG_DOMAIN, LOG_TAG, 'stale hold aborted: %{public}s', JSON.stringify(err))
      }
    })
  }

  private static release(): void {
    if (!GaeaNotify.keeping) {
      return
    }
    GaeaNotify.keeping = false
    // 推走代次：还在链上的那场 hold 落地时核对不上，会自己把刚挂上的任务摘掉
    GaeaNotify.keepSeq++
    GaeaNotify.cancelDrain()
    const ctx: common.UIAbilityContext | null = GaeaNotify.keepContext
    GaeaNotify.keepContext = null
    if (ctx === null) {
      return
    }
    GaeaNotify.keepChain = GaeaNotify.keepChain.then((): Promise<void> => {
      return GaeaNotify.stopKeeping(ctx)
    })
  }

  // 摘长时任务：链上串行跑。账面（taskUp）说任务没挂着就不再向系统要一次失败；
  // 失败按「系统已先一步收走（低速传输判定等）」处理，记一行即可
  private static async stopKeeping(ctx: common.UIAbilityContext): Promise<void> {
    if (!GaeaNotify.taskUp) {
      return
    }
    try {
      await backgroundTaskManager.stopBackgroundRunning(ctx)
      hilog.info(LOG_DOMAIN, LOG_TAG, 'continuous task stopped')
    } catch (e) {
      hilog.info(LOG_DOMAIN, LOG_TAG, 'continuous task already gone: %{public}s', JSON.stringify(e))
    }
    GaeaNotify.taskUp = false
  }
}
