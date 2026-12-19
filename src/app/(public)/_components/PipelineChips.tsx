'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

export interface PipelineChipsProps {
  /** The server-rendered pipeline label and chip list (button.chip, each described by #<id>-d) */
  children: ReactNode
}

interface Tip {
  /** Panel position inside the .pipe box */
  css: CSSProperties
  /** The chip's description (a visual copy of its aria-describedby text) */
  text: string
}

const UNHOVER_MS = 160
/** A chip was pinned open (detail: its id); the other lines' islands unpin theirs */
const PIN_EVENT = 'dx:chip-pin'

/**
 * h/f/p: the chip whose panel shows by mouse hover / keyboard focus / tap or click;
 * x: the chip closed with Escape or a second click (until the pointer or focus leaves it)
 */
interface TipState {
  h: string | null
  f: string | null
  p: string | null
  x: string | null
}
const CLOSED: TipState = { h: null, f: null, p: null, x: null }

/** The one chip whose panel shows: hover beats keyboard focus beats a tap/click pin */
export function activeOf(s: TipState): string | null {
  return [s.h, s.f, s.p].find((v) => v && v !== s.x) ?? null
}

/** Mouse only: touch and pen pointers open a chip by tapping it (click) */
const isMouse = (e: PointerEvent | React.PointerEvent) => !e.pointerType || e.pointerType === 'mouse'

/**
 * One business line's "In the pipeline" chips (comp `.pipe`). The chips are server-rendered
 * buttons; this island only drives their description panel: it opens on mouse hover, keyboard
 * focus, or a tap/click/Enter (a second click or Enter, or Escape, closes it until the pointer or
 * focus leaves). One panel per line sits under the active chip, kept inside the box. The panel is
 * a visual copy of the chip's aria-describedby text, so it is hidden from assistive tech, and the
 * chip carries no aria-expanded; its data-on follows the panel. Receives no system data at all.
 */
export default function PipelineChips({ children }: PipelineChipsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [tip, setTip] = useState<TipState>(CLOSED)
  const [tips, setTips] = useState<Record<string, Tip>>({})
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const active = activeOf(tip)
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
  }, [active])

  /** Measure the panel's place under the chip, inside the .pipe box, and read its text */
  const place = useCallback((chip: HTMLElement) => {
    const box = rootRef.current
    if (!box) return
    const r = chip.getBoundingClientRect()
    const R = box.getBoundingClientRect()
    const w = Math.round(Math.min(300, R.width))
    const l = Math.round(r.left - R.left)
    const top = Math.round(r.bottom - R.top + 8)
    const css: CSSProperties =
      l + w <= R.width
        ? { left: l, top, maxWidth: w }
        : { right: Math.round(Math.max(0, Math.min(R.right - r.right, R.width - w))), top, maxWidth: w }
    const describedBy = chip.getAttribute('aria-describedby')
    const text = (describedBy && document.getElementById(describedBy)?.textContent) || ''
    setTips((t) => ({ ...t, [chip.id]: { css, text } }))
  }, [])

  const unhover = useCallback((id: string) => {
    clearTimeout(leaveTimer.current)
    leaveTimer.current = setTimeout(() => {
      setTip((s) => ({ ...s, h: s.h === id ? null : s.h, x: s.x === id && s.f !== id ? null : s.x }))
    }, UNHOVER_MS)
  }, [])

  // Chip listeners (the buttons are server-rendered children)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('button.chip'))
    const offs: (() => void)[] = []
    const on = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement,
      type: K,
      fn: (e: HTMLElementEventMap[K]) => void,
    ) => {
      el.addEventListener(type, fn)
      offs.push(() => el.removeEventListener(type, fn))
    }
    for (const chip of chips) {
      const id = chip.id
      on(chip, 'click', () => {
        place(chip)
        setTip((s) => (activeOf(s) === id ? { ...s, p: null, x: id } : { ...s, p: id, x: null }))
        // one pinned description on the page: other business lines drop theirs
        document.dispatchEvent(new CustomEvent(PIN_EVENT, { detail: id }))
      })
      on(chip, 'pointerenter', (e) => {
        if (!isMouse(e)) return
        clearTimeout(leaveTimer.current)
        place(chip)
        setTip((s) => ({ ...s, h: id }))
      })
      on(chip, 'pointerleave', (e) => {
        if (isMouse(e)) unhover(id)
      })
      on(chip, 'focus', () => {
        // only keyboard focus opens it; a tap or click is handled by click
        let kb = true
        try {
          kb = chip.matches(':focus-visible')
        } catch {
          kb = true
        }
        place(chip)
        if (kb) setTip((s) => ({ ...s, f: id }))
      })
      on(chip, 'blur', () => {
        setTip((s) => ({
          ...s,
          f: s.f === id ? null : s.f,
          p: s.p === id ? null : s.p,
          x: s.x === id && s.h !== id ? null : s.x,
        }))
      })
    }
    // Escape closes the open description
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setTip((s) => {
        const a = activeOf(s)
        return a ? { ...s, x: a, p: null } : s
      })
    }
    document.addEventListener('keydown', onKey)
    offs.push(() => document.removeEventListener('keydown', onKey))
    const onPin = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (chips.some((c) => c.id === id)) return
      setTip((s) => (s.p ? { ...s, p: null } : s))
    }
    document.addEventListener(PIN_EVENT, onPin)
    offs.push(() => document.removeEventListener(PIN_EVENT, onPin))
    return () => {
      offs.forEach((off) => off())
      clearTimeout(leaveTimer.current)
    }
  }, [place, unhover])

  // The chips' visual state follows the panel (they are server markup, so set on the DOM). No
  // aria-expanded: the panel is a visual copy of the aria-describedby text, so there is nothing
  // for assistive tech to expand into.
  useEffect(() => {
    rootRef.current?.querySelectorAll<HTMLButtonElement>('button.chip').forEach((chip) => {
      chip.setAttribute('data-on', chip.id === active ? 'true' : 'false')
    })
  }, [active])

  const panel = active ? tips[active] : undefined

  return (
    <div ref={rootRef} className="pipe">
      {children}
      {panel && panel.text && (
        <span
          aria-hidden="true"
          className="pop ctip"
          style={panel.css}
          onPointerEnter={(e) => {
            if (isMouse(e)) clearTimeout(leaveTimer.current)
          }}
          onPointerLeave={(e) => {
            if (isMouse(e) && activeRef.current) unhover(activeRef.current)
          }}
        >
          {panel.text}
        </span>
      )}
    </div>
  )
}
