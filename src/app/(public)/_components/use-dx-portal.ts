import { useSyncExternalStore } from 'react'
import { DX_PORTAL_ID } from './landing-ids'

const subscribe = () => () => {}
const portal = () => document.getElementById(DX_PORTAL_ID)
const noPortal = () => null

/**
 * The landing's portal element (#dx-portal, the last child of `.dx`) for TooltipContent and
 * PopoverContent's `container`: null on the server and during hydration, then the element.
 * Content portalled there inherits the dark `.dx` tokens, so stock shadcn tooltips and popovers
 * render as white surfaces with charcoal ink. Client components only.
 */
export function useDxPortal(): HTMLElement | null {
  return useSyncExternalStore(subscribe, portal, noPortal)
}
