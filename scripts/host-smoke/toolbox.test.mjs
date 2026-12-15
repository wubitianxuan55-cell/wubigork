// toolbox.test.mjs — 工具箱宿主半边的技能描述解析回归。
// 覆盖 description 位于 frontmatter 最后一行（双引号/单引号/无引号）以及后面还有
// metadata 键的形状，防止末尾描述被漏读成「未填写描述」。
// 用法：node toolbox.test.mjs <plugins/gaea-toolbox/lib 目录>
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
  '- id: preset-test',
  '  name: test-preset',
  '  config:',
  '    plugins:',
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
const ctx = {
  effect: (fn) => fn(),
  get: (name) => (name === 'connection' ? connection : undefined),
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

cleanup()
console.log(`toolbox host smoke: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
