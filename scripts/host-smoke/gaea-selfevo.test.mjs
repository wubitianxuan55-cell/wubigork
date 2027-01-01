// gaea-selfevo.test.mjs — 模型自主反馈通道纯库回归（2026-12-25）：core.js 的
// 脱敏（V4 七条密钥形态 + 2026-12-26 审计补的漏网形态与不误换面）、签名归一化
// （NFKC/路径/数字/去空白/截断）、池开库（坏文件跳过、非常规文件名拒收）、盘是唯一真源
// （外部直接改盘后进程内的池跟着变、并入不抹夜间回写）、提交去重合并
// （occurrences/sessionIds 上限）、状态回写、prepareDraft 校验与 UTF-8 安全截断、
// ID 形态防路径穿越；宿主半边 apply：上下文 model 取自 agent.model.current()、
// connection 已在场时路由只注册一次、pool 端点现读盘。全程临时目录，不碰真池。
// 用法：node gaea-selfevo.test.mjs <plugins/gaea-selfevo/lib 目录>
import { mkdtempSync, rmSync, writeFileSync, readdirSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node gaea-selfevo.test.mjs <plugins/gaea-selfevo/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-selfevo-smoke-'))
setTimeout(() => { console.error('WATCHDOG: 测试 30s 内没跑完'); process.exit(3) }, 30_000).unref()

const core = await import(pathToFileURL(join(lib, 'core.js')).href)
let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }

// ── 脱敏 ───────────────────────────────────────────────────────────────
{
  const ghp = 'ghp_' + 'AbCdEf123456'.repeat(3)
  const aiza = 'AIza' + 'AbCdEf123456_-'.repeat(3).slice(0, 35)
  const cases = [
    // V4 七条
    ['sk- 形', '密钥是 sk-abcdef1234567890abcdef12 别外传', 'sk-abcdef1234567890abcdef12'],
    ['Bearer 形', 'Authorization: Bearer abcdef1234567890ab', 'abcdef1234567890ab'],
    ['api_key 形', 'api_key=abcdef123456 传了', 'abcdef123456'],
    ['password 形', 'password: hunter2secret', 'hunter2secret'],
    ['token 形', 'token=ghp_abcdef12345', 'ghp_abcdef12345'],
    ['AWS 形', 'AKIAIOSFODNN7EXAMPLE 是样例', 'AKIAIOSFODNN7EXAMPLE'],
    ['JWT 形', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.SflKxwRJSMeKKF2QT4', 'eyJhbGciOiJIUzI1NiJ9'],
    // 2026-12-26 审计补的漏网形态
    ['sk-proj 形（键里带连字符）', 'Incorrect API key provided: sk-proj-AbCdEf1234567890abcd', 'sk-proj-AbCdEf1234567890abcd'],
    ['sk-ant 形', 'key sk-ant-api03-AbCdEf1234567890abcdefghij', 'sk-ant-api03-AbCdEf1234567890abcdefghij'],
    ['BEARER 任意大小写', 'authorization: BEARER AbCdEf1234567890AbCdEf', 'AbCdEf1234567890AbCdEf'],
    ['Authorization 非 Bearer 方案', 'Authorization: ApiKey AbCdEf1234567890AbCdEf12', 'AbCdEf1234567890AbCdEf12'],
    ['Basic 方案', 'Authorization: Basic dXNlcjpwYXNzdzByZDEyMw==', 'dXNlcjpwYXNzdzByZDEyMw=='],
    ['AWS 临时键', 'ASIAIOSFODNN7EXAMPLE 是临时键', 'ASIAIOSFODNN7EXAMPLE'],
    ['Cookie 行', 'cookie: dsh_web_session=AbCdEf1234567890; path=/', 'dsh_web_session=AbCdEf1234567890'],
    ['中文标签 密钥', '启动密钥：AbCdEf1234567890 别外传', 'AbCdEf1234567890'],
    ['中文标签 令牌', '配对令牌: AbCdEf1234567890', 'AbCdEf1234567890'],
    ['中文标签 密码', "密码='AbCdEf1234567890'", 'AbCdEf1234567890'],
    ['xai 键', 'xai-AbCdEf1234567890AbCdEf123 泄了', 'xai-AbCdEf1234567890AbCdEf123'],
    ['GitHub 键', `token ${ghp}`, ghp],
    ['Google 键', `key=${aiza}&x=1`, aiza],
    ['Slack 键', 'xoxb-123456789012-AbCdEf123456', 'xoxb-123456789012-AbCdEf123456'],
    ['Stripe 键', 'sk_live_AbCdEf1234567890AbCd', 'sk_live_AbCdEf1234567890AbCd'],
    ['智谱形 id.secret', 'zai: a1b2c3d4e5f60718293a4b5c6d7e8f90.AbCdEf1234567890', 'a1b2c3d4e5f60718293a4b5c6d7e8f90.AbCdEf1234567890'],
    ['私钥块', '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAA\n-----END PRIVATE KEY-----\n后文', 'MIIEvQIBADANBgkqhkiG9w0BAQEFAA'],
    ['URL 查询串', 'GET https://api.x.com/v1?api_key=AbCdEf1234567890&x=1', 'AbCdEf1234567890'],
    ['URL 查询串 token', 'https://h/v1/chat?access_token=AbCdEf1234567890Ab', 'AbCdEf1234567890Ab'],
    ['启动命令行 --runtime-key', 'dsh web --runtime-key AbCdEf1234567890 --port 3094', 'AbCdEf1234567890'],
    ['启动命令行 --secret=', 'dsh web --secret=AbCdEf1234567890 --port 3094', 'AbCdEf1234567890'],
  ]
  for (const [name, text, secret] of cases) {
    const out = core.sanitizeText(text)
    check(`脱敏 ${name}`, !out.includes(secret) && out.includes('[REDACTED]'), out)
  }
  check('脱敏 无密钥文本原样', core.sanitizeText('普通描述文本123') === '普通描述文本123')
  // 留标签只换值：定位信息还在
  check('脱敏 留标签只换值', core.sanitizeText('api_key=abcdef1234567890') === 'api_key=[REDACTED]' && core.sanitizeText('启动密钥：AbCdEf1234567890') === '启动密钥：[REDACTED]')
  check('脱敏 URL 查询串留参数名与后续参数', core.sanitizeText('https://h/v1?api_key=AbCdEf1234567890&x=1') === 'https://h/v1?api_key=[REDACTED]&x=1')
  // 不该被误换的日常文本
  const keep = [
    '密码：请到设置里查看',
    'token: 的概念在这里',
    '用 Bearer 做鉴权',
    'fix(token): 修正解析',
    'cookie 的用法是保存会话状态',
    'sk-短',
    '文件 a1b2c3d4.1234 不涉及',
    '版本号 1.2.3 与 ghp_ 这类前缀的说明',
  ]
  for (const text of keep) check(`脱敏 不误换「${text.slice(0, 14)}」`, core.sanitizeText(text) === text, core.sanitizeText(text))
}

// ── UTF-8 安全截断 ──────────────────────────────────────────────────────
{
  check('截断 不劈汉字', core.truncateUtf8('字'.repeat(5000), 8192) === '字'.repeat(Math.floor(8192 / 3)))
  check('截断 不劈 emoji（4 字节）', core.truncateUtf8('😀'.repeat(3000), 8191) === '😀'.repeat(Math.floor(8191 / 4)))
  check('截断 不超上限的不动', core.truncateUtf8('abc', 8192) === 'abc' && core.truncateUtf8('', 8192) === '')
  check('截断 永不出 U+FFFD', !core.truncateUtf8('a字b😀c'.repeat(3000), 8190).includes('\uFFFD'))
}

// ── 签名归一化 ──────────────────────────────────────────────────────────
{
  check('归一化 全角折 NFKC', core.normalizeSig('ＥＮＤ点') === core.normalizeSig('END点'))
  check('归一化 Windows 路径折 <path>', core.normalizeSig('打不开 C:\\AI\\x\\y.json 文件') === core.normalizeSig('打不开 C:\\其它\\路径.json 文件'))
  check('归一化 unix 路径折 <path>', core.normalizeSig('读 /usr/local/data 失败') === core.normalizeSig('读 /var/tmp/other 失败'))
  check('归一化 数字折 #', core.normalizeSig('第3行错了') === core.normalizeSig('第47行错了'))
  check('归一化 去空白', core.normalizeSig('a b  c') === core.normalizeSig('abc'))
  check('归一化 截 200', core.normalizeSig('x'.repeat(500)).length === 200)
  const a = core.signatureOf('read_file', 'ENOENT: no such file 12\n第二行不同也没关系')
  const b = core.signatureOf('read_file', 'enoent: NO SUCH FILE 99\n另一份')
  const c = core.signatureOf('list_dir', 'ENOENT: no such file 12')
  check('签名 同对象同报错首行→同签名（跨措辞/行号）', a === b)
  check('签名 不同对象→不同签名', a !== c)
  check('签名 首行同正文异→同签名', core.signatureOf('t', '首行\nA') === core.signatureOf('t', '首行\nB'))
}

// ── 池 ──────────────────────────────────────────────────────────────────
{
  const root = join(work, 'pool-a')
  const store = core.openStore(root)
  check('开库 空池 size=0', store.size === 0 && existsSync(root))

  const prep = (over = {}, ctxOver = {}) => core.prepareDraft({ title: 'T1', detail: '第一行报错 ENOENT 3\n正文', target: 'tool', targetName: 'read_f', kind: 'bug', ...over }, { origin: 'model', preset: 'standard', sessionId: 's1', rootSessionId: 'r1', ...ctxOver }).draft
  const r1 = store.add(prep())
  check('提交 新建 status=new occurrences=1', !r1.merged && r1.item.status === 'new' && r1.item.occurrences === 1)
  check('提交 落盘一个文件', readdirSync(root).filter((n) => n.endsWith('.json')).length === 1)
  check('提交 无 .tmp 残留（原子换）', !readdirSync(root).some((n) => n.endsWith('.tmp')))

  const r2 = store.add(prep({ detail: '第一行报错 enoent 99\n另一番话' }))
  check('去重 同签名并入 occurrences=2', r2.merged === true && r2.item.occurrences === 2 && r2.item.id === r1.item.id)
  check('去重 sessionIds 追加去重', JSON.stringify(r2.item.context.sessionIds) === '["s1"]')
  check('去重 不另建文件', readdirSync(root).filter((n) => n.endsWith('.json')).length === 1)

  const r3 = store.add(prep({}, { sessionId: 's2' }))
  check('去重 新会话进 sessionIds 且排前', r3.merged === true && r3.item.context.sessionIds[0] === 's2' && r3.item.context.sessionIds.length === 2)

  store.update(r3.item.id, { status: 'fixed', resolution: 'commit abc' })
  const r4 = store.add(prep())
  check('收口后不再并（新条目）', r4.merged === false && r4.item.id !== r3.item.id)

  const up = store.update('fb不存在-0', { status: 'fixed' })
  check('回写 未知 id → null', up === null)
  const bad = store.update(r4.item.id, { status: '胡写的' })
  check('回写 非法状态被拒（原状态不动）', bad && bad.status === 'new')
  const ask = store.update(r4.item.id, { status: 'ask', resolution: '拿不准：留白天问用户' })
  check('回写 ask（白天问）合法且继续参与去重合并', ask && ask.status === 'ask')
  const r5 = store.add(prep())
  check('去重 ask 未裁决，同题并入', r5.merged === true && r5.item.id === r4.item.id && r5.item.occurrences === 2)

  const askId = r4.item.id
  const askFile = join(root, askId + '.json')
  const askBefore = JSON.parse(readFileSync(askFile, 'utf8'))
  let answered = store.answer(askId, { decision: 'custom', text: '  ' })
  check('白天回答 自定义空白被拒且不改盘', answered.ok === false && /不能为空/.test(answered.error) && JSON.parse(readFileSync(askFile, 'utf8')).status === 'ask')
  answered = store.answer(askId, { decision: 'custom', text: '选 B；token=abcdef1234567890' }, '2026-12-28T08:30:00.000Z')
  const askSaved = JSON.parse(readFileSync(askFile, 'utf8'))
  check('白天回答 写回结构化选择并回到 new', answered.ok && answered.item.status === 'new' && answered.item.daytimeAnswer?.decision === 'custom' && answered.item.daytimeAnswer?.answeredAt === '2026-12-28T08:30:00.000Z')
  check('白天回答 保留原问题并追加可读裁决、敏感值脱敏', askSaved.resolution.startsWith(askBefore.resolution + '\n') && askSaved.resolution.includes('【2026-12-28 白天回答｜按用户回答处理】选 B') && askSaved.resolution.includes('[REDACTED]') && !askSaved.resolution.includes('abcdef1234567890'))
  check('白天回答 原子落盘与返回值一致、不产生 tmp', JSON.stringify(askSaved) === JSON.stringify(answered.item) && !readdirSync(root).some((n) => n.endsWith('.tmp')))
  const answerAgain = store.answer(askId, { decision: 'decline', text: '' })
  check('白天回答 仅 ask 可答，已重新排队后拒绝重复提交', answerAgain.ok === false && /只有「白天问」/.test(answerAgain.error))
  store.update(askId, { status: 'ask', resolution: '第二个问题' })
  const proceed = store.answer(askId, { decision: 'proceed', text: '' }, '2026-12-29T01:00:00.000Z')
  check('白天回答 同意建议可留空，落默认明确指令', proceed.ok && proceed.item.status === 'new' && proceed.item.daytimeAnswer.text.includes('同意现有建议') && proceed.item.resolution.includes('同意建议，继续处理'))
}

{
  const root = join(work, 'pool-b')
  const { mkdirSync } = await import('node:fs')
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'fbabc-0.json'), '{ 坏 json')
  writeFileSync(join(root, 'not-an-item.json'), '{"id":"x"}')
  writeFileSync(join(root, 'fbok-1.json'), JSON.stringify({ id: 'fbok-1', title: '好条目', status: 'new', context: {} }))
  const store = core.openStore(root)
  check('开库 坏文件跳过进 problems', store.size === 1 && store.problems.length === 2)
  check('开库 好条目读回', store.get('fbok-1')?.title === '好条目')
}

// ── 盘是唯一真源：外部（夜间代理）直接改盘后，进程内的池必须跟着变 ──────
{
  const root = join(work, 'pool-reload')
  const store = core.openStore(root)
  const prep = (over = {}, sessionId = 's1') => core.prepareDraft({ title: 'R', detail: '外部改盘场景\n正文', target: 'tool', targetName: 'x', ...over }, { origin: 'model', preset: 'p', sessionId }).draft
  const { item } = store.add(prep())
  const file = join(root, item.id + '.json')
  // 夜间代理按 runbook 直接改盘：status→fixed、写 resolution
  const onDisk = JSON.parse(readFileSync(file, 'utf8'))
  onDisk.status = 'fixed'
  onDisk.resolution = 'commit abc：已修'
  writeFileSync(file, JSON.stringify(onDisk, null, 2))
  check('现读盘 外部回写后 get/list 立即可见', store.get(item.id)?.status === 'fixed' && store.list()[0].resolution === 'commit abc：已修')
  const again = store.add(prep({ detail: '外部改盘场景\n另一番（首行相同）' }, 's9'))
  check('现读盘 已收口条目不再被同签名并入（另起新条）', again.merged === false && again.item.id !== item.id)
  const after = JSON.parse(readFileSync(file, 'utf8'))
  check('现读盘 盘上原条目的夜间回写不被内存旧副本覆盖', after.status === 'fixed' && after.resolution === 'commit abc：已修' && after.occurrences === 1)

  // 未结（ask）的外部条目：并入时保留夜间写的 status/resolution，缺 context 也不炸
  const open2 = store.add(prep({ detail: '另一道题\n正文' })).item
  const file2 = join(root, open2.id + '.json')
  const d2 = JSON.parse(readFileSync(file2, 'utf8'))
  d2.status = 'ask'
  d2.resolution = '拿不准：留白天问'
  delete d2.context
  writeFileSync(file2, JSON.stringify(d2))
  const merged2 = store.add(prep({ detail: '另一道题\n尾不同（首行相同）' }, 's7'))
  const after2 = JSON.parse(readFileSync(file2, 'utf8'))
  check('现读盘 并入未结外部条目保留回写、缺 context 不炸', merged2.merged === true && merged2.item.id === open2.id && after2.status === 'ask' && after2.resolution === '拿不准：留白天问' && after2.occurrences === 2)
  check('现读盘 缺 context 的条目并入后 sessionIds 重建', Array.isArray(after2.context?.sessionIds) && after2.context.sessionIds[0] === 's7')

  // 外部新增的条目也收得进来
  writeFileSync(join(root, 'fbzz0001-0.json'), JSON.stringify({ id: 'fbzz0001-0', title: '夜间新立', detail: 'x', status: 'new', occurrences: 1, context: {} }))
  check('现读盘 外部新增条目可见', store.list().some((x) => x.id === 'fbzz0001-0' && x.title === '夜间新立'))
}

// ── 归档 / 恢复 / 彻底删除 ──────────────────────────────────────────────
{
  const root = join(work, 'pool-archive')
  const store = core.openStore(root)
  const draft = core.prepareDraft({ title: '可归档条目', detail: '归档后仍在盘上', target: 'ui' }, { origin: 'model' }).draft
  const { item } = store.add(draft)
  const archived = store.archive(item.id)
  check('归档 从活跃池移出并进入归档池', archived?.archived === true && store.list().length === 0 && store.listArchived().length === 1 && store.archivedSize === 1)
  check('归档 活跃文件消失、归档文件在盘', !existsSync(join(root, item.id + '.json')) && existsSync(join(store.archiveRoot, item.id + '.json')))
  const reopened = core.openStore(root, console, { archiveRoot: store.archiveRoot })
  check('归档 重启后仍可读回归档池', reopened.size === 0 && reopened.archivedSize === 1 && reopened.listArchived()[0].id === item.id)
  const sameAgain = core.prepareDraft({ title: '可归档条目', detail: '归档后仍在盘上', target: 'ui' }, { origin: 'model' }, () => 'fbother-9').draft
  check('归档 不在活跃去重里合并', reopened.add(sameAgain).merged === false && reopened.size === 1 && reopened.listArchived().length === 1)
  reopened.remove(sameAgain.id)
  const activeAgain = reopened.restore(item.id)
  check('恢复 回到活跃池且归档池清掉', activeAgain?.id === item.id && reopened.size === 1 && reopened.archivedSize === 0 && existsSync(join(root, item.id + '.json')))
  reopened.archive(item.id)
  check('删除 归档条目可彻底移除', reopened.remove(item.id) === true && reopened.size === 0 && reopened.archivedSize === 0 && !existsSync(join(reopened.archiveRoot, item.id + '.json')))
  check('删除 未知 id 返回 false', reopened.remove(item.id) === false)
}

// ── prepareDraft ────────────────────────────────────────────────────────
{
  const ctx = { origin: 'model', preset: 'code', sessionId: 'sx', rootSessionId: 'rx', model: 'm' }
  const noTitle = core.prepareDraft({ detail: 'x' }, ctx)
  const noDetail = core.prepareDraft({ title: 'x' }, ctx)
  check('校验 缺 title 拒', !noTitle.ok && noTitle.error.includes('title'))
  check('校验 缺 detail 拒', !noDetail.ok && noDetail.error.includes('detail'))

  const cut = core.prepareDraft({ title: '标'.repeat(200), detail: 'd' }, ctx)
  check('校验 标题截 120+省略号', [...cut.draft.title].length === 121 && cut.draft.title.endsWith('…'))
  const big = core.prepareDraft({ title: 't', detail: '字'.repeat(5000) }, ctx)
  check('校验 8KiB 正文截断', Buffer.byteLength(big.draft.detail, 'utf8') <= core.DETAIL_MAX_BYTES + 100 && big.draft.detail.includes('已截断'))
  check('校验 截断不劈汉字（无 U+FFFD）', !big.draft.detail.includes('\uFFFD'), JSON.stringify(big.draft.detail.slice(-12)))

  const fb = core.prepareDraft({ title: 't', detail: 'd', target: '胡写', kind: '胡写', severity: '胡写' }, ctx)
  check('校验 枚举兜底 target=other kind=other severity=medium', fb.draft.target === 'other' && fb.draft.kind === 'other' && fb.draft.severity === 'medium')
  // 2027-01-01 harness² 组件模型扩位：guardrail/memory/subagent/script 四个新对象域合法不落 other
  const harnessTargets = ['guardrail', 'memory', 'subagent', 'script'].map((target) =>
    core.prepareDraft({ title: 't', detail: 'd', target }, ctx))
  check('校验 harness 组件新对象域四件不落 other', harnessTargets.every((p) => p.ok && p.draft.target !== 'other'), JSON.stringify(harnessTargets.map((p) => p.draft && p.draft.target)))

  const ok = core.prepareDraft({ title: '密钥 sk-abcdef1234567890ab 泄在标题', detail: 'token=abcdef123456 泄漏', target: 'skill', targetName: 'pantheon-chair', kind: 'missing', severity: 'high' }, ctx)
  check('校验 脱敏在整备内生效', ok.ok && !JSON.stringify(ok.draft).includes('abcdef123456') && ok.draft.target === 'skill' && ok.draft.targetName === 'pantheon-chair')
  check('校验 上下文程序附带', ok.draft.context.preset === 'code' && ok.draft.context.sessionId === 'sx' && ok.draft.context.rootSessionId === 'rx' && ok.draft.origin === 'model')
  check('校验 密文进 title 也被换', ok.draft.title.includes('[REDACTED]') && !ok.draft.title.includes('sk-abcdef'))
}

// ── 白天回答整备 ────────────────────────────────────────────────────────
{
  check('回答校验 非法方向被拒', !core.prepareDaytimeAnswer({ decision: 'whatever', text: 'x' }).ok)
  check('回答校验 自定义必须有内容', !core.prepareDaytimeAnswer({ decision: 'custom', text: '   ' }).ok)
  const decline = core.prepareDaytimeAnswer({ decision: 'decline', text: '' })
  check('回答校验 不处理可留空并落默认决定', decline.ok && decline.answer.decision === 'decline' && decline.answer.text.includes('不采纳'))
  const secret = core.prepareDaytimeAnswer({ decision: 'proceed', text: '保留现状；api_key=abcdef123456' })
  check('回答校验 补充文字脱敏', secret.ok && secret.answer.text.includes('api_key=[REDACTED]') && !secret.answer.text.includes('abcdef123456'))
  const tooLong = core.prepareDaytimeAnswer({ decision: 'custom', text: '字'.repeat(core.DAYTIME_ANSWER_MAX_RUNES + 1) })
  check('回答校验 超过 800 字明确拒绝而不是悄悄截断', !tooLong.ok && tooLong.error.includes('800'))
}

// ── stats / lessons 端点（P1 看板件，2027-01-01）────────────────────────
{
  const modStats = await import(pathToFileURL(join(lib, 'index.js')).href)
  const homeStats = join(work, 'service-home-stats')
  process.env.DSH_HOME = homeStats
  let routeStats = null
  const toolsStats = []
  await modStats.apply({
    tools: { register: (tool) => { toolsStats.push(tool) } },
    effect: (fn) => { fn() },
    inject: (_deps, cb) => cb({ connection: { fetch: { register: (def) => { routeStats = def.fetch } } } }),
    get: () => undefined,
  })
  const rpcStats = async (endpoint, payload = {}) => {
    const res = await routeStats(new Request('http://gaea.local/api/gaea-selfevo', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }),
    }))
    return res.json()
  }
  const execStats = { agent: { session: { header: { sessionId: 's-stats', agentPreset: 'standard' }, id: 's-stats' }, model: { current: () => ({ provider: 'qwenox', model: 'qwen4-heretic' }) } } }
  await toolsStats[0].execute({ title: '导出按钮点击无响应', detail: '现象：点导出没反应', target: 'ui' }, execStats)
  await toolsStats[0].execute({ title: '导出按钮失灵', detail: '现象：点导出无响应（另一会话）', target: 'ui' }, execStats)
  const stats = await rpcStats('stats')
  check('stats 总数现读盘（活跃 2、按状态 new=2、按对象域 ui=2）', stats.ok && stats.value.totals.active === 2 && stats.value.byStatus.new === 2 && stats.value.byTarget.ui === 2, JSON.stringify(stats.value))
  check('stats 疑似同题只提示（相似标题配对 1 组，不自动合并）', stats.ok && stats.value.dupes.length === 1 && stats.value.dupes[0].titles[0].includes('导出按钮'), JSON.stringify(stats.value.dupes))
  check('stats 疑似同题不合并（两条仍是独立 new）', stats.ok && stats.value.byStatus.new === 2 && stats.value.lessons === 0)
  mkdirSync(join(homeStats, 'storages', 'gaea-selfevo'), { recursive: true })
  writeFileSync(join(homeStats, 'storages', 'gaea-selfevo', 'lessons.md'), '# 夜间消化经验库\n\n- [2027-01-01] cue: 测试情境\n  lesson: 测试操作\n  evidence: 测试\n  confidence: 高\n')
  const statsAfter = await rpcStats('stats')
  const lessons = await rpcStats('lessons')
  check('stats 经验库条目计数（按日期行解析）', statsAfter.ok && statsAfter.value.lessons === 1, JSON.stringify(statsAfter.value && statsAfter.value.lessons))
  check('lessons 只读回显经验库全文与条目数', lessons.ok && lessons.value.text.includes('cue: 测试情境') && lessons.value.entries === 1 && lessons.value.bytes > 0)
  check('lessons 未知 endpoint 不受影响（answer 仍校验状态）', !(await rpcStats('answer', { id: 'fb0000000-0', decision: 'proceed' })).ok)
  // 回执教练 + 描述触发教学（2027-01-01「提高模型的反馈」批）：独立临时家，不污染上面共家的归档计数
  const descStats = toolsStats[0].description
  check('工具描述带组件触发教学（报得少的四类各有触发场景）与收尾回看', descStats.includes('常见触发') && descStats.includes('常驻规则缺失、过时或被无视') && descStats.includes('记住/检索/注入行为不对') && descStats.includes('子代理委派丢上下文') && descStats.includes('该脚本化的重复手工操作') && descStats.includes('收尾前回看') && descStats.includes('核实不过'), descStats.slice(0, 80))
  const fbShort = await toolsStats[0].execute({ title: '短反馈', detail: '坏了', target: 'tool' }, execStats)
  check('回执教练 detail 偏短与 targetName 留空两提示', fbShort.text.includes('已记录') && fbShort.text.includes('提交教练') && fbShort.text.includes('detail 偏短') && fbShort.text.includes('targetName 留空'), fbShort.text)
  const fbRich = await toolsStats[0].execute({ title: '富反馈', detail: '现象：完整复现步骤如下，第一步如何如何，第二步如何如何，报错首行 ENOENT no such file or directory，期望与实际的差距是某某', target: 'tool', targetName: 'read_f' }, execStats)
  check('回执教练 证据齐的提交不带提示', fbRich.text.includes('已记录') && !fbRich.text.includes('提交教练'), fbRich.text)
}

// ── ID 形态 ─────────────────────────────────────────────────────────────
{
  const id = core.newId(1_700_000_000_000, 7)
  check('ID 自产形态可过闸', core.isKnownId(id) && id.startsWith('fb'))
  check('ID 同毫秒自动递增，不撞同一文件名', core.newId(1_700_000_000_001) !== core.newId(1_700_000_000_001))
  check('ID 防路径穿越：../ 与绝对路径拒收', !core.isKnownId('../../etc/passwd') && !core.isKnownId('C:\\x.json') && !core.isKnownId('fb..\\evil'))
}

// ── 宿主数据面：反馈与晨报的统一归档 / 恢复 / 删除 ─────────────────────
{
  const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
  const home = join(work, 'service-home')
  process.env.DSH_HOME = home
  let route = null
  const disposers = []
  const tools = []
  const connection = { fetch: { register: (def) => { route = def.fetch } } }
  await mod.apply({
    tools: { register: (tool) => { tools.push(tool) } },
    effect: (fn) => { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose) },
    inject: (_deps, cb) => cb({ connection }),
    get: () => undefined,
  })
  const rpc = async (endpoint, payload = {}) => {
    const res = await route(new Request('http://gaea.local/api/gaea-selfevo', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }),
    }))
    return res.json()
  }
  const exec = { agent: { session: { header: { sessionId: 's-smoke', agentPreset: 'standard' }, id: 's-smoke' }, model: { current: () => ({ provider: 'qwenox', model: 'qwen4-heretic' }) } } }
  const fb1 = await tools[0].execute({ title: '反馈一', detail: '删除归档测试 A', target: 'ui' }, exec)
  const fb2 = await tools[0].execute({ title: '反馈二', detail: '删除归档测试 B', target: 'tool' }, exec)
  check('服务 可提交两条反馈并挂出自进化路由', /^已记录 fb/.test(fb1.text) && /^已记录 fb/.test(fb2.text) && typeof route === 'function', fb1.text)
  check('服务 上下文 model 取自 agent.model.current()（SessionHeader 没有 model 字段）', JSON.parse(readFileSync(join(home, 'storages', 'gaea-selfevo', 'model', fb1.text.match(/fb[0-9a-z]+-[0-9a-z]+/)[0] + '.json'), 'utf8')).context.model === 'qwenox/qwen4-heretic')
  // 归属预设取现行（上游 agentPresets 投影），不取创建时的 header：板块草稿被聊天认领后
  // header 仍是板块预设，反馈会记到原板块名下（2026-12-26 审计）。独立临时家，不碰上面的池。
  {
    const adoptedHome = mkdtempSync(join(work, 'adopted-home-'))
    const quiet = { log: () => {}, warn: () => {}, error: () => {} }
    const svc = mod.createService({ home: adoptedHome, log: quiet, getService: (n) => (n === 'agentPresets' ? { presetForSession: (s) => (s.id === 's-adopted' ? 'standard' : null) } : undefined) })
    await svc.ready
    const adopted = { agent: { session: { header: { sessionId: 's-adopted', agentPreset: 'cost' }, id: 's-adopted' } } }
    const out = await svc.submit({ title: '归属预设', detail: '认领后的草稿发的反馈', target: 'ui' }, adopted)
    const stored = JSON.parse(readFileSync(join(adoptedHome, 'storages', 'gaea-selfevo', 'model', out.match(/fb[0-9a-z]+-[0-9a-z]+/)[0] + '.json'), 'utf8'))
    check('服务 归属预设取现行投影（header=造价、现行 standard → 记 standard）', stored.context.preset === 'standard', stored.context.preset)
    await svc.close()
  }
  check('服务 工具描述写明「只提 Gaea 自身的工程/产品问题」', /只提 Gaea 自身的工程\/产品问题/.test(tools[0].description) && /不是反馈/.test(tools[0].description))

  // 夜间代理直接改盘 → 面板数据面（pool 端点）必须立刻反映盘上状态（此前是内存快照）
  const firstId = fb1.text.match(/fb[0-9a-z]+-[0-9a-z]+/)[0]
  const firstFile = join(home, 'storages', 'gaea-selfevo', 'model', firstId + '.json')
  const edited = JSON.parse(readFileSync(firstFile, 'utf8'))
  edited.status = 'fixed'
  edited.resolution = '夜间代理直接改盘'
  writeFileSync(firstFile, JSON.stringify(edited, null, 2))
  const poolAfterEdit = await rpc('pool')
  check('服务 外部改盘后 pool 端点现读即见', poolAfterEdit.value.items.find((x) => x.id === firstId)?.status === 'fixed' && poolAfterEdit.value.items.find((x) => x.id === firstId)?.resolution === '夜间代理直接改盘')

  // 白天问 → 面板回答：走同一个现读现写 store，回答后立刻回 new，下一次 pool 可见。
  const secondId = fb2.text.match(/fb[0-9a-z]+-[0-9a-z]+/)[0]
  const secondFile = join(home, 'storages', 'gaea-selfevo', 'model', secondId + '.json')
  const asking = JSON.parse(readFileSync(secondFile, 'utf8'))
  asking.status = 'ask'
  asking.resolution = '拿不准：需要用户选择 A 或 B。'
  writeFileSync(secondFile, JSON.stringify(asking, null, 2))
  let answeredRpc = await rpc('answer', { id: secondId, decision: 'custom', text: '选 B，先不要动上游。' })
  check('服务 answer 端点写回用户选择并返回新条目', answeredRpc.ok && answeredRpc.value.item.status === 'new' && answeredRpc.value.item.daytimeAnswer?.decision === 'custom' && answeredRpc.value.item.resolution.includes('选 B，先不要动上游'))
  const poolAfterAnswer = await rpc('pool')
  const answeredInPool = poolAfterAnswer.value.items.find((x) => x.id === secondId)
  check('服务 answer 后 pool 现读即见 new 与结构化回答', answeredInPool?.status === 'new' && answeredInPool?.daytimeAnswer?.text === '选 B，先不要动上游。')
  const repeatAnswer = await rpc('answer', { id: secondId, decision: 'proceed', text: '' })
  check('服务 answer 拒绝重复回答已重新排队的条目', !repeatAnswer.ok && /只有「白天问」/.test(repeatAnswer.error.message))
  const badAnswerId = await rpc('answer', { id: '../secret', decision: 'proceed', text: '' })
  check('服务 answer 拒绝坏 id', !badAnswerId.ok && /坏反馈 id/.test(badAnswerId.error.message))

  const fbRoot = join(home, 'storages', 'gaea-selfevo')
  const reportsDir = join(fbRoot, 'reports')
  mkdirSync(reportsDir, { recursive: true })
  writeFileSync(join(reportsDir, '2026-12-25.md'), '# 晨报 A\n')
  writeFileSync(join(reportsDir, '2026-12-26.md'), '# 晨报 B\n')

  const beforePool = await rpc('pool')
  const beforeReports = await rpc('reports')
  const feedbackIds = beforePool.value.items.map((x) => x.id)
  check('服务 pool/reports 默认列出活跃项', feedbackIds.length === 2 && beforeReports.value.list.length === 2 && beforeReports.value.list.every((r) => r.archived === false), JSON.stringify(beforeReports.value))

  const mixedArchive = [{ type: 'feedback', id: feedbackIds[0] }, { type: 'report', name: '2026-12-25.md' }]
  let out = await rpc('archive', { targets: mixedArchive })
  check('服务 混合批量归档：反馈与晨报一起移动', out.ok && out.value.changed === 2 && out.value.missing === 0, JSON.stringify(out))
  const archivedPool = await rpc('pool')
  const archivedReports = await rpc('reports')
  check('服务 归档后列表保留记录并带 archived 标记', archivedPool.value.items.filter((x) => x.archived).length === 1 && archivedReports.value.list.filter((x) => x.archived).length === 1)
  check('服务 归档晨报仍可打开', (await rpc('report', { name: '2026-12-25.md' })).value.text.includes('晨报 A'))

  out = await rpc('restore', { targets: mixedArchive })
  const restoredReports = await rpc('reports')
  check('服务 批量恢复回活跃池', out.ok && out.value.changed === 2 && (await rpc('pool')).value.items.every((x) => !x.archived) && restoredReports.value.list.every((x) => !x.archived))

  out = await rpc('archive', { targets: mixedArchive })
  out = await rpc('delete', { targets: mixedArchive })
  check('服务 批量彻底删除活跃或归档项', out.ok && out.value.changed === 2 && (await rpc('pool')).value.items.length === 1 && (await rpc('reports')).value.list.length === 1)
  check('服务 删除后盘上活跃与归档副本都消失', !existsSync(join(fbRoot, 'model', feedbackIds[0] + '.json')) && !existsSync(join(fbRoot, 'archive', 'model', feedbackIds[0] + '.json')) && !existsSync(join(reportsDir, '2026-12-25.md')) && !existsSync(join(fbRoot, 'archive', 'reports', '2026-12-25.md')))

  out = await rpc('delete', { targets: [{ type: 'report', name: '../secret.md' }] })
  check('服务 目标白名单拒绝路径穿越与空选择', !out.ok && /坏晨报文件名/.test(out.error.message) && !(await rpc('archive', { targets: [] })).ok)
  for (const dispose of disposers.reverse()) dispose()

  // connection 已在场（热重载常态）：effect 与 inject 两条挂法先后各跑一次——只能注册一条
  //（上游 rpc-host 对同路径二次注册直接抛 already registered）
  {
    let registerCalls = 0
    const conn2 = { fetch: { register: () => { registerCalls++ } } }
    process.env.DSH_HOME = join(work, 'service-home-2')
    const disposers2 = []
    await mod.apply({
      tools: { register: () => {} },
      effect: (fn) => { const dispose = fn(); if (typeof dispose === 'function') disposers2.push(dispose) },
      inject: (_deps, cb) => cb({ connection: conn2 }),
      get: (name) => (name === 'connection' ? conn2 : undefined),
    })
    check('服务 connection 已在场时路由只注册一次', registerCalls === 1, String(registerCalls))
    for (const dispose of disposers2.reverse()) dispose()
  }
  delete process.env.DSH_HOME
}

rmSync(work, { recursive: true, force: true })
say(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
