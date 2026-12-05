// 官方产物从 primitives 读的 hook（不是组件，单独成件以保持组件文件的快速刷新边界）。
import { useEffect, type RefObject } from 'react'

/** open 时在挂载点外按下指针即收起。 */
export function useDismissOnOutsidePointer(
  rootRef: RefObject<HTMLElement | null>,
  open: boolean,
  setOpen: (open: boolean) => void,
): void {
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const root = rootRef.current
      if (root !== null && root.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [rootRef, open, setOpen])
}
