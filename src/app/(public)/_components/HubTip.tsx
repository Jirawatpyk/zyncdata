'use client'

import type { ComponentProps, ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useDxPortal } from './use-dx-portal'
import { useMinWidth } from './use-min-width'

/** The status mark drawn next to the word (as in the legend, on the white tooltip) */
export type HubTipMark = 'online' | 'offline' | 'unknown' | 'soon'

export interface HubTipProps {
  /** The system's name (bold) */
  name: string
  /** Its status word (systems.status.*) */
  word: string
  mark: HubTipMark
  /** Which side of the node on the ring (>= 1024): 'bottom' for the ring's lower half */
  ringSide: 'top' | 'bottom'
  /** The node link's attributes (href, class, position vars, accessible name and description) */
  link: ComponentProps<'a'> & { 'data-sys': string }
  /** The link's content (the logo frame, server-rendered) */
  children: ReactNode
}

/**
 * A hub node's tooltip (shadcn Tooltip, Radix): the name, then the status mark and word. Opens on
 * mouse hover and keyboard focus (never on touch: a tap goes straight to the card), portalled
 * into #dx-portal so it takes the landing's tokens: a white surface with charcoal ink.
 * Fan nodes (< 1024) open above, ring nodes away from the core.
 *
 * The node keeps its own accessible name and description (the link's aria-label and
 * aria-describedby win over the trigger's), so the tooltip only repeats them visually.
 *
 * The link element is created here (its content comes from the server): the trigger's Slot needs a
 * real element, and a server element can arrive as a lazy reference that Slot would drop.
 */
export default function HubTip({ name, word, mark, ringSide, link, children }: HubTipProps) {
  const portal = useDxPortal()
  const ring = useMinWidth(1024)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a {...link}>{children}</a>
      </TooltipTrigger>
      <TooltipContent
        container={portal}
        side={ring ? ringSide : 'top'}
        sideOffset={8}
        collisionPadding={16}
        className="hub-tip rounded-[12px] px-3 py-2 text-sm shadow-[0_8px_24px_-8px_rgba(0,0,0,.45)] focus-visible:ring-0"
      >
        <span className="hub-tn">{name}</span>
        <span className="hub-ts">
          <span aria-hidden="true" className={cn('tmk', `tmk-${mark}`)} />
          {word}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
