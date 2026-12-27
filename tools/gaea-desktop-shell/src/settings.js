// 壳自己的设置（userData\shell-settings.json）：只放壳的偏好，与宿主设置、DSH_HOME 分离。
// closeAction：'ask' = 每次关窗都问；'hide' = 关窗进托盘；'quit' = 关窗即退出。

export const CLOSE_ASK = 'ask'
export const CLOSE_HIDE = 'hide'
export const CLOSE_QUIT = 'quit'
const ACTIONS = new Set([CLOSE_ASK, CLOSE_HIDE, CLOSE_QUIT])

export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    closeAction: ACTIONS.has(source.closeAction) ? source.closeAction : CLOSE_ASK,
  }
}

export function createSettingsStore({ file, readFile, writeFile }) {
  let current = null
  return {
    get() {
      if (current) return current
      try {
        current = normalizeSettings(JSON.parse(readFile(file)))
      } catch {
        current = normalizeSettings(null)
      }
      return current
    },
    set(patch) {
      current = normalizeSettings({ ...this.get(), ...patch })
      try {
        writeFile(file, JSON.stringify(current, null, 2))
      } catch {
        // 存不下只影响下次的记忆
      }
      return current
    },
  }
}
