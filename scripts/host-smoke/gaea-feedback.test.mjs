// gaea-feedback.test.mjs — 模型自主反馈通道纯库回归（2026-12-25）：core.js 的
// 脱敏（七条密钥形态）、签名归一化（NFKC/路径/数字/去空白/截断）、池开库（坏文件
// 跳过、非常规文件名拒收）、提交去重合并（occurrences/sessionIds 上限）、状态回写、
// prepareDraft 校验与截断、ID 形态防路径穿越。全程临时目录，不碰真池。
// 用法：node gaea-feedback.test.mjs <plugins/gaea-feedback/lib 目录>
import { mkdtempSync, rmSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
if (!lib) { console.error('用法: node gaea-feedback.test.mjs <plugins/gaea-feedback/lib 目录>'); process.exit(2) }
const work = mkdtempSync(join(tmpdir(), 'gaea-feedback-smoke-'))
setTimeout(() => { console.error('WATCHDOG: 测试 30s 内没跑完'); process.exit(3) }, 30_000).unref()

const core = await import(pathToFileURL(join(lib, 'core.js')).href)
let pass = 0, fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => { if (cond) { pass++; say('  ok  ', name) } else { fail++; say('  FAIL', name, extra) } }

// ── 脱敏 ───────────────────────────────────────────────────────────────
{
  const cases = [
    ['sk- 形', '密钥是 sk-abcdef1234567890abcdef12 别外传', 'sk-abcdef1234567890abcdef12'],
    ['Bearer 形', 'Authorization: Bearer abcdef1234567890ab', 'abcdef1234567890ab'],
    ['api_key 形', 'api_key=abcdef123456 传了', 'abcdef123456'],
    ['password 形', 'password: hunter2secret', 'hunter2secret'],
    ['token 形', 'token=ghp_abcdef12345', 'ghp_abcdef12345'],
    ['AWS 形', 'AKIAIOSFODNN7EXAMPLE 是样例', 'AKIAIOSFODNN7EXAMPLE'],
    ['JWT 形', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.SflKxwRJSMeKKF2QT4', 'eyJhbGciOiJIUzI1NiJ9'],
  ]
  for (const [name, text, secret] of cases) {
    const out = core.sanitizeText(text)
    check(`脱敏 ${name}`, !out.includes(secret) && out.includes('[REDACTED]'), out)
  }
  check('脱敏 无密钥文本原样', core.sanitizeText('普通描述文本123') === '普通描述文本123')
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

  const fb = core.prepareDraft({ title: 't', detail: 'd', target: '胡写', kind: '胡写', severity: '胡写' }, ctx)
  check('校验 枚举兜底 target=other kind=other severity=medium', fb.draft.target === 'other' && fb.draft.kind === 'other' && fb.draft.severity === 'medium')

  const ok = core.prepareDraft({ title: '密钥 sk-abcdef1234567890ab 泄在标题', detail: 'token=abcdef123456 泄漏', target: 'skill', targetName: 'pantheon-chair', kind: 'missing', severity: 'high' }, ctx)
  check('校验 脱敏在整备内生效', ok.ok && !JSON.stringify(ok.draft).includes('abcdef123456') && ok.draft.target === 'skill' && ok.draft.targetName === 'pantheon-chair')
  check('校验 上下文程序附带', ok.draft.context.preset === 'code' && ok.draft.context.sessionId === 'sx' && ok.draft.context.rootSessionId === 'rx' && ok.draft.origin === 'model')
  check('校验 密文进 title 也被换', ok.draft.title.includes('[REDACTED]') && !ok.draft.title.includes('sk-abcdef'))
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
  const exec = { agent: { session: { header: { sessionId: 's-smoke', agentPreset: 'standard' }, id: 's-smoke' } } }
  const fb1 = await tools[0].execute({ title: '反馈一', detail: '删除归档测试 A', target: 'ui' }, exec)
  const fb2 = await tools[0].execute({ title: '反馈二', detail: '删除归档测试 B', target: 'tool' }, exec)
  check('服务 可提交两条反馈并挂出自进化路由', /^已记录 fb/.test(fb1.text) && /^已记录 fb/.test(fb2.text) && typeof route === 'function', fb1.text)

  const fbRoot = join(home, 'storages', 'gaea-feedback')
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
  delete process.env.DSH_HOME
}

rmSync(work, { recursive: true, force: true })
say(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
