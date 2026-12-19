import {
  COLOR_SCHEME_PALETTES,
  type ThemeContent,
  type FontOption,
} from '@/lib/validations/content'

/**
 * Generate CSS custom property overrides for the selected color scheme.
 * These override the :root runtime vars (--dxt-primary, etc.)
 * which are referenced by @theme inline vars.
 */
export function getThemeCssVars(theme: ThemeContent): Record<string, string> {
  const palette = COLOR_SCHEME_PALETTES[theme.colorScheme]
  return {
    '--dxt-primary': palette.primary,
    '--dxt-secondary': palette.secondary,
    '--dxt-accent': palette.accent,
  }
}

/** Thai fallback: none of the three Latin theme fonts carry Thai glyphs */
const THAI_FONT_VAR = 'var(--font-noto-thai)'

const FONT_VAR_MAP: Record<FontOption, string> = {
  'nunito': `var(--font-nunito), ${THAI_FONT_VAR}`,
  'inter': `var(--font-inter), ${THAI_FONT_VAR}`,
  'open-sans': `var(--font-open-sans), ${THAI_FONT_VAR}`,
}

/**
 * Get the font stack (CSS variable references) for the selected font, with
 * Noto Sans Thai as the fallback for Thai text.
 * Used as the landing root's --dx-font in the public layout.
 */
export function getThemeFontVar(theme: ThemeContent): string {
  return FONT_VAR_MAP[theme.font]
}
