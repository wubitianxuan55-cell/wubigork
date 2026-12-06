// 同步 DSH-better-sidebar 推荐的三个文件预览插件到 gaea 自有资产。
//
// 这里把各插件的 client 半取进 gaea 自有资产：
//   · Office: @huanlin/dsh-plugin-better-sidebar-plugin-office
//     —— 不是 npm 原包：gaea 在上游源码上重建的增强包（带样式的 XLSX 转换器），
//        来源基线与改动范围记在 gaePatch 里，并写进 NOTICE 如实声明。
//   · Audio:  @huanlin/dsh-plugin-better-sidebar-plugin-audio（npm 原包，原样拷贝）
//   · Video:  dsh-video-preview（npm 原包，原样拷贝）
//
// 默认从隔离 DSH 的 web profile 读取（C:\AI\dsh\home\profiles\web）。
// 产物入库到 frontend/public/vendor/dsh-preview-plugins/，同时写
// frontend/src/gaea/betterSidebar/preview-plugins.meta.json 供 --check 与测试对账。
//
// 用法：
//   node scripts/sync-dsh-preview-plugins.mjs
//   node scripts/sync-dsh-preview-plugins.mjs --check
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const checkOnly = process.argv.includes('--check')
const dshHome = process.env.DSH_HOME ?? 'C:/AI/dsh/home'
const profileNodeModules = path.join(dshHome, 'profiles', 'web', 'node_modules')
const vendorDir = path.join(repoRoot, 'frontend', 'public', 'vendor', 'dsh-preview-plugins')
const metaFile = path.join(
  repoRoot,
  'frontend',
  'src',
  'gaea',
  'betterSidebar',
  'preview-plugins.meta.json',
)

const PLUGINS = [
  {
    family: 'office',
    packageName: '@huanlin/dsh-plugin-better-sidebar-plugin-office',
    moduleId: '@huanlin/dsh-plugin-better-sidebar-plugin-office',
    client: ['lib', 'client.js'],
    vendorName: 'office.js',
    licenseName: 'office.LICENSE',
    upstream: 'HuanLinOTO/dsh-plugin-better-sidebar-plugin-office',
    // The enhanced XLSX converter links ExcelJS into the upstream client bundle.
    // Keep its license next to the bundle and pin it for deterministic offline checks.
    embeddedLicenses: [
      {
        packageName: 'exceljs',
        version: '4.4.0',
        license: 'MIT',
        licenseFile: 'exceljs.LICENSE',
        sha256: '2ed526b7e7c7681dc2347995b5036ddf73dc27d0539cdea59b6d4a72b63a57a0',
      },
    ],
    gaePatch: {
      name: 'xlsx-style-fidelity',
      sourceBaseline:
        'HuanLinOTO/dsh-plugin-better-sidebar-plugin-office@fbafdc6 (package 0.1.2; npm 0.2.0 publishes no source and differs only by rebuild noise)',
      sourceTree: 'C:/AI/wubigrok/plugins/dsh-plugin-better-sidebar-plugin-office',
      changes:
        'ExcelJS-based XLSX converter (styles, merges, dimensions, frozen panes, shared formulas) with a sanitized retry for chart-only drawings; the rest of the plugin is upstream.',
    },
  },
  {
    family: 'audio',
    packageName: '@huanlin/dsh-plugin-better-sidebar-plugin-audio',
    moduleId: '@huanlin/dsh-plugin-better-sidebar-plugin-audio',
    client: ['lib', 'client.js'],
    vendorName: 'audio.js',
    licenseName: 'audio.LICENSE',
    upstream: 'HuanLinOTO/dsh-plugin-better-sidebar-plugin-audio',
  },
  {
    family: 'video',
    packageName: 'dsh-video-preview',
    moduleId: 'dsh-video-preview',
    client: ['client.js'],
    vendorName: 'video.js',
    licenseName: 'video.LICENSE',
    upstream: 'zemul/dsh-video-preview',
  },
]

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function buildMeta() {
  return {
    vendor: 'dsh-preview-plugins',
    plugins: PLUGINS.map((plugin) => {
      const packageDir = path.join(profileNodeModules, ...plugin.packageName.split('/'))
      const packageJson = readJson(path.join(packageDir, 'package.json'))
      if (packageJson.name !== plugin.packageName) {
        throw new Error(`包名不符：${packageJson.name} != ${plugin.packageName}`)
      }
      const clientFile = path.join(packageDir, ...plugin.client)
      const client = fs.readFileSync(clientFile)
      const modulePattern = new RegExp(
        `__ModuleLoader__\\.load\\(\\{\\s*id:\\s*["']${plugin.moduleId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`,
      )
      if (!modulePattern.test(client.toString('utf8'))) {
        throw new Error(`${plugin.packageName} 的 client 入口没有登记预期模块 id ${plugin.moduleId}`)
      }
      const licenseFile = path.join(packageDir, 'LICENSE')
      const license = fs.existsSync(licenseFile) ? fs.readFileSync(licenseFile) : Buffer.alloc(0)
      const embeddedLicenses = (plugin.embeddedLicenses ?? []).map((embedded) => {
        const embeddedLicenseFile = path.join(vendorDir, embedded.licenseFile)
        if (!fs.existsSync(embeddedLicenseFile)) {
          throw new Error(`嵌入式依赖许可证不存在：${embeddedLicenseFile}`)
        }
        const embeddedLicense = fs.readFileSync(embeddedLicenseFile)
        if (sha256(embeddedLicense) !== embedded.sha256) {
          throw new Error(`嵌入式依赖许可证哈希不一致：${embeddedLicenseFile}`)
        }
        return {
          package: embedded.packageName,
          version: embedded.version,
          license: embedded.license,
          licenseFile: embedded.licenseFile,
          licenseSha256: embedded.sha256,
        }
      })
      const result = {
        family: plugin.family,
        package: plugin.packageName,
        version: String(packageJson.version),
        upstream: plugin.upstream,
        license: String(packageJson.license ?? ''),
        moduleId: plugin.moduleId,
        clientUrl: `/vendor/dsh-preview-plugins/${plugin.vendorName}`,
        file: plugin.vendorName,
        bytes: client.length,
        sha256: sha256(client),
        licenseFile: license.length > 0 ? plugin.licenseName : null,
        licenseSha256: license.length > 0 ? sha256(license) : null,
      }
      if (embeddedLicenses.length > 0) result.embeddedLicenses = embeddedLicenses
      if (plugin.gaePatch !== undefined) result.gaePatch = plugin.gaePatch
      return result
    }),
  }
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function check(meta) {
  if (!fs.existsSync(metaFile)) throw new Error(`元数据不存在：${metaFile}`)
  const current = readJson(metaFile)
  const fresh = buildMeta()
  if (!sameJson(current, fresh)) throw new Error('插件元数据或来源包版本/哈希发生变化，请重新同步')
  for (const plugin of fresh.plugins) {
    const file = path.join(vendorDir, plugin.file)
    if (!fs.existsSync(file)) throw new Error(`入库产物不存在：${file}`)
    const raw = fs.readFileSync(file)
    if (raw.length !== plugin.bytes || sha256(raw) !== plugin.sha256) {
      throw new Error(`入库产物哈希不一致：${file}`)
    }
    if (plugin.licenseFile !== null) {
      const licenseFile = path.join(vendorDir, plugin.licenseFile)
      if (!fs.existsSync(licenseFile)) throw new Error(`许可证不存在：${licenseFile}`)
      const license = fs.readFileSync(licenseFile)
      if (sha256(license) !== plugin.licenseSha256) {
        throw new Error(`许可证哈希不一致：${licenseFile}`)
      }
    }
  }
  console.log(
    `check OK: ${fresh.plugins.length} preview plugins (${fresh.plugins
      .map((plugin) => `${plugin.family} ${plugin.version}`)
      .join(', ')})`,
  )
}

function sync(meta) {
  fs.mkdirSync(vendorDir, { recursive: true })
  for (const plugin of meta.plugins) {
    const packageDir = path.join(profileNodeModules, ...plugin.package.split('/'))
    fs.copyFileSync(
      path.join(packageDir, ...(plugin.family === 'video' ? ['client.js'] : ['lib', 'client.js'])),
      path.join(vendorDir, plugin.file),
    )
    if (plugin.licenseFile !== null) {
      fs.copyFileSync(path.join(packageDir, 'LICENSE'), path.join(vendorDir, plugin.licenseFile))
    }
  }
  const notice = [
    '# DSH preview plugin bundles',
    '',
    'These browser bundles are taken from the following upstream npm packages and applied',
    'through the dsh-better-sidebar host facade. A bundle without a "Modified by gaea"',
    'entry below is the published package, copied verbatim.',
    '',
    ...meta.plugins.flatMap((plugin) => [
      `## ${plugin.package} ${plugin.version}`,
      '',
      `- Upstream: https://github.com/${plugin.upstream}`,
      `- License: ${plugin.license || 'see package metadata'}`,
      `- Bundle: ${plugin.file}`,
      `- Bundle SHA256: ${plugin.sha256}`,
      '',
      ...(plugin.gaePatch === undefined
        ? []
        : [
            `- Modified by gaea: ${plugin.gaePatch.name}`,
            `- Source baseline: ${plugin.gaePatch.sourceBaseline}`,
            `- Changes: ${plugin.gaePatch.changes}`,
            '',
          ]),
      ...(plugin.embeddedLicenses ?? []).flatMap((embedded) => [
        `- Embedded dependency: ${embedded.package} ${embedded.version}`,
        `- Embedded license: ${embedded.license}`,
        `- Embedded license file: ${embedded.licenseFile}`,
        `- Embedded license SHA256: ${embedded.licenseSha256}`,
        '',
      ]),
    ]),
  ].join('\n')
  fs.writeFileSync(path.join(vendorDir, 'NOTICE.md'), notice, 'utf8')
  fs.mkdirSync(path.dirname(metaFile), { recursive: true })
  fs.writeFileSync(metaFile, `${JSON.stringify(meta, null, 2)}\n`, 'utf8')
  console.log(
    `synced: ${meta.plugins.map((plugin) => `${plugin.family}@${plugin.version}`).join(', ')}`,
  )
}

try {
  const meta = buildMeta()
  if (checkOnly) check(meta)
  else sync(meta)
} catch (error) {
  console.error(`sync-dsh-preview-plugins: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
