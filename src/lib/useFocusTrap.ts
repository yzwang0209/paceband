/**
 * 对话框焦点管理：打开时把焦点移入，Tab 在内部循环，关闭后还给触发元素。
 * 只负责键盘可达性；Escape 由 App 的全局快捷键统一关闭，避免重复处理。
 */
import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  )
}

export function useFocusTrap<T extends HTMLElement>(open: boolean): RefObject<T | null> {
  const ref = useRef<T>(null)

  useEffect(() => {
    if (!open) return
    const root = ref.current
    if (!root) return

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const main = document.getElementById('main')
    const header = document.querySelector<HTMLElement>('header.topbar')
    main?.setAttribute('inert', '')
    header?.setAttribute('inert', '')

    const first = focusable(root)[0]
    if (first) first.focus()
    else {
      root.setAttribute('tabindex', '-1')
      root.focus()
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const items = focusable(root)
      if (items.length === 0) {
        e.preventDefault()
        root.focus()
        return
      }
      const firstEl = items[0]!
      const lastEl = items[items.length - 1]!
      if (e.shiftKey && (document.activeElement === firstEl || document.activeElement === root)) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }

    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      main?.removeAttribute('inert')
      header?.removeAttribute('inert')
      previous?.focus?.()
    }
  }, [open])

  return ref
}
