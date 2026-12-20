/**
 * Motion's animation features for the landing's LazyMotion islands, loaded async
 * (`features={() => import('./motion-features').then((r) => r.default)}`), so they stay out of
 * the first-load JS. Nothing LCP-critical depends on Motion.
 */
import { domAnimation } from 'motion/react'

export default domAnimation
