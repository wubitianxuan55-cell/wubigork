window.__ModuleLoader__.load({
  id: 'gaea-titlebar',
  factory: (require) => {
    // gaea-titlebar — 浏览器观感微调（纯客户端）。
    //
    // 1) 窗口标题后缀：官方前端把「DeepSeek Harness」字面量烘焙进了产物包
    //    （AppFrame 的 productTitle 无运行时开关），浏览器/桌面窗口标题跟着
    //    document.title 走。本插件把该后缀换成「Gaea」，会话名保留。
    //    MutationObserver 主监听 + 定时兜底双保险。
    // 2) 主输入框初始高度：官方默认单行 36px（contenteditable，min-height 36），
    //    用户拍板加高到 120px（约 4 行起步，输入多时仍按原 336px 上限滚动）。
    //    选择器用 [class$="_input"] + :has 锚定 contenteditable——不依赖
    //    CSS-module 的构建哈希前缀（uV2eYG_ 这类，换构建就变）；侧边对话的
    //    输入器同形态，一并受益。
    const BAD = 'DeepSeek Harness'
    const GOOD = 'Gaea'

    const STYLE = [
      '[class$="_input"][contenteditable="true"] { min-height: 120px !important; }',
    ].join('\n')

    function fix() {
      const title = document.title
      if (title.indexOf(BAD) !== -1) document.title = title.split(BAD).join(GOOD)
    }

    function apply() {
      fix()
      try {
        const style = document.createElement('style')
        style.id = 'gaea-titlebar-style'
        style.textContent = STYLE
        document.head.appendChild(style)
      } catch (e) {
        // 样式注入失败不拖累标题修复
      }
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
