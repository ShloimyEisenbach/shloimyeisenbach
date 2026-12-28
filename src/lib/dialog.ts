import { useEffect, useRef } from 'react'

/**
 * Pop-up window behaviour: Escape closes it, focus moves into it when it opens and goes back to
 * whatever opened it when it closes, and Tab stays inside while it's open.
 */
export function useDialog<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const focusables = () => [...(ref.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])]
    const t = requestAnimationFrame(() => {
      const el = ref.current
      if (el && !el.contains(document.activeElement)) (focusables()[0] ?? el).focus({ preventScroll: true })
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close.current() }
      else if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { cancelAnimationFrame(t); document.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }) }
  }, [open])
  return ref
}
