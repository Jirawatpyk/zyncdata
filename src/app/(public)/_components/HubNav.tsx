'use client'

import { useEffect } from 'react'
import { rovingTarget } from './hub-layout'
import { clearHighlight, highlight, reducedMotionNow } from './motion'
import { SYSTEMS_SECTION_ID, systemAnchorId } from './landing-ids'

export interface HubNavProps {
  /** The hub's element id (its toolbar holds the node links) */
  hubId: string
}

/** The links the visitor can see now: this band's nodes and its "+N" node */
const visibleLinks = (bar: Element) =>
  Array.from(bar.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (a) => a.getClientRects().length > 0,
  )

/**
 * Keyboard and activation for the hub's node links. Renders nothing and receives no system data
 * (event delegation on the server-rendered toolbar). Without it every node is a plain link to its
 * card (native hash navigation).
 * - Roving focus: the toolbar is one Tab stop; arrows, Home and End move between the links shown in
 *   the current band. A band change that hides the tab stop moves it to the first link shown.
 * - Click or Enter on a node: scroll its card (#sy-<id>) to the centre, focus it and highlight it
 *   (.hl, then .hlo). Smooth unless motion is reduced; #systems when the card is missing. The "+N"
 *   node and modified clicks stay native.
 * - Hover or focus on a node marks its beam(s) hot (data-hot).
 */
export default function HubNav({ hubId }: HubNavProps) {
  useEffect(() => {
    const hub = document.getElementById(hubId)
    const bar = hub?.querySelector<HTMLElement>('[role="toolbar"]')
    if (!hub || !bar) return
    let active: HTMLAnchorElement | null = null

    const setActive = (a: HTMLAnchorElement | null) => {
      active = a
      bar.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((x) => {
        x.tabIndex = x === a ? 0 : -1
      })
    }
    /** Keep the tab stop on a link that is shown (bands hide some) */
    const rehome = () => {
      const list = visibleLinks(bar)
      if (!active || !list.includes(active)) setActive(list[0] ?? null)
    }
    const linkOf = (t: EventTarget | null) => {
      const a = t instanceof Element ? t.closest('a[href]') : null
      return a && bar.contains(a) ? (a as HTMLAnchorElement) : null
    }
    const hot = (id: string | null) =>
      hub
        .querySelectorAll('[data-beam]')
        .forEach((p) => p.toggleAttribute('data-hot', !!id && p.getAttribute('data-beam') === id))

    const onKey = (e: KeyboardEvent) => {
      const a = linkOf(e.target)
      if (!a || e.altKey || e.ctrlKey || e.metaKey) return
      const list = visibleLinks(bar)
      const j = rovingTarget(e.key, Math.max(0, list.indexOf(a)), list.length)
      if (j === null) return
      e.preventDefault()
      setActive(list[j])
      list[j].focus()
    }
    const onFocusIn = (e: FocusEvent) => {
      const a = linkOf(e.target)
      if (!a) return
      setActive(a)
      hot(a.dataset.sys ?? null)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!linkOf(e.relatedTarget)) hot(null)
    }
    const onOver = (e: PointerEvent) => hot(linkOf(e.target)?.dataset.sys ?? null)
    const onOut = (e: PointerEvent) => {
      if (!linkOf(e.relatedTarget)) hot(null)
    }
    const onClick = (e: MouseEvent) => {
      const a = linkOf(e.target)
      const id = a?.dataset.sys
      if (
        !a ||
        !id ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return
      e.preventDefault()
      setActive(a)
      const calm = reducedMotionNow() || !!hub.closest('.rm')
      const card = document.getElementById(systemAnchorId(id))
      if (!card) {
        document
          .getElementById(SYSTEMS_SECTION_ID)
          ?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
        return
      }
      card.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
      try {
        card.focus({ preventScroll: true })
      } catch {
        card.focus()
      }
      highlight(card)
    }

    rehome()
    const bands =
      typeof window.matchMedia === 'function'
        ? ['(min-width: 768px)', '(min-width: 1024px)'].map((q) => window.matchMedia(q))
        : []
    bands.forEach((q) => q.addEventListener?.('change', rehome))
    bar.addEventListener('keydown', onKey)
    bar.addEventListener('focusin', onFocusIn)
    bar.addEventListener('focusout', onFocusOut)
    bar.addEventListener('pointerover', onOver)
    bar.addEventListener('pointerout', onOut)
    bar.addEventListener('click', onClick)
    return () => {
      bands.forEach((q) => q.removeEventListener?.('change', rehome))
      bar.removeEventListener('keydown', onKey)
      bar.removeEventListener('focusin', onFocusIn)
      bar.removeEventListener('focusout', onFocusOut)
      bar.removeEventListener('pointerover', onOver)
      bar.removeEventListener('pointerout', onOut)
      bar.removeEventListener('click', onClick)
      // back to the no-JS state: every node a plain, tabbable link
      bar.querySelectorAll('a[href]').forEach((x) => x.removeAttribute('tabindex'))
      hot(null)
      clearHighlight()
    }
  }, [hubId])
  return null
}
