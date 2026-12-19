// toolbox.test.mjs — 工具箱宿主半边的技能描述解析回归。
// 覆盖 description 位于 frontmatter 最后一行（双引号/单引号/无引号）以及后面还有
// metadata 键的形状，防止末尾描述被漏读成「未填写描述」；另覆盖写链的并发保护
// （写者锁被占→拒绝；读入后被外部改写→放弃并保留对方改动）。
// 用法：node toolbox.test.mjs <plugins/gaea-toolbox/lib 目录>
import fs, { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const lib = process.argv[2]
globalThis.fetch = () => Promise.reject(new Error('测试安全网：宿主半边回归不联网'))

const home = mkdtempSync(join(tmpdir(), 'gaea-toolbox-home-'))
const cleanup = () => rmSync(home, { recursive: true, force: true })
setTimeout(() => { console.error('WATCHDOG: 测试 60s 内没跑完'); cleanup(); process.exit(3) }, 60000).unref()
process.env.DSH_HOME = home

const patchDir = join(home, 'profiles', 'web')
const skillsDir = join(home, 'skills')
mkdirSync(patchDir, { recursive: true })
mkdirSync(skillsDir, { recursive: true })

const fixtures = [
  {
    dir: 'double-last',
    text: '---\nname: double-last\ndescription: "双引号末行描述：用于造价技能卡片。"\n---\n\n# Double last\n',
    expected: '双引号末行描述：用于造价技能卡片。',
  },
  {
    dir: 'single-last',
    text: "---\nname: single-last\ndescription: '单引号末行描述'\n---\n\n# Single last\n",
    expected: '单引号末行描述',
  },
  {
    dir: 'plain-last',
    text: '---\nname: plain-last\ndescription: 无引号末行描述\n---\n\n# Plain last\n',
    expected: '无引号末行描述',
  },
  {
    dir: 'before-key',
    text: '---\nname: before-key\ndescription: "后面还有元数据的描述"\ntype: workflow\n---\n\n# Before key\n',
    expected: '后面还有元数据的描述',
  },
]

for (const f of fixtures) {
  const dir = join(skillsDir, f.dir)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), f.text, 'utf8')
}

const skillRoot = skillsDir.replace(/\\/g, '/')
const patch = [
  '# fixture comment must survive structured edits',
  '- id: preset-test',
  '  name: test-preset',
  '  config:',
  '    plugins:',
  '      - id: mcp-test',
  '        name: test-mcp-client',
  '        config:',
  '          serverName: test',
  '          command: test-mcp.exe',
  '      - id: tool-skill',
  '        name: skill-filesystem',
  '        config:',
  '          customSkillDirs:',
  `            - '${skillRoot}'`,
  '',
].join('\n')
writeFileSync(join(patchDir, 'cordis.patch.yml'), patch, 'utf8')

const routes = {}
let registered = 0
const connection = {
  fetch: {
    register: (route) => {
      registered++
      routes[`${(route.methods || []).join(',')} ${route.path}`] = route.fetch
    },
  },
}

// ── 能力面假服务（蒸馏自 dsh-tool-set 的运行树读法：list + acquireScope × getAll + skills.list）──
const mountLog = []
const disposals = []
// 真运行树给裸 id（standard / cost）；compositionInventory 与补丁节点则可能带
// preset-。两种口径混用，能力面必须统一输出成补丁节点 id。
const canonical = (id) => String(id).startsWith('preset-') ? String(id) : 'preset-' + String(id)
const fakeRoster = [
  { id: 'test', name: '测试板块', order: 1 },
  { id: 'pantheon-x', name: '众神模式', order: 4 },
  { id: 'preset-seat-x', name: '某坐席', order: 5 },
  { id: 'broken', name: '损坏板块', order: 6 },
]
const fakeComposition = [
  { id: 'test', rows: [{ entryId: 'persona', moduleName: 'dsh-persona', enabled: true }] },
  { id: 'pantheon-x', rows: [{ entryId: 'persona', moduleName: 'dsh-persona', enabled: true }] },
  // 坐席=绑定行是 vendored dsh-acp-agent：必须被排除出工具箱
  { id: 'preset-seat-x', rows: [{ entryId: 'binding', moduleName: '@goodjin2/dsh-acp-agent', enabled: true }] },
  { id: 'broken', rows: [] },
]
const fakeTools = {
  getAll(scope) {
    if (!scope) return [{ name: 'host_tool', description: '宿主层工具' }]
    const id = canonical(String(scope).slice('scope:'.length))
    if (id === 'preset-pantheon-x') {
      return [
        { name: 'pantheon_chair_dispatch', description: '点名子席（原生）' },
        { name: 'tool_fs_read', description: '读文件', annotations: { readOnlyHint: true } },
        { name: 'mcp__gaea-x__probe', description: 'X 探针' },
        { name: 'mcp__gaea-x__write', description: 'X 写入' },
      ]
    }
    if (id === 'preset-test') return [{ name: 'tool_web_search', description: '联网搜索' }]
    return []
  },
}
const fakeSkills = {
  async list({ scope }) {
    const id = canonical(String(scope).slice('scope:'.length))
    if (id === 'preset-pantheon-x') {
      return [
        { name: 'pantheon-chair', description: '主持流程', source: 'custom', invocation: { modelInvocable: true } },
        { name: 'dsh-doc', description: 'DSH 文档', source: 'bundled' },
        { name: 'hidden-skill', description: '不进模型目录', source: 'bundled', invocation: { modelInvocable: false } },
      ]
    }
    return []
  },
}
const fakeRegistry = {
  async list() { return fakeRoster },
  async compositionInventory() { return fakeComposition },
  async acquireScope(id) {
    if (id === 'broken') throw new Error('preset composition failed')
    mountLog.push(id)
    const key = 'scope:' + id
    return { key, [Symbol.asyncDispose]: async () => { disposals.push(id) } }
  },
}

const ctx = {
  effect: (fn) => fn(),
  get: (name) => {
    if (name === 'connection') return connection
    if (name === 'agentPresets') return fakeRegistry
    if (name === 'tools') return fakeTools
    if (name === 'skills') return fakeSkills
    return undefined
  },
  inject: (_deps, cb) => cb({ connection }),
}

const mod = await import(pathToFileURL(join(lib, 'index.js')).href)
await mod.apply(ctx)

let pass = 0
let fail = 0
const say = console.log.bind(console)
const check = (name, cond, extra = '') => {
  if (cond) { pass++; say('  ok  ', name) }
  else { fail++; say('  FAIL', name, extra) }
}

check('RPC 路由已注册', registered >= 1 && typeof routes['POST /api/gaea-toolbox'] === 'function', `registered=${registered}`)
const res = await routes['POST /api/gaea-toolbox'](new Request('http://gaea.local/api/gaea-toolbox', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ endpoint: 'inventory', payload: {} }),
}))
const doc = await res.json()
const skills = doc?.value?.presets?.[0]?.skills || []
const byName = Object.fromEntries(skills.map((skill) => [skill.name, skill.description]))

check('inventory 返回四个测试技能', skills.length === 4, `count=${skills.length}`)
for (const f of fixtures) {
  check(`${f.dir}：description 完整解析`, byName[f.dir] === f.expected, JSON.stringify(byName[f.dir]))
}

const rpc = async (endpoint, payload = {}) => {
  const response = await routes['POST /api/gaea-toolbox'](new Request('http://gaea.local/api/gaea-toolbox', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload }),
  }))
  return response.json()
}
const patchFile = join(patchDir, 'cordis.patch.yml')

const disabled = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: false })
let patchNow = readFileSync(patchFile, 'utf8')
check('MCP 停用：结构化写链落入目标行', disabled.ok && disabled.value?.disabled === true && patchNow.includes('disabled: true'), JSON.stringify(disabled))
check('结构化写入保留注释和其余文本', patchNow.includes('# fixture comment must survive structured edits') && patchNow.includes('command: test-mcp.exe'))
const enabled = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: true })
patchNow = readFileSync(patchFile, 'utf8')
check('MCP 启用：只移除 disabled 行', enabled.ok && enabled.value?.disabled === false && !patchNow.includes('disabled: true'), JSON.stringify(enabled))
// 目标行没有 disabled 键时「启用」= no-op（2026-12-19 审计：旧判定把 undefined 当
// 另一态，落到插入分支插出 disabled: true、再被写后自检弹回报错）
const againEnabled = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: true })
check('MCP 已启用的行再点启用：no-op 不改文件', againEnabled.ok && againEnabled.value?.changed === false && againEnabled.value?.disabled === false && readFileSync(patchFile, 'utf8') === patchNow, JSON.stringify(againEnabled))

// ── 写链并发保护 ──
// ① 写者锁被别的写者持有（锁文件记录的 PID 仍存活）→ 不写，如实报占用。
const lockFile = join(patchDir, 'package.json.lock')
const beforeLock = readFileSync(patchFile, 'utf8')
writeFileSync(lockFile, `${process.pid}\n`, 'utf8')
const blocked = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: false })
check('写者锁被占：拒绝写入且文件不变', blocked.ok === false && String(blocked.error?.message || '').includes('占用') && readFileSync(patchFile, 'utf8') === beforeLock, JSON.stringify(blocked))
rmSync(lockFile, { force: true })

// ② 不认锁的写者在工具箱读入之后改了文件：在写临时文件前插入一次外部追加来模拟，
//    提交前的内容比对必须发现并放弃，对方的改动原样保留。
const realWriteFile = fs.promises.writeFile
let injectExternalWrite = true
fs.promises.writeFile = async (target, data, ...rest) => {
  if (injectExternalWrite && String(target).includes('.tmp-')) {
    injectExternalWrite = false
    appendFileSync(patchFile, '# external writer was here\n', 'utf8')
  }
  return realWriteFile(target, data, ...rest)
}
syncBuiltinESMExports()
const lost = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: false })
fs.promises.writeFile = realWriteFile
syncBuiltinESMExports()
patchNow = readFileSync(patchFile, 'utf8')
const leftovers = readdirSync(patchDir).filter((name) => name.includes('.tmp-') || name.endsWith('.lock'))
check('读入后被外部改写：放弃本次写入', lost.ok === false && String(lost.error?.message || '').includes('其他写者改动'), JSON.stringify(lost))
check('外部改动保留、本次改动未落盘', patchNow.includes('# external writer was here') && !patchNow.includes('disabled: true'))
check('不留临时文件与锁文件', leftovers.length === 0, JSON.stringify(leftovers))
const retried = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: false })
check('重试成功且外部改动仍在', retried.ok && retried.value?.disabled === true && readFileSync(patchFile, 'utf8').includes('# external writer was here'), JSON.stringify(retried))
const reEnabled = await rpc('toggleMcp', { preset: 'preset-test', rowId: 'mcp-test', enable: true })
check('再次启用', reEnabled.ok && reEnabled.value?.disabled === false, JSON.stringify(reEnabled))

const skillOff = await rpc('toggleSkill', { preset: 'preset-test', dir: skillRoot, enable: false })
patchNow = readFileSync(patchFile, 'utf8')
check('技能停用：登记路径移除', skillOff.ok && skillOff.value?.enabled === false && !patchNow.includes(skillRoot.replace(/\//g, '\\')) && !patchNow.includes(skillRoot), JSON.stringify(skillOff))
// 禁用最后一项后只剩空键（customSkillDirs: → null）：不得残留 ' []' 拼接残迹
//（2026-12-19 审计：旧代码先往首项位置拼 ' []' 再删行，全靠删行抹掉残迹）
check('技能停用：不残留 [] 拼接残迹', !patchNow.includes('[]'), JSON.stringify(patchNow.split('\n').slice(-5)))
const skillOn = await rpc('toggleSkill', { preset: 'preset-test', dir: skillRoot, enable: true })
patchNow = readFileSync(patchFile, 'utf8')
check('技能启用：登记路径恢复且其余注释仍在', skillOn.ok && skillOn.value?.enabled === true && patchNow.includes('# fixture comment must survive structured edits') && patchNow.includes('customSkillDirs:'), JSON.stringify(skillOn))

const validFile = join(skillsDir, 'plain-last', 'SKILL.md')
const validRead = await rpc('readSkill', { skillFile: validFile })
check('readSkill：登记技能根内 SKILL.md 可读', validRead.ok && validRead.value?.text?.includes('Plain last'), JSON.stringify(validRead))
const outside = join(home, 'outside')
mkdirSync(outside, { recursive: true })
writeFileSync(join(outside, 'SKILL.md'), 'OUTSIDE-SECRET', 'utf8')
const lexicalEscape = join(skillsDir, '..', 'outside', 'SKILL.md')
const escapeRead = await rpc('readSkill', { skillFile: lexicalEscape })
check('readSkill：拒绝 .. 逃逸', escapeRead.ok === false && String(escapeRead.error?.message || '').includes('拒绝读取'), JSON.stringify(escapeRead))

const link = join(skillsDir, 'linked-outside')
let linked = false
try {
  symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir')
  linked = true
} catch {
  say('  skip  当前环境不能创建目录联接，跳过 symlink 越界用例')
}
if (linked) {
  const symlinkRead = await rpc('readSkill', { skillFile: join(link, 'SKILL.md') })
  check('readSkill：拒绝 symlink/junction 逃逸', symlinkRead.ok === false && String(symlinkRead.error?.message || '').includes('拒绝读取'), JSON.stringify(symlinkRead))
  unlinkSync(link)
}

// ── 板块能力面（face，蒸馏自 dsh-tool-set 的运行树读法）──
// 冒烟前半段的 inventory 已建过一次 face 缓存；这里显式失效后按新假服务断言。
mod._invalidateFaceCacheForTest()
mountLog.length = 0
disposals.length = 0
const faceRes = await rpc('inventory')
const face = faceRes?.value?.face
check('face 随 inventory 返回且无错误', faceRes.ok && face && typeof face.at === 'number' && !faceRes.value?.faceError, JSON.stringify({ err: faceRes?.value?.faceError }))
check('能力面 id 统一为补丁节点口径（裸运行 id 自动补 preset-）', (face?.presets || []).every((p) => String(p.id).startsWith('preset-')) && (face?.presets || []).some((p) => p.id === 'preset-pantheon-x'), JSON.stringify((face?.presets || []).map((p) => p.id)))
const faceById = Object.fromEntries((face?.presets || []).map((p) => [p.id, p]))
check('坐席预设不进能力面（ACP 绑定行排除）', face && face.presets.length === 3 && !faceById['preset-seat-x'], JSON.stringify((face?.presets || []).map((p) => p.id)))
const pantheonFace = faceById['preset-pantheon-x']
check('众神殿预设带显示名', pantheonFace && pantheonFace.name === '众神模式', JSON.stringify(pantheonFace))
const nativeNames = (pantheonFace?.native || []).map((t) => t.name)
check('原生工具入 native 且 mcp__ 前缀不分桶进去', nativeNames.includes('pantheon_chair_dispatch') && nativeNames.includes('tool_fs_read') && nativeNames.every((n) => !n.startsWith('mcp__')), JSON.stringify(nativeNames))
const fsTool = (pantheonFace?.native || []).find((t) => t.name === 'tool_fs_read')
check('只读注解透传', fsTool && fsTool.readOnly === true, JSON.stringify(fsTool))
const gaeaX = pantheonFace?.mcp?.['gaea-x'] || []
check('mcp__<服务>__ 前缀按服务分桶且短名还原', gaeaX.length === 2 && gaeaX.every((t) => t.full?.startsWith('mcp__gaea-x__') && !t.name.includes('__')), JSON.stringify(gaeaX))
check('技能目录带来源与 modelInvocable', (pantheonFace?.skills || []).length === 3 && pantheonFace.skills.every((s) => typeof s.source === 'string' && typeof s.modelInvocable === 'boolean') && pantheonFace.skills.find((s) => s.name === 'hidden-skill')?.modelInvocable === false, JSON.stringify(pantheonFace?.skills))
check('损坏预设如实带 error 且不拖垮其余', faceById['preset-broken']?.error?.includes('preset composition failed') === true && (faceById['preset-test']?.native || []).map((t) => t.name).includes('tool_web_search'), JSON.stringify(faceById['preset-broken']?.error))
check('每个作用域都释放（acquire 与 dispose 配对）', mountLog.length === disposals.length && mountLog.length === 2, `mount=${mountLog.length} dispose=${disposals.length}`)
const mountAfterFirst = mountLog.length
await rpc('inventory')
check('face 走 TTL 缓存：第二次 inventory 不重挂作用域', mountLog.length === mountAfterFirst, `mount=${mountLog.length}`)
mod._invalidateFaceCacheForTest()
fakeRoster.push({ id: 'preset-fresh', name: '新板块', order: 7 })
const faceRes2 = await rpc('inventory')
check('缓存失效后重建反映新花名册', (faceRes2?.value?.face?.presets || []).some((p) => p.id === 'preset-fresh'), JSON.stringify((faceRes2?.value?.face?.presets || []).map((p) => p.id)))
mod._invalidateFaceCacheForTest()

cleanup()
console.log(`toolbox host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
