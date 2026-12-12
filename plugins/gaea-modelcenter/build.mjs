// Build gaea-modelcenter client bundle: esbuild CJS body wrapped in the
// window.__ModuleLoader__ registration, same shape as brand-gaea (M0-verified
// third-party client plugin form). Every external stays as a require()
// resolved by the module system against the shared base.
import { build } from 'esbuild'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const ID = 'gaea-modelcenter'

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
const banner = `window.__ModuleLoader__.load({ id: '${ID}', factory: (require) => {\n` +
  `  (window).__${ID.replace(/-/g, '_').toUpperCase()}__ = ((window).__${ID.replace(/-/g, '_').toUpperCase()}__ || 0) + 1;\n` +
  `  var module = { exports: {} };\n  var exports = module.exports;\n  try {\n` +
  `  (function (require, module, exports) {\n`
const footer = `\n  })(require, module, module.exports);\n` +
  `  } catch (e) { (window).__${ID.replace(/-/g, '_').toUpperCase()}_ERROR__ = 'factory: ' + String(e && (e.stack || e.message || e)); }\n` +
  `  return module.exports;\n}});\n`

mkdirSync(join(root, 'lib'), { recursive: true })
writeFileSync(join(root, 'lib/client.js'), banner + body + footer)
// M0 三坑①：出包必跑 node --check
console.log(`${ID} lib/client.js written, ${((banner.length + body.length + footer.length) / 1024).toFixed(1)} KB`)
