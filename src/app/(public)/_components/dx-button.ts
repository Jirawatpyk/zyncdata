/**
 * The landing's buttons, composed over shadcn's `buttonVariants` (src/components/ui/button.tsx is
 * left as shipped). `cn` (tailwind-merge) lets each DxT class replace the stock one it conflicts
 * with (height, radius, type, the 3px focus ring), so no element carries two systems.
 *
 * - dxPrimary: the form submit. The theme's action colour (`bg-primary` is --btn on light
 *   surfaces), a 52px pill, hover deepens it (no filter).
 * - dxInverse: the header's sign-in pill on the charcoal (asChild around a link).
 * - link: a text action ("Send another").
 *
 * Focus is the landing's outline recipe (landing.css), so the shadcn ring is off. Busy buttons
 * use aria-disabled (never `disabled`, which would drop focus).
 */
import { cva, type VariantProps } from 'class-variance-authority'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const dxButtonVariants = cva('focus-visible:ring-0 aria-disabled:opacity-70 aria-disabled:cursor-progress', {
  variants: {
    variant: {
      dxPrimary:
        'bg-primary text-primary-foreground rounded-full h-[52px] px-[26px] has-[>svg]:px-[26px] gap-2.5 text-lg font-bold hover:bg-[color-mix(in_srgb,var(--p)_35%,#1b2329)] aria-disabled:hover:bg-primary',
      dxInverse:
        'bg-white text-[#1b2329] rounded-full h-11 px-6 has-[>svg]:px-6 text-base font-bold no-underline hover:bg-[color-mix(in_srgb,var(--a)_20%,#ffffff)]',
      link: 'text-foreground h-auto min-h-11 px-0 has-[>svg]:px-0 text-base font-bold underline-offset-4 hover:underline',
    },
  },
  defaultVariants: {
    variant: 'dxPrimary',
  },
})

export type DxButtonVariant = NonNullable<VariantProps<typeof dxButtonVariants>['variant']>

/** The class list for a landing button (on a Button, or a Button asChild around a link) */
export function dxButton({ variant = 'dxPrimary', className }: { variant?: DxButtonVariant; className?: string } = {}): string {
  return cn(buttonVariants({ variant: variant === 'link' ? 'link' : 'default' }), dxButtonVariants({ variant }), className)
}
