/** Element ids shared by the landing's server sections and client islands (as in the comp) */

/** The closing section's heading; it names the closing form */
export const CLOSING_HEADING_ID = 'contact-h'
/** The hero form's heading ('contact.form.heading') */
export const HERO_FORM_HEADING_ID = 'talk'

/** The hero section (#top): the arc and its legs */
export const HERO_SECTION_ID = 'top'
/** The hero's H1 (names the #top section) */
export const HERO_TITLE_ID = 'hero-title'
/** The signed-in "Your systems" panel heading */
export const MINE_HEADING_ID = 'mine-h'
/** The Systems section ("See all systems", the arc's fallback scroll target) */
export const SYSTEMS_SECTION_ID = 'systems'
/** The Systems section heading */
export const SYSTEMS_HEADING_ID = 'systems-h'
/** The closing contact section (empty states link to it) */
export const CLOSING_SECTION_ID = 'contact'

/**
 * The element id of a system's card or chip in the Systems section (`sy-<system id>`): the arc
 * node flight lands on it, and a signed-out card's sign-in link returns to it (?next=/#sy-<id>).
 */
export function systemAnchorId(systemId: string): string {
  return `sy-${systemId}`
}
