// check-mobile-entry.mjs — 手机局域网入口的静态钉子（2026-12-19 计划阶段 1）。
// 钉四件事：
//   1. start-v5-web.ps1 的 spawn 行仍钉 --host 127.0.0.1（防被改成通配或按网卡绑定——
//      直接改绑会让启动器探活、面板守护与 web-url.txt 这些回环消费者失联）；
//   2. --trusted-host 只能来自 DSH_WEB_TRUSTED_HOSTS 的展开，不得在启动脚本里硬编码
//      具体 authority（信任清单必须每 boot 现算；natapp 域名后续进同一环境变量）；
//   3. start-v5-app.ps1 在起服务（spawn start-v5-web.ps1）之前设置 DSH_WEB_TRUSTED_HOSTS，
//      且清单只取物理网卡的 IPv4（-Physical 过滤，排除回环 / APIPA）；
//   4. setup-mobile-lan.ps1 的防火墙规则只放行专用网络 + 本地子网，且全程不碰 3096
//      （红队实例永不外露）。
// 5–8. natapp 通道与直连通道（2026-12-21，公网 IPv6 + 域名，Caddy 终止 HTTPS）的配置只许
//      住 home\mobile、开口只许专用网络，壳的三个基底（公网两条必须 https、直连带显式端口），
//      以及证书脚本（acme.sh 走 DNS-01：下载件钉版本与校验和、只向 LE 正式环境申请、令牌不经脚本）。
// 9. 发布签名（AGC 邀请测试的 .app）：hvigor 签名配置只住不入库的 .sign\、build-profile 只留配置名、
//      -Release 走 assembleApp 并自清、交付件不改名、加密器自检且不打印密码。
// 10. 安卓壳（卓易通里的探针 + 自助更新）：包名必须与鸿蒙 bundleName 不同、两个壳的三个基底必须一致、
//      安装包只由宿主发（版本文件匿名、包要配对、路径不带结尾斜杠）、Caddy 不得自己当文件服务器、
//      构建脚本带三道包内闸、写 version.json、不打印签名密码。
// 11. 鸿蒙壳的指定设备发布（原内部测试）：发布清单与安装包由宿主匿名发（应用市场安装器不带 cookie）、
//      包名带版本号且答 Range、发布脚本用发布证书 + 指定设备发布 Profile、清单签名工具钉七个 SHA256、
//      deployDomain 取隧道基底（裸域名）、壳只认 https 清单、工具箱给发布包抬起日志级别。
// 12. 壳 ↔ 宿主的更新契约（2026-12-26）：GaeaUpdater 的 VERSION_PATH 与宿主注册的匿名路由同串、
//      version.json 的字段名与 ShellVersion 接口同名——这条链断哪一头都是「更新检查静默
//      404 / undefined、壳永远不出更新卡」，没有别的信号。
// ps1 的扫描一律先剥掉整行注释再扫，避免文档性文字撞上代码断言。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(root, p), 'utf8')
// 整行注释剥除（这些 ps1 没有行尾 # 注释的写法，integrity 足够）
const stripFullLineComments = (text) =>
  text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

let bad = 0
const fail = (msg) => { bad += 1; console.error('FAIL: ' + msg) }

// 1) 监听钉回环
const web = stripFullLineComments(read('start-v5-web.ps1'))
const spawnLines = web.split('\n').filter((l) => l.includes('node.exe') && / web /.test(l))
if (spawnLines.length === 0) fail('start-v5-web.ps1: dsh web spawn line not found')
for (const l of spawnLines) {
  if (!l.includes('--host 127.0.0.1')) fail('start-v5-web.ps1 spawn line no longer pins --host 127.0.0.1: ' + l.trim())
}

// 2) trusted-host 只经环境变量展开；不得硬编码 authority
if (!web.includes('--trusted-host')) fail('start-v5-web.ps1 lost the --trusted-host expansion')
if (!web.includes('DSH_WEB_TRUSTED_HOSTS')) fail('start-v5-web.ps1 lost DSH_WEB_TRUSTED_HOSTS')
for (const m of web.matchAll(/--trusted-host[ \t]+["']?([^@'"\s][^"'\s]*)/g)) {
  if (m[1] !== '$authority') fail('start-v5-web.ps1 hardcodes a trusted authority: ' + m[1])
}

// 3) 编排层先设清单再起服务（spawn 点取 Join-Path 引用脚本的那一行，不吃头部注释里的提及）
const app = stripFullLineComments(read(join('scripts', 'start-v5-app.ps1')))
const setPos = app.indexOf('$env:DSH_WEB_TRUSTED_HOSTS =')
if (setPos === -1) {
  fail('start-v5-app.ps1 does not set DSH_WEB_TRUSTED_HOSTS')
} else {
  const spawnRef = app.indexOf("Join-Path $root 'start-v5-web.ps1'")
  if (spawnRef !== -1 && setPos > spawnRef) fail('start-v5-app.ps1 sets DSH_WEB_TRUSTED_HOSTS after the spawn line')
}
if (!app.includes('Get-NetAdapter -Physical')) {
  fail('start-v5-app.ps1 trusted-host list must come from physical adapters only (-Physical)')
}

// 4) 传输层开口的边界：专用网络 + 本地子网；不碰红队端口；只建 per-NIC 转发行
//（2026-12-19 实测：通配 0.0.0.0 行的独占 socket 挡死宿主回环绑定 WSAEACCES 10013，
// iphlpsvc 空闲停机还会带走监听——通配路径已删，装机时顺带拉起 iphlpsvc）
const setup = stripFullLineComments(read(join('scripts', 'setup-mobile-lan.ps1')))
if (!/-RemoteAddress\s+LocalSubnet/.test(setup)) fail('setup-mobile-lan.ps1 firewall rule must scope RemoteAddress to LocalSubnet')
if (!/-Profile\s+Private/.test(setup)) fail('setup-mobile-lan.ps1 firewall rule must be Private-profile only')
if (/3096/.test(setup)) fail('setup-mobile-lan.ps1 must never touch the red-team port 3096')
if (/Add-PortProxy\s+'0\.0\.0\.0'/.test(setup)) fail('setup-mobile-lan.ps1 must never add a wildcard portproxy row (blocks the host loopback bind)')
if (!/Remove-AllPortProxies @\('0\.0\.0\.0'\)/.test(setup)) fail('setup-mobile-lan.ps1 must remove any legacy wildcard portproxy row on setup')
if (!/Start-Service -Name iphlpsvc/.test(setup)) fail('setup-mobile-lan.ps1 must start iphlpsvc when stopped (the portproxy listener dies with it)')

// 5) natapp 通道（阶段 3）：配置只允许住 home\mobile（/home/* 已 git-ignored，
//    authtoken 永不入库）；watchdog 存在且同样只认 home\mobile 的配置，全程不碰红队口。
const wdPath = join(root, 'scripts', 'natapp-watchdog.ps1')
let wd = ''
try { wd = stripFullLineComments(readFileSync(wdPath, 'utf8')) } catch { fail('scripts/natapp-watchdog.ps1 missing (natapp channel watchdog)') }
if (wd) {
  if (!/home\\mobile\\channel\.json/.test(wd)) fail('natapp-watchdog.ps1 must read the channel config from home\\mobile\\channel.json only')
  if (/3096/.test(wd)) fail('natapp-watchdog.ps1 must never touch the red-team port 3096')
}
{
  const appRaw = stripFullLineComments(readFileSync(join('scripts', 'start-v5-app.ps1'), 'utf8'))
  if (!appRaw.includes('home\\mobile\\channel.json')) fail('start-v5-app.ps1 must read the natapp channel config from home\\mobile\\channel.json only')
  if (!appRaw.includes('natapp-watchdog.ps1')) fail('start-v5-app.ps1 must spawn the natapp watchdog when the channel is enabled')
}

// 6) 直连通道（2026-12-21，IPv6 路）：开口只许配置里的那一个 TCP 端口 + 专用网络；
//    Caddyfile 由脚本按 channel.json 的 direct 段生成、只住 home\mobile\caddy、只转给
//    回环宿主；编排层从 direct 段取域名进同一份信任清单、保活一个 caddy；不碰红队口。
const directPath = join(root, 'scripts', 'setup-mobile-direct.ps1')
let direct = ''
try { direct = stripFullLineComments(readFileSync(directPath, 'utf8')) } catch { fail('scripts/setup-mobile-direct.ps1 missing (direct channel setup)') }
if (direct) {
  if (!/-Profile\s+Private/.test(direct)) fail('setup-mobile-direct.ps1 firewall rule must be Private-profile only')
  if (!/-Protocol\s+TCP\s+-LocalPort\s+\$publicPort\b/.test(direct)) fail('setup-mobile-direct.ps1 must open only the configured public TCP port')
  if (!/reverse_proxy 127\.0\.0\.1:\$Port/.test(direct)) fail('setup-mobile-direct.ps1 Caddyfile must proxy to the loopback host only')
  if (!/home\\mobile\\channel\.json/.test(direct)) fail('setup-mobile-direct.ps1 must read the direct config from home\\mobile\\channel.json only')
  if (!/home\\mobile\\caddy/.test(direct)) fail('setup-mobile-direct.ps1 must keep the Caddyfile under home\\mobile\\caddy')
  if (/3096/.test(direct)) fail('setup-mobile-direct.ps1 must never touch the red-team port 3096')
}
if (!/\$channel\.direct\b/.test(app)) fail('start-v5-app.ps1 must take the direct channel from home\\mobile\\channel.json ($channel.direct)')
if (!/home\\mobile\\caddy/.test(app)) fail('start-v5-app.ps1 must keep caddy and its certificates under home\\mobile\\caddy')

// 7) 壳的三个基底：两个公网基底（直连、隧道）必须是 https——公网明文会把启动令牌和
//    签名 cookie 裸露出去，而且非安全上下文下麦克风不可用；局域网基底是带端口的 IPv4 字面量。
{
  const net = read(join('tools', 'gaea-mobile-shell', 'entry', 'src', 'main', 'ets', 'common', 'GaeaNet.ets'))
  const base = (name) => (net.match(new RegExp(name + ": string = '([^']+)'")) || [])[1]
  for (const name of ['wanBaseUrl', 'tunnelBaseUrl']) {
    const url = base(name)
    if (!url || !url.startsWith('https://')) fail('GaeaNet.ets ' + name + ' must be an https origin: ' + url)
  }
  const lan = base('lanBaseUrl')
  if (!lan || !/^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(lan)) fail('GaeaNet.ets lanBaseUrl must be an http IPv4 literal with a port: ' + lan)
  // 直连带显式端口：这条线路上游封了入站 443（2026-12-21 抓包），不带端口就是回到被封的口上
  const wan = base('wanBaseUrl')
  if (wan && !/^https:\/\/[^\s/:]+:\d+$/.test(wan)) fail('GaeaNet.ets wanBaseUrl must carry an explicit port (inbound 443 is blocked upstream on this line): ' + wan)
}

// 8) 证书（2026-12-21）：Caddy 自己的 ACME 在这条线路上验证不了（LE 只走 80 / 443），
//    所以证书由 acme.sh 走 DNS-01 签、Caddy 只读文件。钉死：两个下载件钉版本 + SHA256；
//    只向 Let's Encrypt 正式环境申请；dynv6 令牌只从 wuDesk 的文件里读、经环境变量递给
//    acme.sh，脚本里不得出现令牌字面量；入口脚本只有配置点名了证书文件才写 tls 行。
{
  const certPath = join(root, 'scripts', 'setup-mobile-cert.ps1')
  let cert = ''
  try { cert = stripFullLineComments(readFileSync(certPath, 'utf8')) } catch { fail('scripts/setup-mobile-cert.ps1 missing (DNS-01 certificate setup)') }
  if (cert) {
    if (!/\$acmeVersion\s*=\s*'\d+\.\d+\.\d+'/.test(cert)) fail('setup-mobile-cert.ps1 must pin the acme.sh version')
    if ((cert.match(/\$acme(Sh|DnsApi)Hash\s*=\s*'[0-9a-f]{64}'/g) || []).length !== 2) fail('setup-mobile-cert.ps1 must pin SHA256 for both acme.sh and its dynv6 provider')
    if (!/--server',\s*'letsencrypt'/.test(cert)) fail('setup-mobile-cert.ps1 must issue from Let\'s Encrypt production only')
    if (!/EnvironmentVariables\['DYNV6_TOKEN'\]/.test(cert)) fail('setup-mobile-cert.ps1 must hand the dynv6 token to acme.sh through the environment')
    if (/Bearer\s+[A-Za-z0-9_-]{8,}/.test(cert)) fail('setup-mobile-cert.ps1 must never contain the dynv6 token itself')
    if (!/Read-Token/.test(cert)) fail('setup-mobile-cert.ps1 must read the dynv6 token from the DDNS task\'s file')
    if (!/EnvironmentVariables\['CURL_HOME'\]/.test(cert)) fail('setup-mobile-cert.ps1 must pin the API hosts to IPv6 for acme.sh (CURL_HOME)')
    if (/3096/.test(cert)) fail('setup-mobile-cert.ps1 must never touch the red-team port 3096')
  }
  if (direct && !/\$certFiles\.Cert\.Replace\('\\', '\/'\), \$certFiles\.Key\.Replace\('\\', '\/'\)/.test(direct)) {
    fail('setup-mobile-direct.ps1 must serve the named certificate files (tls line from $certFiles)')
  }
}

// 9) 发布签名（2026-12-21，AGC 邀请测试的出包链）：hvigor 的签名配置带加密后的密钥库密码，
//    只许住不入库的 tools\gaea-mobile-shell\.sign\（.gitignore 钉着它）；受版本控制的
//    build-profile.json5 里只许出现配置名、不得出现任何材料字段；-Release 走工程级
//    assembleApp、出完包必须删 .sign\、交付件保持 hvigor 给的原名（AGC 错误码 1015）；
//    加密器每次都按 hvigor 的解法回读自检、不得把密码写到标准输出。
{
  const ignore = read('.gitignore')
  if (!/^tools\/gaea-mobile-shell\/\.sign\/?\s*$/m.test(ignore)) fail('.gitignore must ignore tools/gaea-mobile-shell/.sign/ (hvigor signing config with encrypted passwords)')
  const profile = read(join('tools', 'gaea-mobile-shell', 'build-profile.json5'))
  if (!/"signingConfig"\s*:\s*"release"/.test(profile)) fail('build-profile.json5 product must name the release signing config ("signingConfig": "release")')
  if (/"(storePassword|keyPassword|storeFile|keyAlias|certpath)"\s*:/.test(profile)) fail('build-profile.json5 must not carry signing material, only the config name')
  const build = stripFullLineComments(read(join('scripts', 'build-mobile-shell.ps1')))
  const releaseStart = build.indexOf('if ($Release) {')
  // The debug build's hvigor line ends the release branch (comment-only lines are stripped above).
  const releaseEnd = build.indexOf('--mode module -p product=default assembleHap')
  const releaseBlock = releaseStart === -1 || releaseEnd === -1 ? '' : build.slice(releaseStart, releaseEnd)
  if (!releaseBlock) fail('build-mobile-shell.ps1 lost its -Release branch')
  if (!/--mode project -p product=default -p buildMode=release assembleApp/.test(releaseBlock)) fail('build-mobile-shell.ps1 -Release must run the project-level assembleApp in release mode')
  if (!/verify-app -inFile \$signedApp/.test(releaseBlock)) fail('build-mobile-shell.ps1 -Release must verify the signed .app before handing it out')
  if (!/Remove-Item -Recurse -Force \$signConfigDir/.test(releaseBlock)) fail('build-mobile-shell.ps1 -Release must remove .sign\\ when it finishes (also on failure)')
  if (!/Copy-Item \$signedApp \$deliverDir -Force/.test(releaseBlock)) fail('build-mobile-shell.ps1 -Release must copy the .app into a versioned folder under its own name (AGC rejects a renamed package, error 1015)')
  let signer = ''
  try { signer = read(join('scripts', 'hvigor-sign-config.mjs')) } catch { fail('scripts/hvigor-sign-config.mjs missing (writes hvigor\'s sign-config for the release .app)') }
  if (signer) {
    if (!/if \(back !== plaintext\[field\]\) throw/.test(signer)) fail('hvigor-sign-config.mjs must self-test every encrypted password the way hvigor decrypts it')
    if (/console\.(log|error|info|warn)\([^)]*\$\{[^}]*(plaintext|encrypted|storePassword|keyPassword)/.test(signer)) fail('hvigor-sign-config.mjs must never print a password')
    if (!/tools\/gaea-mobile-shell\/\.sign\/sign-config\.json5/.test(signer)) fail('hvigor-sign-config.mjs must default to tools/gaea-mobile-shell/.sign/sign-config.json5')
    if (!/path\.join\(dir, 'material'\)/.test(signer)) fail('hvigor-sign-config.mjs must keep the material folder next to the keystore (that is where hvigor reads it)')
  }
}

// 10) 安卓壳（2026-12-21，真机实证）：华为手机上的卓易通把原生鸿蒙壳也算作同名应用——
//     相同包名、不同签名直接拒装（Mate 70 Pro+ 实测），所以安卓包名必须与鸿蒙 bundleName
//     不同；两个壳的三个基底必须逐条一致（换地址只改一处会被这里拦下）；安装包只由宿主发
//     （plugins\gaea-desktop：版本文件匿名、安装包要配对 cookie、前缀路径不带结尾斜杠、只出
//     顶层的 *.apk），公网入口（Caddy）一律转给宿主、不得自己当文件服务器；构建脚本必须带着
//     「dex 在包里 / 条目名无反斜杠 / 字体在包里」三道闸（aapt2 在 Windows 上会把嵌套 assets
//     写成反斜杠条目名，.NET 的 ZipFile 曾悄悄产出没有 classes.dex 的包）、写出壳要读的
//     version.json，且不打印签名密码。
{
  const manifest = read(join('tools', 'gaea-android-shell', 'AndroidManifest.xml'))
  const pkg = (manifest.match(/\bpackage="([^"]+)"/) || [])[1]
  const harmony = read(join('tools', 'gaea-mobile-shell', 'AppScope', 'app.json5'))
  const bundle = (harmony.match(/"bundleName"\s*:\s*"([^"]+)"/) || [])[1]
  if (!pkg || !bundle) fail('AndroidManifest.xml package / app.json5 bundleName not found')
  if (pkg && bundle && pkg === bundle) fail('the Android package name must differ from the HarmonyOS bundleName (Zhuoyitong counts the native app as the same app and refuses it: same package name, different signature)')
  if (!/"com\.gaea\.shell\.MainActivity"/.test(manifest)) fail('AndroidManifest.xml must name the activity fully qualified (the manifest package and the Java package differ)')
  const java = read(join('tools', 'gaea-android-shell', 'src', 'com', 'gaea', 'shell', 'GaeaNet.java'))
  const ets = read(join('tools', 'gaea-mobile-shell', 'entry', 'src', 'main', 'ets', 'common', 'GaeaNet.ets'))
  for (const [javaName, etsName] of [['LAN', 'lanBaseUrl'], ['DIRECT', 'wanBaseUrl'], ['TUNNEL', 'tunnelBaseUrl']]) {
    const j = (java.match(new RegExp('String ' + javaName + ' = "([^"]+)"')) || [])[1]
    const e = (ets.match(new RegExp(etsName + ": string = '([^']+)'")) || [])[1]
    if (!j || !e) fail('GaeaNet: base ' + javaName + ' / ' + etsName + ' not found in both shells')
    if (j && e && j !== e) fail('GaeaNet: the two shells disagree on ' + javaName + ' (android ' + j + ' / harmonyos ' + e + ')')
  }
  if (/file_server|shell\\android|@apk/.test(direct)) fail('setup-mobile-direct.ps1 must proxy everything to the host: the Android package is served by the host (paired-only), never by Caddy as files')
  let desktop = ''
  try { desktop = read(join('plugins', 'gaea-desktop', 'lib', 'index.js')) } catch { fail('plugins/gaea-desktop/lib/index.js missing (serves the mobile shell files)') }
  if (desktop) {
    if (!/path: '\/gaea-mobile\/shell-android\.json',\s*auth: 'anonymous',/.test(desktop)) fail('gaea-desktop must serve /gaea-mobile/shell-android.json anonymously (version numbers only; the shell probes it at start)')
    // 上游规定前缀路由的路径不带结尾斜杠（匹配是 startsWith(prefix + '/')）——2026-12-21 带斜杠登记过一次，路由存在却永远匹配不上。
    const routeConst = (desktop.match(/const ANDROID_ROUTE = '([^']+)'\s*\n/) || [])[1]
    if (!routeConst) fail('gaea-desktop: the package route must be named by a const ANDROID_ROUTE')
    for (const m of desktop.matchAll(/path: (ANDROID_ROUTE|'[^']*\')/g)) {
      const literal = m[1] === 'ANDROID_ROUTE' ? routeConst : m[1].slice(1, -1)
      if (literal && /^\/gaea-mobile\/android/.test(literal) && literal.endsWith('/')) fail('gaea-desktop: the package route must not end with a slash (upstream prefix rule): ' + literal)
    }
    if (!/kind: 'prefix',\s*path: ANDROID_ROUTE,\s*handler:/.test(desktop)) fail('gaea-desktop: the package route must go straight from path to handler — no auth: anonymous, the package is paired-only')
    if (!/const APK_NAME = \/\^\[A-Za-z0-9\._-\]\+\\\.apk\$\/\s*\n/.test(desktop) || !/APK_NAME\.test\(name\)/.test(desktop)) fail('gaea-desktop: the package route must admit only a top-level *.apk name')
    if (!/home', 'mobile', 'shell'\)/.test(desktop) || !/join\(shellDir, 'android'\)/.test(desktop)) fail('gaea-desktop: shell files must be read from home\\mobile\\shell (android under it)')
  }
  let androidBuild = ''
  try { androidBuild = stripFullLineComments(read(join('scripts', 'build-android-shell.ps1'))) } catch { fail('scripts/build-android-shell.ps1 missing (builds the Android shell)') }
  if (androidBuild) {
    for (const [needle, why] of [
      ["'uf', $baseApk, '-C', $dex, 'classes.dex'", 'must add classes.dex with the JDK jar tool'],
      ['classes.dex is missing from the apk', 'must refuse a package without classes.dex'],
      ['apk entry names with backslashes', 'must refuse entry names with backslashes (AssetManager cannot open them)'],
      ['assets/$font', 'must check the bundled fonts are in the package'],
      ['home\\mobile\\signing\\android', 'must keep the signing key under home\\mobile\\signing\\android (git-ignored)'],
      ["Join-Path $deliver 'version.json'", 'must write version.json next to the package (what the shell update check reads)'],
      ["`\"sha256`\": `\"$hash`\"", 'must publish the package hash in version.json (the shell verifies the download against it)'],
    ]) if (!androidBuild.includes(needle)) fail('build-android-shell.ps1 ' + why)
    if (/Write-Host[^\n]*(\$\{?password|\$kv\[['"](storePassword|keyPassword))/.test(androidBuild)) fail('build-android-shell.ps1 must never print a signing password')
  }
}

// 11) 鸿蒙壳的指定设备发布（2026-12-21，真机实证：壳内更新卡 → 应用市场安装器 → 覆盖安装、数据保留）。
//     应用市场的安装器不带 cookie，发布清单与安装包两条路由都必须匿名；清单是精确路由、包是前缀路由
//     （路径不带结尾斜杠），只出顶层 entry-<版本号>.hap，并按官方的服务器要求答 HEAD 给大小、答 Range 回 206。
//     发布脚本只拿 home\mobile\signing\release 的发布证书与指定设备发布 Profile 签包，清单签名工具七个文件
//     逐个钉 SHA256，包名带版本号，deployDomain 取壳的隧道基底且不许带端口，-Verify 复核包签名与清单签名，
//     不打印签名密码。壳的 DeepLink 前缀固定、只认 https 清单；工具箱 quiet 要给发布包抬起壳标签的日志级别。
{
  let desktop = ''
  try { desktop = read(join('plugins', 'gaea-desktop', 'lib', 'index.js')) } catch { fail('plugins/gaea-desktop/lib/index.js missing (serves the mobile shell files)') }
  if (desktop) {
    if (!/path: '\/gaea-mobile\/harmony\/manifest\.json5',\s*auth: 'anonymous',\s*handler:/.test(desktop)) fail('gaea-desktop must serve the distribution manifest anonymously (the store installer fetches without cookies)')
    const harmonyConst = (desktop.match(/const HARMONY_ROUTE = '([^']+)'\s*\n/) || [])[1]
    if (harmonyConst !== '/gaea-mobile/harmony') fail('gaea-desktop: the distribution package route must be named by const HARMONY_ROUTE = /gaea-mobile/harmony (no trailing slash)')
    if (!/kind: 'prefix',\s*path: HARMONY_ROUTE,\s*auth: 'anonymous',\s*handler:/.test(desktop)) fail('gaea-desktop: the distribution package route must be an anonymous prefix route going straight from path to handler')
    if (!/const HAP_NAME = \/\^entry-\\d\+\\\.hap\$\/\s*\n/.test(desktop) || !/HAP_NAME\.test\(name\)/.test(desktop)) fail('gaea-desktop: the distribution package route must admit only entry-<versionCode>.hap at the top level')
    if (!/headers\['accept-ranges'\] = 'bytes'/.test(desktop) || !/partial \? 206 : 200/.test(desktop)) fail('gaea-desktop: the distribution package route must advertise byte ranges and answer Range with 206')
    if (!/join\(shellDir, 'harmony'\)/.test(desktop)) fail('gaea-desktop: distribution files must be read from home\\mobile\\shell\\harmony')
  }
  let publish = ''
  try { publish = stripFullLineComments(read(join('scripts', 'publish-mobile-shell.ps1'))) } catch { fail('scripts/publish-mobile-shell.ps1 missing (publishes the shell for designated device distribution)') }
  if (publish) {
    if ((publish.match(/Hash = '[0-9a-f]{64}'/g) || []).length !== 7) fail('publish-mobile-shell.ps1 must pin SHA256 for the manifest sign tool and its six dependencies')
    if (!/@\('key\.p12', 'key\.properties', 'cert\.cer', 'profile-device\.p7b'\)/.test(publish)) fail('publish-mobile-shell.ps1 must sign with the release certificate and the designated-device profile from home\\mobile\\signing\\release')
    if (!/tunnelBaseUrl: string = 'https:\/\/\(\[\^'\]\+\)'/.test(publish)) fail('publish-mobile-shell.ps1 must take deployDomain from the shell\'s tunnel base (GaeaNet.ets)')
    if (!/-match ':\\d\+\$'\) \{ throw "the tunnel base carries a port/.test(publish)) fail('publish-mobile-shell.ps1 must refuse a deployDomain that carries a port')
    if (!/"manifest`": `"/.test(publish)) fail('publish-mobile-shell.ps1 must write the manifest url into version.json')
    if (!/entry-\{0\}\.hap/.test(publish)) fail('publish-mobile-shell.ps1 must name the package entry-<versionCode>.hap (each version its own URL)')
    if (!/verify-app -inFile \$hapOut/.test(publish)) fail('publish-mobile-shell.ps1 -Verify must verify the published package signature')
    if (!/-operation verify -inputFile \$manifestOut/.test(publish)) fail('publish-mobile-shell.ps1 -Verify must verify the manifest signature against the release key')
    if (/Write-Host[^\n]*(\$\{?password|\$kv\[['"](storePassword|keyPassword))/.test(publish)) fail('publish-mobile-shell.ps1 must never print a signing password')
  }
  const updater = read(join('tools', 'gaea-mobile-shell', 'entry', 'src', 'main', 'ets', 'common', 'GaeaUpdater.ets'))
  if (!/STORE_LINK_PREFIX: string = 'store:\/\/enterprise\/manifest\?url='/.test(updater)) fail('GaeaUpdater.ets must open the store through store://enterprise/manifest?url=')
  if (!/manifest\.startsWith\('https:\/\/'\)/.test(updater)) fail('GaeaUpdater.ets must only open an https distribution manifest')
  {
    // deployDomain 不许带端口，而发布清单只能挂在隧道域名上（直连入口带 8443）——隧道基底必须是裸域名
    const net = read(join('tools', 'gaea-mobile-shell', 'entry', 'src', 'main', 'ets', 'common', 'GaeaNet.ets'))
    const tunnel = (net.match(/tunnelBaseUrl: string = '([^']+)'/) || [])[1]
    if (tunnel && !/^https:\/\/[A-Za-z0-9.-]+$/.test(tunnel)) fail('GaeaNet.ets tunnelBaseUrl must be a bare https domain: it is the deployDomain of the distribution manifest (no port): ' + tunnel)
  }
  const phone = stripFullLineComments(read(join('scripts', 'mobile-shell-phone.ps1')))
  if (!/Hdc shell 'hilog -b I -T GaeaShell'/.test(phone)) fail('mobile-shell-phone.ps1 must lift the shell tag\'s log level (quiet and coldstart): release builds follow the device\'s global level and drop info lines')
}

// 12) 壳 ↔ 宿主的更新契约（2026-12-26）：切片读源码，断言两侧字符串逐字节一致。
//     GaeaUpdater.ets 的 VERSION_PATH 必须 = gaea-desktop 注册的匿名精确路由（否则更新
//     检查静默 404，check() 返回 null、永不出卡）；publish-mobile-shell.ps1 写进
//     version.json 的字段名必须 = GaeaUpdater.ets 里 ShellVersion 接口读的字段名
//     （否则 JSON.parse 出来全是 undefined，比对永远「不新于」）。两侧独立改名都会
//     无声断链，这里钉住。
{
  const updater = read(join('tools', 'gaea-mobile-shell', 'entry', 'src', 'main', 'ets', 'common', 'GaeaUpdater.ets'))
  const shellPath = (updater.match(/VERSION_PATH: string = '([^']+)'/) || [])[1]
  if (!shellPath) fail('GaeaUpdater.ets: VERSION_PATH not found')
  let desktop = ''
  try { desktop = read(join('plugins', 'gaea-desktop', 'lib', 'index.js')) } catch { fail('plugins/gaea-desktop/lib/index.js missing (serves the mobile shell files)') }
  if (shellPath && desktop) {
    const at = desktop.indexOf("path: '" + shellPath + "'")
    if (at === -1) fail('gaea-desktop: no exact route named ' + shellPath + ' (the path GaeaUpdater.ets probes)')
    else {
      const around = desktop.slice(at, at + 500)
      if (!around.includes("auth: 'anonymous'") || !around.includes("readShellFile('version.json')")) {
        fail('gaea-desktop: the shell version route must stay anonymous and keep serving home\\mobile\\shell\\version.json')
      }
    }
  }
  for (const field of ['versionCode: number', 'versionName?: string', 'manifest?: string']) {
    if (!updater.includes(field)) fail('GaeaUpdater.ets: ShellVersion lost the field ' + field)
  }
  let publish = ''
  try { publish = stripFullLineComments(read(join('scripts', 'publish-mobile-shell.ps1'))) } catch { fail('scripts/publish-mobile-shell.ps1 missing (publishes the shell for designated device distribution)') }
  if (publish) {
    for (const field of ['versionCode', 'versionName', 'manifest']) {
      if (!publish.includes('`"' + field + '`"')) fail('publish-mobile-shell.ps1: version.json must carry the field ' + field + ' (GaeaUpdater.ets reads it by name)')
    }
  }
}

console.log(bad ? `mobile entry check FAILED（${bad} 处）` : 'mobile entry check OK')
process.exit(bad ? 1 : 0)
