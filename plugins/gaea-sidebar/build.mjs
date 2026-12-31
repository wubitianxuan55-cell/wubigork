// Build gaea-sidebar client bundle: esbuild CJS body wrapped in the
// window.__ModuleLoader__ registration, same shape as gaea-toolbox.
// 2027-01-01 前这里委托 scripts/fork-sidebar.mjs（对官方 ui-sidebar 压缩包做字符串手术）；
// 左列交还官方件后本包是手写 TSX，与其余面板同一套构建。
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const ID = 'gaea-sidebar'

const out = await build({
  entryPoints: [join(root, 'client/index.tsx')],
  bundle: true,
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  legalComments: 'none',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/*'],
  write: false,
})

const body = out.outputFiles[0].text
const KEY = `__${ID.replace(/-/g, '_').toUpperCase()}__`
const banner = `window.__ModuleLoader__.load({ id: '${ID}', factory: (require) => {\n` +
  `  (window).${KEY} = ((window).${KEY} || 0) + 1;\n` +
  `  var module = { exports: {} };\n  var exports = module.exports;\n  try {\n` +
  `  (function (require, module, exports) {\n`
const footer = `\n  })(require, module, module.exports);\n` +
  `  } catch (e) { (window).${KEY.slice(0, -2)}_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }\n` +
  `  return module.exports;\n}});\n`

mkdirSync(join(root, 'lib'), { recursive: true })
writeFileSync(join(root, 'lib/client.js'), banner + body + footer)
console.log(`${ID} lib/client.js written, ${((banner.length + body.length + footer.length) / 1024).toFixed(1)} KB`)
