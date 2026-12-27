// shell-bridge-none.mjs — 负向对照：UA 里没有壳标记（普通桌面浏览器）时桥不装——
// 不往 console 报消息、window 上没有接收端。services 照给，证明「没装」是 UA 判定而不是服务缺席。
export default {
  id: 'gaea-desktop',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36',
  services: {
    sessions: {
      list: {
        getSnapshot: () => ({ ids: ['s1'], byId: { s1: { running: true, displayTitle: '甲会话' } } }),
        subscribe: () => () => {},
      },
    },
    uiSession: { pendingInteractions: { getSnapshot: () => new Map(), subscribe: () => () => {} } },
  },
  async steps({ t, sleep, state, window }) {
    await sleep(400)
    t('没有壳标记就不装接收端', window.__gaeaShell === undefined)
    t('没有壳标记就不报在跑数', state.shellNotes.filter((line) => line.indexOf('GaeaShell:b:') === 0).length === 0)
  },
}
