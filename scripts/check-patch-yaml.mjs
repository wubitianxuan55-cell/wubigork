// Validate the V5 profile patch layer parses and key entries are as expected.
import fs from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire('C:/AI/Gaea/node_modules/@deepseek-ai/dsh/lib/bin.js')
const yaml = require('yaml')
const doc = yaml.parse(fs.readFileSync('C:/AI/Gaea/home/profiles/web/cordis.patch.yml', 'utf8'))
console.log('patch entries:', doc.length)

const ins = doc.find((e) => e.insert)
const preset = ins.insert.find((p) => p.config && p.config.id === 'gaea-test')
console.log('gaea-test rows:', preset.config.plugins.map((p) => p.id ?? p.name).join(', '))

// preset-model 是宿主级条目（v0.3）：bindings 按预设 id 配绑定
const pm = doc.find((e) => e.id === 'preset-model' && !e.insert)
console.log('preset-model bindings:', JSON.stringify(pm?.config?.bindings))
if (!pm?.config?.bindings?.['gaea-test'] || pm.config.bindings['gaea-test'].model !== 'deepseek-chat') {
  console.error('FAIL: preset-model host entry missing or wrong')
  process.exit(1)
}

// dsh-ops 必须处于有意禁用（挂起等上游）
const ops = doc.filter((e) => e.id === 'dsh-ops')
console.log('dsh-ops entries:', ops.length, 'disabled:', ops.map((o) => !!o.disabled).join(','))
if (ops.length !== 1 || !ops[0].disabled) {
  console.error('FAIL: dsh-ops should be exactly one disabled (suspended) entry')
  process.exit(1)
}
console.log('patch check OK')
