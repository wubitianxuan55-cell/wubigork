// shim for @deepseek-ai/dsh-client-ui-renderer/client。
// 两个面：
//  ① 类型锚：vendored trajectory 仅 type-only 导入（index.ts:15 的 Context
//     合并锚）；
//  ② uSES 选择器桥 bindSnapshotSelector——上游 bind.ts 的忠实移植（"the ONE
//     hook constructor in the client stack"）：把裸快照源变成带选择器的 hook。
//     上游用 use-sync-external-store/shim/with-selector（gaea 未装该包），这里
//     同文件移植其 with-selector 逻辑，行为一致。
// 上游 dsh-v0.2.3-alpha.4：packages/client/ui-renderer/src/client/{bind.ts}。

import { useMemo, useRef, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SnapshotSelectorHook } from './uiSlots.ts'

/** 渲染器服务的空面（gaea 无聊天壳，占位即可）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UiRendererService = Record<string, any>

declare module '@deepseek-ai/cordis' {
  interface Context {
    uiRenderer: UiRendererService
  }
}

export type { Context }

type Subscribe = (onStoreChange: () => void) => () => void

interface SelectionBox<Selection> {
  value: Selection
}

/**
 * useSyncExternalStore 的带选择器形态（use-sync-external-store 的
 * shim/with-selector 逻辑移植，MIT，daishi/rpc-hooks）。选择结果按源快照
 * 身份缓存：同一快照重复求值返回同一引用，eq（缺省 Object.is）相等时沿用
 * 旧选择——组件只在选中的切片变化时重渲染。
 *
 * getSelection 每次调用都现读源快照（不能闭包渲染期那次读数）：React 在
 * 源变化时先调它比对，读到陈旧值就会判定「没变」而放弃重渲染——视图停在
 * 激活瞬间的空快照上，之后数据到达也不出账本（2026-12-07 实证）。
 */
export function useSyncExternalStoreWithSelector<Snapshot, Selection>(
  subscribe: Subscribe,
  getSnapshot: () => Snapshot,
  getServerSnapshot: (() => Selection) | undefined,
  selector: (snapshot: Snapshot) => Selection,
  isEqual?: (a: Selection, b: Selection) => boolean,
): Selection {
  // 实际渲染过的值（uSES 的快照比较用）。
  const renderedValue = useRef<SelectionBox<Selection> | undefined>(undefined)
  const cachedSelector = useMemo(() => {
    let hasMemo = false
    let memoizedSnapshot: Snapshot | undefined
    let memoizedSelection: Selection | undefined
    return (nextSnapshot: Snapshot): Selection => {
      if (!hasMemo) {
        hasMemo = true
        memoizedSnapshot = nextSnapshot
        memoizedSelection = selector(nextSnapshot)
        return memoizedSelection
      }
      const prevSnapshot = memoizedSnapshot
      const prevSelection = memoizedSelection
      if (Object.is(prevSnapshot, nextSnapshot)) return prevSelection as Selection
      const nextSelection = selector(nextSnapshot)
      if (isEqual !== undefined && isEqual(prevSelection as Selection, nextSelection)) {
        memoizedSnapshot = nextSnapshot
        return prevSelection as Selection
      }
      memoizedSnapshot = nextSnapshot
      memoizedSelection = nextSelection
      return nextSelection
    }
    // selector 身份参与缓存键：与上游 shim 一致（内联箭头每渲染一轮换）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getSnapshot, isEqual, selector])
  const getSelection = useMemo((): (() => Selection) => (): Selection => {
    const nextRendered = cachedSelector(getSnapshot())
    if (renderedValue.current === undefined || !Object.is(nextRendered, renderedValue.current.value)) {
      renderedValue.current = { value: nextRendered }
    }
    return renderedValue.current.value
  }, [cachedSelector, getSnapshot])
  return useSyncExternalStore(subscribe, getSelection, getServerSnapshot)
}

/**
 * 把裸快照源绑成带选择器的 hook。subscribe/getSnapshot 按源各捕获一次成
 * 稳定闭包，组件跨渲染不重订阅；相等判定缺省 Object.is。
 */
export function bindSnapshotSelector<T>(source: ObservableSnapshot<T>): SnapshotSelectorHook<T> {
  const subscribe = (fn: () => void) => source.subscribe(fn)
  const getSnapshot = () => source.getSnapshot()
  return function useSelector<S>(sel: (s: T) => S, eq?: (a: S, b: S) => boolean): S {
    return useSyncExternalStoreWithSelector(subscribe, getSnapshot, undefined, sel, eq)
  }
}
