'use client'

import { useEffect } from 'react'

export interface LogoFallbackProps {
  /** The element (id) whose system logos fall back to their initial tiles */
  scopeId: string
}

/**
 * A system logo that fails to load falls back to its initial tile (comp `onImg`): a capturing
 * 'error' listener on the section (error does not bubble), plus a sweep for logos that failed
 * before hydration. The tile follows the img in the markup and shows once the img is hidden.
 * Renders nothing and receives no system data.
 */
export default function LogoFallback({ scopeId }: LogoFallbackProps) {
  useEffect(() => {
    const scope = document.getElementById(scopeId)
    if (!scope) return
    const onImg = (e: Event) => {
      const img = e.target
      if (img instanceof HTMLImageElement && img.hasAttribute('data-logo')) img.hidden = true
    }
    scope.addEventListener('error', onImg, true)
    scope.querySelectorAll<HTMLImageElement>('img[data-logo]').forEach((im) => {
      if (im.complete && !im.naturalWidth) im.hidden = true // failed before mount
    })
    return () => scope.removeEventListener('error', onImg, true)
  }, [scopeId])
  return null
}
