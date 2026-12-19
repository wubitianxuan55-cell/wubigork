// 工具箱展示层的技能说明译文：只按技能名本地化卡片 / 弹窗 / 搜索文本。
// 不改 SKILL.md、frontmatter、技能注册或运行树；未收录的新技能原样回退。
export const SKILL_DESCRIPTION_ZH: Readonly<Record<string, string>> = {
  'diagnose-windows-sandbox-acl': 'Windows 上遇到意外的 DSH 沙箱访问拒绝时使用：例如工作区写入或列目录失败，或原本可读的路径无法读取。内置命令会检查目标路径与每一级祖先目录，并在同一次运行中修复已确认的文件权限问题；正常的沙箱隔离拒绝不需要修复权限。',
  'dsh-doc': '需要了解正在运行的 DeepSeek Harness（DSH）本身时使用：功能、设置、插件、Agent 预设、工具或 Cordis API 如何工作；设计、审查、构建、安装、启用或调试 DSH 插件、插件包、MCP 连接、Agent 预设、插件图标或详情页、工具定义与技能；以及把插件或 profile 升级到新版 DSH 时。加载本技能本身不会授予修改文件或 profile 的权限。',
  'dsh-market-install-card': '在回答下方推荐 dsh-market 中的社区插件时，提供一个可点击的社区插件安装卡片。',
  'dsh-upgrade-plugin': '已安装的 DSH 插件在升级后停止加载时使用；也用于查找、修复、重新启用或升级 profile 插件，以及检查它们与当前 DSH 版本是否兼容。',
  genui: '通过 dsh-ui 围栏在对话中渲染界面。可用内置组件展示对比、流程、步骤、状态和数据，也可用自由布局制作自定义界面、预览、绘图与交互工具。',
  office: '创建、读取、编辑和校验 Word、PowerPoint 与 Excel 文件；渲染 Office 文件和 PDF；执行格式转换或公式重算。先加载本技能，以启用 document_render、document_convert 和 document_recalculate。',
  'official-plugins': '当用户询问 DSH 自带插件相关问题——例如输入、思考或标题显示、会话搜索、终端等能力如何使用、是否支持，或某项能力缺失、应当调整时——检查官方插件清单与说明。',
  'personalized-pages': '当用户要求在这个应用中制作页面、标签页、面板、工具或界面（即使只使用一次），或希望保留、以后回访、继续修改时，规划可选页面或小型工具。',
  'reverse-engineer-anything': '使用 REA 逆向原生程序、托管程序、Electron/JavaScript 应用、打包程序、固件和浏览器目标；也可从实时实例或抓取结果构建 Web 应用的 Agent 环境（AgentEnv 包），以及按请求构建带任务的 Linux 桌面应用环境。适合用已交付产物或指定运行时证据解释功能、比较版本、反编译代码或指导重建；普通源码仓库的架构分析不需要 REA。',
}

export function skillDescriptionZh(name: string, original: string) {
  return SKILL_DESCRIPTION_ZH[name] || original
}
