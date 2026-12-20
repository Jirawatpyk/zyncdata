'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useDxPortal } from './use-dx-portal'

export interface PipelineChipsProps {
  /** The server-rendered pipeline label and chip list (button.chip, each described by #<id>-d) */
  children: ReactNode
}

/** h/f/p: the chip shown by mouse hover / keyboard focus / tap pin; x: closed (Escape, a second tap, an outside tap) until left */
export interface TipState {
  h: string | null
  f: string | null
  p: string | null
  x: string | null
}
const CLOSED: TipState = { h: null, f: null, p: null, x: null }
const UNHOVER_MS = 160

/** The one chip whose panel shows: hover beats keyboard focus beats a tap/click pin */
export function activeOf(s: TipState): string | null {
  return [s.h, s.f, s.p].find((v) => v && v !== s.x) ?? null
}

const isMouse = (e: PointerEvent) => !e.pointerType || e.pointerType === 'mouse'
const chipOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLButtonElement>('button.chip') : null)
const left = (e: PointerEvent | FocusEvent, chip: Element) => !(e.relatedTarget instanceof Node && chip.contains(e.relatedTarget))
const keyboard = (el: Element) => { try { return el.matches(':focus-visible') } catch { return true } }
const descOf = (id: string) => document.getElementById(document.getElementById(id)?.getAttribute('aria-describedby') ?? '')?.textContent ?? ''

/**
 * One business line's "In the pipeline" chips: the chips are server-rendered buttons; this island
 * drives one controlled shadcn Popover per line, anchored on the active chip (a virtual anchor, so
 * the server chips stay as they are). It opens on mouse hover, keyboard focus or a tap/click/Enter;
 * a second tap, Escape or a tap outside closes it (until the pointer or focus leaves the chip). The
 * panel is a visual copy of the chip's aria-describedby text, so it is hidden from assistive tech
 * and never takes focus. Receives no system data.
 */
export default function PipelineChips({ children }: PipelineChipsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [tip, setTip] = useState<TipState>(CLOSED)
  const portal = useDxPortal()
  const active = activeOf(tip)
  const text = active ? descOf(active) : ''
  // A new anchor object per active chip, so Popper re-measures when the panel moves to another chip
  const anchor = useMemo(
    () => ({ current: { getBoundingClientRect: () => document.getElementById(active ?? '')?.getBoundingClientRect() ?? new DOMRect() } }),
    [active],
  )
  const unhover = (id: string) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setTip((s) => ({ ...s, h: s.h === id ? null : s.h, x: s.x === id && s.f !== id ? null : s.x })), UNHOVER_MS)
  }
  const unhoverRef = useRef(unhover)
  useEffect(() => void (unhoverRef.current = unhover))

  // Chip events, delegated to the line (the buttons are server-rendered children)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const on = { click: (e: Event) => { const c = chipOf(e.target); if (c) setTip((s) => (activeOf(s) === c.id ? { ...s, p: null, x: c.id } : { ...s, p: c.id, x: null })) },
      pointerover: (e: PointerEvent) => { const c = chipOf(e.target); if (c && isMouse(e) && left(e, c)) { clearTimeout(timer.current); setTip((s) => ({ ...s, h: c.id })) } },
      pointerout: (e: PointerEvent) => { const c = chipOf(e.target); if (c && isMouse(e) && left(e, c)) unhoverRef.current(c.id) },
      // only keyboard focus opens it; a tap or click is handled by click
      focusin: (e: FocusEvent) => { const c = chipOf(e.target); if (c && keyboard(c)) setTip((s) => ({ ...s, f: c.id })) },
      focusout: (e: FocusEvent) => { const c = chipOf(e.target); if (c) setTip((s) => ({ ...s, f: s.f === c.id ? null : s.f, p: s.p === c.id ? null : s.p, x: s.x === c.id && s.h !== c.id ? null : s.x })) } }
    const entries = Object.entries(on) as [string, EventListener][]
    entries.forEach(([type, fn]) => root.addEventListener(type, fn))
    return () => {
      entries.forEach(([type, fn]) => root.removeEventListener(type, fn))
      clearTimeout(timer.current)
    }
  }, [])

  // The chips' look follows the panel (server markup, so set on the DOM); no aria-expanded: the panel only repeats the description
  useEffect(() => {
    rootRef.current?.querySelectorAll('button.chip').forEach((c) => c.setAttribute('data-on', String(c.id === active)))
  }, [active])

  return (
    <div ref={rootRef} className="pipe">
      {children}
      <Popover open={!!active && !!text} onOpenChange={(open) => !open && setTip((s) => { const a = activeOf(s); return a ? { ...s, p: null, x: a } : s })}>
        <PopoverAnchor virtualRef={anchor} />
        <PopoverContent
          aria-hidden="true"
          container={portal}
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          // a tap on a chip of this line is its own toggle; focus moving on closes it by blur. z-10: under the sticky header (z-20)
          onPointerDownOutside={(e) => rootRef.current?.contains(chipOf(e.target)) && e.preventDefault()}
          onFocusOutside={(e) => e.preventDefault()}
          onPointerEnter={(e) => isMouse(e.nativeEvent) && clearTimeout(timer.current)}
          onPointerLeave={(e) => isMouse(e.nativeEvent) && active && unhover(active)}
          className="ctip z-10 w-auto max-w-[min(300px,var(--radix-popover-content-available-width))] rounded-[12px] border-(--line2) px-3 py-2 text-sm leading-[1.45] font-semibold shadow-[0_8px_24px_-8px_rgba(0,0,0,.45)] focus-visible:ring-0"
        >
          {text}
        </PopoverContent>
      </Popover>
    </div>
  )
}
