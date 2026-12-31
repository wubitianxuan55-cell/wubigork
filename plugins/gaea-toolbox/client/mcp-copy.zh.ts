// 工具箱展示层的 MCP 工具说明译文：只覆盖我们自己的旁车（gaea-cost / gaea-proposal / wenxue）。
// 后端（旁车 Go 源码、MCP manifest）一律不动，模型看到的仍是英文原文；未收录的旁车或工具原样回退。
// 三个旁车共享同一份 Go 源（sidecar/internal/filetools），同名工具语义一致，故按工具名一张表。
const GAEA_SIDECAR_SERVERS: ReadonlySet<string> = new Set(['gaea-cost', 'gaea-proposal', 'wenxue'])

export const MCP_TOOL_DESCRIPTION_ZH: Readonly<Record<string, string>> = {
  bash: '在 Windows 的 Git Bash 里执行命令（本工作区的 shell；bash 语法，非 PowerShell）。整条命令作一个 `cmd` 字符串传入、建议绝对路径；`cwd` 传会话工作目录的盘符绝对路径——不给时在旁车启动根（宿主仓库根，不是会话工作区）执行。长命令（超 6000 字符）自动落临时 .sh 脚本；合并输出上限 128KB（留头 16KB＋尾 112KB，中间省略标记）；非 UTF-8 输出按 GB18030 解码；超时默认 300 秒（上限 600 秒），返回或超时整棵进程树收尾。无沙箱、无写域围栏（本进程完整权限）：递归删除（rm -rf / rm -r / find -delete 类）被静态分类器硬拦——盘/卷根、用户主目录本身、cwd 及其祖先、cwd 内任何路径一律拒绝执行；cwd 外的临时目录自行清理，字面文件可逐个删；带变量或通配的目标按失败关闭拒绝。heredoc 未闭合升级为硬失败，绝不按成功上报。',
  edit_file: '用 JSON 参数在文件里做精确原文替换（不经 shell，嵌套引号、反斜杠、字面 \\n/\\t 原样到达）。替换文本可为空即删除；old_string 缺失或多处命中即失败（全量替换传 replace_all:true），找不到原文时错误列出最接近的候选行。insert_before/insert_after 在唯一锚点前后插入（锚点保留），append_end 追加到文件尾。保留原编码（GB18030/UTF-16）与文件权限，插入文本按文件原有换行风格；二进制文件拒绝。多写者并发（并行子代理、工作流）改同一文件必须传 expected_revision（read_file 回执 trailer 里的 sha256）——不传时别人在读取后的改动会被静默叠加或覆盖，双方都无感知。',
  file_search: '在给定文件与目录里做全文检索（大小写不敏感的字面匹配，只读）。文本文件（.md/.txt/.json/.csv/代码等；UTF-8/GB18030/UTF-16）直接搜，.docx 转文本后搜，.pdf 走文字层（扫描件如实报未搜）；表格/PPT/二进制/超大文件跳过并在回执点名。跨模式工作空间里检索造价清单整理表、方案章节就用它——比 bash grep 多结构化行号与多文件汇总；要正则用 bash grep。命中默认截断 50 条，更多时回执注明；不存在的路径会列出，绝不静默丢弃。',
  list_files: '列出路径下的文件与目录（确定性、只读、递归子目录）。目录也列出（带 / 标记）——素材文件夹的存在性检查用它而不是 glob。pattern 是相对 path 的 glob（/ 分隔）：`图件/*.png` 匹配一层、`图纸/明细/*.md` 匹配多级路径、`**/*.png` 任意深度、`方案/**` 整棵子树、`*assets*`（无斜杠）匹配任意深度的条目名；匹配忽略大小写。include_dirs 只控制目录列不列（默认列），文件恒列。输出上限 500 条（缩小 pattern 或路径）。建议绝对路径。',
  move_file: '移动或重命名文件；目标父目录按需创建。目标已存在即失败，除非传 overwrite:true。可跨卷（改名不可时回退复制＋删除）。源在工作空间内（带 .gaea/ 标记的目录）时目标必须留在同一工作空间——往外搬（桌面、下载、别的项目）被拒，除非 confirm:true；系统临时目录的源搬进工作空间不受限。覆盖正式交付面的 Office 件（docx/xlsx/pptx）时旧文件自动留快照到 .gaea/versions/（按原相对路径分目录、文件名取旧文件修改时间），回执给快照路径——同名文件反复交付也有版本可回退。',
  read_file: '读文本文件，可选行偏移与行数上限。默认每行带绝对 1 起行号前缀（如 `   42→…`）；非负 offset 向后翻页，负 offset 从文件尾起（offset=-30 返回倒数 30 行起的内容），limit 仍封顶返回行数；line_numbers=false 出原文。Markdown 传 `section`（标题号或标题文字，如 "3.2" 或 "风险评估"）按结构整节返回——不采样、数字精确；offset（非负）随后在节内翻页。无命中标题时报错并列出全部标题与行号，一次调用看清全文档大纲。',
  write_file: '把内容写到指定路径（覆盖已有内容），父目录按需创建。传 expected_revision（read_file 回执 trailer 里的 sha256；新建传 "absent"）在文件自读取后被改动时拒绝写入；覆盖已存在文件时保留原编码（GB18030/UTF-16）。重复行退化输出默认拒绝，歌词/叠句类传 allow_repeats:true。',
}

export function mcpToolDescriptionZh(server: string, name: string, original: string) {
  if (!GAEA_SIDECAR_SERVERS.has(server.toLowerCase())) return original
  return MCP_TOOL_DESCRIPTION_ZH[name] || original
}
