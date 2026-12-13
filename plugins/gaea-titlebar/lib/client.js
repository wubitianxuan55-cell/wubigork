window.__ModuleLoader__.load({
  id: 'gaea-titlebar',
  factory: (require) => {
    // gaea-titlebar — 窗口标题后缀替换。
    //
    // 官方前端把「DeepSeek Harness」字面量烘焙进了产物包（AppFrame 的
    // productTitle 无运行时开关），浏览器/桌面窗口标题跟着 document.title 走，
    // 于是永远带着 DeepSeek 字样。本插件把该后缀换成「Gaea」，会话名保留。
    // 纯客户端、零依赖；MutationObserver 主监听 + 定时兜底双保险。
    const BAD = 'DeepSeek Harness'
    const GOOD = 'Gaea'

    function fix() {
      const title = document.title
      if (title.indexOf(BAD) !== -1) document.title = title.split(BAD).join(GOOD)
    }

    function apply() {
      fix()
      try {
        const target = document.querySelector('title') || document.head
        new MutationObserver(fix).observe(target, { childList: true, characterData: true, subtree: true })
      } catch (e) {
        // 观察不到就只靠兜底定时器
      }
      setInterval(fix, 3000)
    }

    return { apply }
  },
})
