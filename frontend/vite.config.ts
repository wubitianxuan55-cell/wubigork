import { defineConfig, defaultExclude } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import os from 'node:os'
import { readFileSync, existsSync, createReadStream, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOGIC_ENV_TEST_FILES } from './src/test/logicEnvFiles'

// worker 上限跟机器走，避免把配置钉死在本机：
// 逻辑核折半 ≈ 物理核（超线程不提供真吞吐），再夹到 [4, 8]。
// 本机 32 逻辑核 → 8；GitHub 4 vCPU runner → 4；8 逻辑核笔记本 → 4。
const logical = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length
const TEST_MAX_WORKERS = Math.max(4, Math.min(8, Math.floor(logical / 2)))

// 上游 vendor 树引用的 DSH 包走 shim（与 tsconfig.contextui.json 同一映射）。
// vitest 4 的 projects 不继承根 resolve，所以做成常量显式注入两个项目。
// DSH 上下文插件版本直接读同步生成的 UPSTREAM.json，避免 vendor 已换版、
// 能力面板仍显示旧版本的两套真源。
const CTX_VENDOR = JSON.parse(readFileSync(
  new URL('./src/gaea/contextui/vendor/UPSTREAM.json', import.meta.url),
  'utf8',
)) as { tag: string; commit: string; syncedAt: string; fileCount: number }
const CTX_DEFINES = {
  __DSH_CTX_VERSION__: JSON.stringify(CTX_VENDOR.tag.replace(/^v/i, '')),
  __DSH_CTX_COMMIT__: JSON.stringify(CTX_VENDOR.commit),
  __DSH_CTX_SYNCED_AT__: JSON.stringify(CTX_VENDOR.syncedAt.slice(0, 10)),
  __DSH_CTX_FILE_COUNT__: JSON.stringify(CTX_VENDOR.fileCount),
  __DSH_CTX_REPO__: JSON.stringify('https://github.com/bowenliang123/dsh-context'),
}

// 轨迹视图使用与 dsh-v0.2.3-alpha.4 同版本的官方 primitives 源码。
// 这些别名只由 trajectoryui/shim/primitives.tsx 消费；contextui / GenUI
// 仍走既有兼容替身，避免扩大改动面。深层模块不经过
// @deepseek-ai/dsh-client-ui-primitives 根别名，保持上游内部相对导入。
const DSH_PRIMITIVES_SRC = './node_modules/@deepseek-ai/dsh-client-ui-primitives/src/client'

const SHIM_ALIAS = {
  '@gaea-trajectory-upstream/tooltip': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/Tooltip.tsx`, import.meta.url)),
  '@gaea-trajectory-upstream/json-tree': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/JsonTree.tsx`, import.meta.url)),
  '@gaea-trajectory-upstream/file-type-icon': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/FileTypeIcon.tsx`, import.meta.url)),
  '@gaea-trajectory-upstream/file-size': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/file-size.ts`, import.meta.url)),
  '@gaea-trajectory-upstream/icons': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/icons/index.tsx`, import.meta.url)),
  '@gaea-trajectory-upstream/icon-artwork': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/icons/artwork.ts`, import.meta.url)),
  '@gaea-trajectory-upstream/state-dot': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/StateDot.tsx`, import.meta.url)),
  '@gaea-trajectory-upstream/clipboard': fileURLToPath(new URL(`${DSH_PRIMITIVES_SRC}/clipboard.ts`, import.meta.url)),
  // ── trajectoryui（dsh-client-ui-trajectory + 引擎，2026-12-07）──
  // vite 对象 alias 是「前缀匹配 + 按插入序」，长键必须排在 root 键之前。
  '@deepseek-ai/dsh-client-ui-primitives/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/primitives.tsx', import.meta.url)),
  '@deepseek-ai/dsh-client-ui-conversation/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/conversationClient.ts', import.meta.url)),
  '@deepseek-ai/dsh-api-session-controller/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/apiSessionController.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-ui-slots/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/uiSlots.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-locale/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/localeModule.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-ui-session/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/uiSessionModule.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-ui-renderer/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/uiRendererModule.ts', import.meta.url)),
  '@deepseek-ai/dsh-session/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/sessionTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-session': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/sessionTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-attachment': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/attachment.ts', import.meta.url)),
  '@deepseek-ai/dsh-llm/assistant-stream': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/llmAssistantStream.ts', import.meta.url)),
  '@deepseek-ai/dsh-llm/message': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/llmMessage.ts', import.meta.url)),
  '@deepseek-ai/dsh-llm/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/llmTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-llm': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/llmTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-util-crypto': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/utilCrypto.ts', import.meta.url)),
  '@deepseek-ai/dsh-agent/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-api-gateway/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-api-workspace-controller/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-brand': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-file-upload/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-client-ui-layout/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-commands/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-compaction/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-llm-retry/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-tool-registry-ptc/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-tool-registry-ptc': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-tool-todo/client': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-tools': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  '@deepseek-ai/dsh-workspace/types': fileURLToPath(new URL('./src/gaea/trajectoryui/shim/miscTypes.ts', import.meta.url)),
  // 运行时真身（vendored 上游包，非桩）。
  '@deepseek-ai/dsh-client-store': fileURLToPath(new URL('./src/gaea/trajectoryui/vendor/store/src/index.ts', import.meta.url)),
  '@deepseek-ai/dsh-util-values': fileURLToPath(new URL('./src/gaea/trajectoryui/vendor/util-values/src/index.ts', import.meta.url)),
  // ── contextui（dsh-context）既有面（root 键在其 /sub 键之后）──
  '@deepseek-ai/dsh-client-ui-primitives': fileURLToPath(new URL('./src/gaea/contextui/shim/primitives.tsx', import.meta.url)),
  '@deepseek-ai/dsh-util-workspace-path': fileURLToPath(new URL('./src/gaea/contextui/shim/workspacePath.ts', import.meta.url)),
  '@deepseek-ai/dsh-session-projection/types': fileURLToPath(new URL('./src/gaea/contextui/shim/sessionProjection.ts', import.meta.url)),
  '@deepseek-ai/dsh-session-projection': fileURLToPath(new URL('./src/gaea/contextui/shim/sessionProjection.ts', import.meta.url)),
  '@deepseek-ai/cordis': fileURLToPath(new URL('./src/gaea/contextui/shim/cordis.ts', import.meta.url)),
  'simple-icons': fileURLToPath(new URL('./src/gaea/contextui/shim/simpleIcons.ts', import.meta.url)),
}

// 双项目共享的预算（显式写进每个项目，vitest 4 的 projects 对根配置的继承
// 语义存在版本差异，不依赖继承）。
const TEST_COMMON = {
  css: true,
  maxWorkers: TEST_MAX_WORKERS,
  testTimeout: 30000,
  hookTimeout: 20000,
  // primitives 以官方 TSX 源码参与渲染；测试默认会把 node_modules 外部化给
  // Node，必须 inlined 后才能走 Vite 的 TSX transform。
  server: { deps: { inline: [/@deepseek-ai\/dsh-client-ui-primitives/] } },
}

// 开机动画插件的 dev 链路（仅 vite serve 生效，永不进构建产物）：资产已随插件化
// 迁入 go:embed（internal/gaea/bootpack/assets），真机走 /boot/* 动态路由，而
// dev 服务器没有 Go 路由——不补这个中间件，mock 走查里成片 404 → BootSplash
// 直接跳过。槽位/扩展名映射与 internal/gaea/bootpack/store.go 的 slotSpecs 同口径。
function bootPackDevPlugin() {
  const ASSETS = fileURLToPath(new URL('../internal/gaea/bootpack/assets', import.meta.url))
  const SLOT_EXTS: Record<string, string[]> = {
    video: ['.mp4', '.webm'],
    score: ['.wav', '.mp3'],
    poster: ['.jpg', '.jpeg', '.png', '.webp'],
    mark: ['.png'],
  }
  const MIME: Record<string, string> = {
    '.mp4': 'video/mp4', '.webm': 'video/webm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  }
  const resolveSlot = (name: string): string | undefined => {
    const slot = Object.keys(SLOT_EXTS).find((s) => name === s || name.startsWith(`${s}.`))
    if (!slot) return undefined
    return SLOT_EXTS[slot].map((ext) => slot + ext).find((f) => existsSync(path.join(ASSETS, f)))
  }
  const sendFile = (res: import('node:http').ServerResponse, file: string): void => {
    const full = path.join(ASSETS, file)
    res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Content-Length', statSync(full).size)
    createReadStream(full).pipe(res)
  }
  return {
    name: 'boot-pack-dev-assets',
    apply: 'serve' as const,
    configureServer(server: import('vite').ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        if (!url.startsWith('/boot/')) return next()
        const rest = url.slice('/boot/'.length)
        if (rest === 'manifest.json') {
          const pick = (slot: string): string => resolveSlot(slot) ?? `${slot}${SLOT_EXTS[slot][0]}`
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({
            video: `/boot/${pick('video')}`,
            poster: `/boot/${pick('poster')}`,
            mark: `/boot/${pick('mark')}`,
            score: `/boot/${pick('score')}`,
            voiceAt: 2.0,
          }))
          return
        }
        const slot = resolveSlot(rest)
        if (!slot) {
          res.statusCode = 404
          res.end('boot asset not found')
          return
        }
        sendFile(res, slot)
      })
    },
  }
}

// Wails 内嵌资产服务器不支持 CORS 头，浏览器会拒绝加载带 crossorigin 的 module script。
// 同源的 ESM 脚本无需 CORS，去掉 crossorigin 即可正常加载。
// 同时注入错误捕获脚本（延迟到 DOMContentLoaded 再渲染错误 UI）。
function wailsCompatPlugin() {
  return {
    name: 'wails-compat',
    transformIndexHtml(html: string) {
      return html
        .replace(/\s*crossorigin\b/gi, '')
        // 注入 JS 错误捕获脚本（生产环境诊断用）
        .replace(
          '<head>',
          `<head>
<script>
(function(){
  var errors=[];
  window.onerror=function(m,u,l,c,e){errors.push({msg:m,line:l,col:c,stack:e&&e.stack||''});};
  window.addEventListener('unhandledrejection',function(ev){errors.push({msg:'[Promise] '+(ev.reason&&ev.reason.message||ev.reason),stack:ev.reason&&ev.reason.stack||''});});
  document.addEventListener('DOMContentLoaded',function(){
    if(!errors.length)return;
    var d=document.createElement('div');
    d.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#1a0000;color:#ff4444;font:12px monospace;padding:12px;white-space:pre-wrap;max-height:50vh;overflow:auto;border-bottom:2px solid red';
    d.textContent=errors.map(function(e){return e.msg+(e.line?' (line '+e.line+':'+e.col+')':'')+'\\n'+e.stack;}).join('\\n\\n');
    document.body.insertBefore(d,document.body.firstChild);
  });
})();
</script>`)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), wailsCompatPlugin(), bootPackDevPlugin()],
  resolve: { alias: SHIM_ALIAS },
  // node_modules 里的官方 primitives 源码是 TSX，统一走 automatic runtime。
  // Vitest 的少数 externalized 路径仍由 test/setup.ts 补 React 全局兜底。
  esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
  define: { ...CTX_DEFINES },
  test: {
    // 双项目拆环境（2026-11-12 成本刀）：全量 4301 用例的实际执行只占 CPU
    // 总账 ~12.5%（544s），其余 ~87.5% 是每文件固定开销——模块 import
    // 2478s（57%）+ jsdom 环境 1098s（25%）+ setup 212s。纯逻辑测试文件
    // （无 React / 无 DOM 直接引用，清单见 src/test/logicEnvFiles.ts）走
    // node 环境免掉 jsdom 环境成本；组件测试仍走 jsdom。
    // 两项目 include/exclude 由同一份清单构造上互斥：vitest 4 对同时命中
    // 多个项目的文件会各跑一遍（globTestSpecifications 无跨项目去重），
    // 不能依赖匹配顺序。
    // 门禁可信化（2026-09-10 实测收口，取代「假红就复跑」）：
    // 每个测试文件都要付一遍固定成本——jsdom 环境 ~0.65s + 重模块图导入
    // ~2.1s（FilePreviewModal 单文件实测 5.4s；324 文件累计 import 1940s /
    // environment 1300s）。本机 16 物理核 / 32 逻辑核，vitest 默认按逻辑核
    // 开 ~31 个 worker：超配后单 worker 墙钟可达 CPU 时间的数倍，重组件
    // （ContextView / TrajectoryView / MemoryPanel / FilePreviewModal）首个
    // await import 被计入 testTimeout → 15~20s 超时假红；超时用例迟到的
    // render 还会污染下一个用例（Found multiple elements ...）。
    // 上限压到物理核的一半：墙钟 ≈ CPU 时间，单用例延迟有余量。
    // 预算是给「worker 短暂抢不到物理核」留的余量，不是用来兜住真死锁：
    // 真回归是断言失败（立即出现），不受此影响；超时若在隔离复跑下仍复现，
    // 那就是真缺陷。
    // 公共预算在两项目各自显式声明（TEST_COMMON），不依赖根配置继承语义。
    projects: [
      {
        resolve: { alias: SHIM_ALIAS },
        define: { ...CTX_DEFINES },
        test: {
          name: 'logic',
          environment: 'node',
          setupFiles: [],
          include: LOGIC_ENV_TEST_FILES,
          ...TEST_COMMON,
        },
      },
      {
        resolve: { alias: SHIM_ALIAS },
        define: { ...CTX_DEFINES },
        test: {
          name: 'ui',
          environment: 'jsdom',
          // isolate:false 已两轮证伪（2026-11-12）：①一刀全开=126s 但 51 文件/156
          // 用例跨文件泄漏假红；②渐进迁移（快考场+实证清单分批搬）三轮流产后仍
          // 每轮爆 10~18 个新红——非隔离下「跑绿名单」不可信，换邻居/换顺序就翻脸，
          // 本机 ceiling 实测 ~170s（非 126s）。要吃这 ~2.5x 须先做全仓测试卫生
          // 审计（每文件自带清理/mock 还原，按 worker 复用模块态设计），不是配置刀。
          // 三考场统一池的原因：vitest 4 对 maxWorkers/pool 不同的项目强制拆
          // sequence 组、组间串行。
          setupFiles: './src/test/setup.ts',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: [...defaultExclude, ...LOGIC_ENV_TEST_FILES],
          ...TEST_COMMON,
        },
      },
    ],
  },
  server: {
    port: 5173,
    strictPort: true,
    host: '0.0.0.0', // 允许手机访问 Vite dev server
    // 网页版对齐桌面端：/api 转发到 Go 内核的 HTTP 调试桥接
    // （由 GAEA_HTTP_PORT 启动，默认 8080；本地端口被占用时可用
    //   GAEA_PROXY_PORT 指向实际桥接端口）。桥接未启动时这些请求会失败，
    // 前端页面会退化为空数据而不是渲染崩溃。
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.GAEA_PROXY_PORT || '8080'}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
})
