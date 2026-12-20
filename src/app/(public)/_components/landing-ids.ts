/** Element ids shared by the landing's server sections and client islands (as in the comp) */

/** The closing section's heading; it names the closing form */
export const CLOSING_HEADING_ID = 'contact-h'
/** The hero form's heading ('contact.form.heading') */
export const HERO_FORM_HEADING_ID = 'talk'

/** The hero section (#top): text, the system hub, the form or the visitor's systems */
export const HERO_SECTION_ID = 'top'
/** The hero's system hub (HeroHub; HubNav finds its toolbar here) */
export const HUB_ID = 'hub'
/** The hero's H1 (names the #top section) */
export const HERO_TITLE_ID = 'hero-title'
/** The signed-in "Your systems" panel heading */
export const MINE_HEADING_ID = 'mine-h'
/** The Systems section ("See all systems", the hub's "+N" and fallback scroll target) */
export const SYSTEMS_SECTION_ID = 'systems'
/** The Systems section heading */
export const SYSTEMS_HEADING_ID = 'systems-h'
/** The closing contact section (empty states link to it) */
export const CLOSING_SECTION_ID = 'contact'
/**
 * The landing's portal for tooltips and popovers: the last child of the `.dx` root, so portalled
 * content inherits the landing's tokens and font (useDxPortal resolves it on the client)
 */
export const DX_PORTAL_ID = 'dx-portal'

/**
 * The element id of a system's card or chip in the Systems section (`sy-<system id>`): a hub
 * node links to it, and a signed-out card's sign-in link returns to it (?next=/#sy-<id>).
 */
export function systemAnchorId(systemId: string): string {
  return `sy-${systemId}`
}
