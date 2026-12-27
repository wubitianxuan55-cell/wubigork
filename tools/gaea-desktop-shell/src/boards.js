// 首页板块目录里「能一键进入」的那几项——给壳的任务栏跳转列表、托盘「进入板块」和 gaea:// 链接用。
//
// id 必须与网页侧的 LAUNCHER_BOARDS（plugins\gaea-desktop\client\boardHomes.tsx）一致：网页收到
// 壳的 { t: 'board', id } 后按 id 找到板块名，再走首页那条 gaea-open-board 事件（与点首页卡片同一条路）。
// 守门 scripts\check-desktop-shell.mjs 对账两边的 id 与名称。
export const BOARDS = [
  { id: 'chat', label: '聊天', group: 'core' },
  { id: 'code', label: '编程', group: 'core' },
  { id: 'cost', label: '造价', group: 'core' },
  { id: 'proposal', label: '方案', group: 'core' },
  { id: 'write', label: '文学', group: 'core' },
  { id: 'dream', label: '绘梦', group: 'core' },
  { id: 'pantheon', label: '众神殿', group: 'core' },
  { id: 'modelcenter', label: '模型中心', group: 'studio' },
  { id: 'toolbox', label: '工具箱', group: 'studio' },
  { id: 'assign', label: '工作区归属', group: 'studio' },
  { id: 'memory', label: '记忆库', group: 'system' },
  { id: 'plugins', label: '插件', group: 'system' },
  { id: 'market', label: '插件市场', group: 'system' },
  { id: 'schedules', label: '自动化任务', group: 'system' },
  { id: 'context', label: '上下文洞察', group: 'system' },
]

export const DEEP_LINK_SCHEME = 'gaea'

export function boardById(id) {
  return BOARDS.find((board) => board.id === id) ?? null
}

export function deepLinkOf(id) {
  return `${DEEP_LINK_SCHEME}://board/${id}`
}

// 解析 gaea:// 链接。Windows 经协议唤起时会在命令行末尾多带一个分隔符（gaea://open/ 之类），所以尾部的 / 与 : 都认。
// 只认这里写死的两种形态，其余一律 null（不拿链接里的东西去拼任何地址）。
export function parseDeepLink(url) {
  if (typeof url !== 'string') return null
  const text = url.trim()
  const board = /^gaea:\/\/board\/([a-z]+)\/?:?$/i.exec(text)
  if (board) {
    const found = boardById(board[1].toLowerCase())
    return found ? { kind: 'board', id: found.id } : null
  }
  return /^gaea:\/\/open\/?:?$/i.test(text) ? { kind: 'open' } : null
}

// 任务栏跳转列表：core 组一行「板块」，studio 组一行「工具」，system 组一行「系统」；
// 每项 = 用本壳的可执行文件带一条 gaea:// 链接再启动一次
const GROUP_ROWS = [['core', '板块'], ['studio', '工具'], ['system', '系统']]
export function jumpListGroups({ program, iconPath }) {
  const tasks = (group) => BOARDS
    .filter((board) => board.group === group)
    .map((board) => ({
      type: 'task',
      title: board.label,
      description: `进入${board.label}`,
      program,
      args: [deepLinkOf(board.id)],
      iconPath,
      iconIndex: 0,
    }))
  return GROUP_ROWS.map(([group, name]) => ({ type: 'custom', name, items: tasks(group) }))
}
