import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import localRules from './eslint-rules/index.js'

// 前端 CI 门禁约定（2026-08-14 长期规划 E1-1）：
// - 硬错误（rules-of-hooks 等会掩盖真实缺陷的规则）必须清零；
// - 风格类规则（no-empty / no-unused-vars / ban-ts-comment / react-refresh / no-namespace）
//   档位仍是 warn，但 lint 脚本带 --max-warnings 0（2026-12-06 审计：存量清零后上锁）：
//   新增一条警告即拦门禁。确属有意的写法用行内或文件级 disable，并写明理由。
export default defineConfig([
  globalIgnores([
    'dist',
    'node_modules',
    'wailsjs', // Wails 生成代码，不进 lint
    '.eslint-out.json',
    '.tmp', // 瞬态产物（esbuild 目检挂具等，gitignored）：bundle 内 legal comments 会触发 eslint 指令错
    // 上游 dsh-context 的原样副本（contextui/vendor）：只读、随上游版本整体替换，不进 gaea 的 lint
    'src/gaea/contextui/vendor',
    // 上游 dsh-genui 的原样副本（genui/vendor，sync-dsh-genui.mjs 管理）：同上
    'src/genui/vendor',
    // 上游轨迹栈原样副本（trajectoryui/vendor，sync-dsh-trajectory.mjs 按 tag 抽取）：同上
    'src/gaea/trajectoryui/vendor',
    // 上游 dsh-bloom-theme 的生成件（bloomTheme/vendor，sync-dsh-bloom-theme.mjs 转录）：同上
    'src/gaea/bloomTheme/vendor',
    // 上游预览插件与 drawio 的整包产物（官方 npm 包原样入库，随 sync-dsh-preview-plugins.mjs 替换）：
    // 第三方压缩产物不进 gaea 的 lint——office.js 40 万行，解析一次只为报 4 条它自己的指令冗余。
    'public/vendor',
  ]),
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      local: localRules,
    },
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // S2.2 151 hex token 化（审计）：组件内 raw hex 报错；图表/数据文件
      // 整文件豁免（basename 名单），品牌识别色/图表调色板行内 // hex-exempt。
      'local/no-raw-hex': ['error', {
        exemptFiles: [
          // 图表/图谱（审计「图表豁免」）：调色板是数据不是 UI chrome
          'EmotionStarMap.tsx',
          'TisorRadar.tsx',
          'WhisperTracePanel.tsx',
          'WhisperEmotionPanel.tsx',
          'AgentNetworkCard.tsx',
          'domainColors.ts',
          // 主题令牌源（12 套主题色板即 token 定义本身）+ 其测试夹具
          'appStore.ts',
          'appStore.test.ts',
          'domainColors.test.ts',
          // 守卫测试：断言「这些硬编码 hex 已从源码消失」，hex 字面量就是判据
          'contrast-hex.test.ts',
          // 亮度调和的测试夹具：断言文件自带色→中性对比色的映射，hex 是判据
          'readablePair.test.ts',
          // 模板/常量数据（herdsman 提示词模板、绘梦模板、聊天人格色）
          'herdsmanTemplates.ts',
          'imageTemplates.ts',
          'constants.ts',
          // 情绪识别色板（情绪星图/情绪面板共用，跨主题恒定语义色）
          'emotionColors.ts',
          // 图表工具：mermaid 渲染配色
          'mermaidPng.ts',
          // 图面导出（进度计划上报件）：独立打印调色板，不随主题
          'ganttExport.ts',
        ],
      }],
      // T6-10.2（v2.33.0）：any 已全仓清零，升为硬错误进 CI 门禁——
      // 新增任何显式 any 都会让 lint 失败。
      '@typescript-eslint/no-explicit-any': 'error',
      // 质量收敛（v3.3.0）：`^_` 前缀参数/变量/catch 参数 = 显式声明「故意不用」，
      // 属社区标准约定，配置放行；真正的死代码（无 `_` 前缀）仍报警告待清理。
      '@typescript-eslint/no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
      // 空 catch 块（localStorage/绑定降级吞错）为有意为之，放行；空 if/for/函数体仍报警告。
      'no-empty': ['warn', { allowEmptyCatch: true }],
      '@typescript-eslint/ban-ts-comment': 'warn',
      // react-refresh：放行纯常量导出（Vite 官方模板默认项）——组件文件内
      // const 常量（如 QUICK_REPLIES / FALLBACK_TEMPLATES）不影响 Fast Refresh。
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-namespace': 'warn',
    },
  },
])
