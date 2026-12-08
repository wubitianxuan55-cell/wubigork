import { afterAll, afterEach } from 'vitest'
import { act, cleanup, configure } from '@testing-library/react'
import * as ReactRuntime from 'react'

// 官方 DSH primitives 源码按宿主约定使用 classic JSX。浏览器中由 DSH 壳注入
// React 全局；jsdom 测试没有这一层，补同一个全局即可，不影响生产包。
;(globalThis as typeof globalThis & { React?: typeof ReactRuntime }).React = ReactRuntime
if (typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).React = ReactRuntime
}

// 门禁可信化（2026-09-10）：@testing-library/dom 的等待预算默认 1000ms，
// 满负载下查询会被饿死而假红。放宽到 5s（仍有上界，真回归照样红）；
// 各用例里显式传的 { timeout: 5000 } 语义与此一致，保持不动。
configure({ asyncUtilTimeout: 5000 })

// react-window v2 的 List/Grid 内部用 ResizeObserver 测量容器与动态行高，
// jsdom 未实现 → 空实现 polyfill（不触发回调，组件回落 defaultHeight/
// defaultRowHeight；真实浏览器由原生实现接管）。
if (typeof window !== 'undefined' && typeof (window as unknown as Record<string, unknown>).ResizeObserver !== 'function') {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.defineProperty(window, 'ResizeObserver', {
    writable: true,
    value: ResizeObserverStub,
  })
}

// Node 25 / vitest v4 jsdom：全局 localStorage 是缺 clear 等方法的最小对象，
// 导致测试 beforeEach 中 localStorage.clear() 抛 "localStorage.clear is not a function"
// （2026-08-15 chat 板块测试定位的基线环境问题）。此处补完整存储实现。
// 若宿主环境已有完整实现（正常 Node 版本），保持原生不动。
if (typeof window !== 'undefined') {
  const buildStorage = () => {
    const store = new Map<string, string>()
    return {
      get length() { return store.size },
      clear: () => store.clear(),
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => { store.delete(k) },
      setItem: (k: string, v: string) => { store.set(k, String(v)) },
    }
  }
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    const cur = (window as unknown as Record<string, unknown>)[name]
    const isBroken = !cur || typeof (cur as Storage).clear !== 'function' || typeof (cur as Storage).getItem !== 'function'
    if (isBroken) {
      Object.defineProperty(window, name, { writable: true, value: buildStorage() })
    }
  }
}

// antd Modal/Form 内部依赖 Grid.useBreakpoint → window.matchMedia；
// jsdom 未实现，统一 polyfill（静默返回不匹配，测试无需响应式行为）。
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
}

// 轨迹/transcript 定位滚动（v4.20 消息定位 / v4.24 工具调用定位）依赖
// scrollIntoView；jsdom 未实现 → 空实现（真实浏览器由原生接管）。
if (typeof window !== 'undefined' && typeof Element !== 'undefined' && typeof (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView !== 'function') {
  (Element.prototype as { scrollIntoView: () => void }).scrollIntoView = () => {}
}

afterEach(async () => {
  // node 环境项目（logicEnvFiles 清单）无 DOM 无 React，直接跳过：
  // cleanup/act 在无 document 的环境会炸。setup 内容按 jsdom 专用写，
  // 环境归属由 vite.config.ts 的 projects 决定，这里只做内容级兜底。
  if (typeof document === 'undefined') return
  // 冲刷并发调度器里未落地的 commit：重组件测试的延迟 setState 若在本文件
  // jsdom 环境拆除后才 flush，react-dom 会在无 window 的环境里 commit
  // （unhandled error → 全量 vitest 进程退 1 且报告不落盘）。远端 CI 实锤
  // 轮换族：PromptWorkshopPanel / useImageGenHistory / ModelCenterPage.failover
  // （2026-10-30）——文件级各补不如此处统一冲刷。
  await act(async () => {})
  cleanup()
  // 注意（2026-09-10 实测）：不要在这里 document.body.innerHTML = ''。
  // 用例超时后迟到的 render 确实会残留到下一个用例（表现为
  // Found multiple elements ...），但 antd message/notification 的容器是
  // 模块级单例：清空 body 会让后续所有 toast 落进游离节点，
  // 一次清空实测造成 14 例「找不到提示文案」假红。残留问题改由
  // vite.config.ts 的 maxWorkers/预算收紧从源头消除（超时不再发生）。
})

// 文件级收尾再冲一次：最后一条用例断言之后才排程的 setState（如 Transcript
// 族），afterEach 冲不到——若留到 jsdom 环境拆除后才 flush，react-dom 会在
// 无 window 的环境里 commit（unhandled error → 全量进程退 1，远端实锤）。
afterAll(async () => {
  if (typeof document === 'undefined') return
  await act(async () => {})
})
