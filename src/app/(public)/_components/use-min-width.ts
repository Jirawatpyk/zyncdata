import { useSyncExternalStore } from 'react'

const mql = (px: number) =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(`(min-width: ${px}px)`)
    : null

/**
 * True while the window is at least `px` wide (the landing's CSS bands). False on the server and
 * during hydration, then the live value. Client components only.
 */
export function useMinWidth(px: number): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const q = mql(px)
      q?.addEventListener?.('change', onChange)
      return () => q?.removeEventListener?.('change', onChange)
    },
    () => !!mql(px)?.matches,
    () => false,
  )
}
