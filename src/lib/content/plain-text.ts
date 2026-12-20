import { stripHtml } from '@/lib/content/sanitize'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'" }

/**
 * One line of plain text from a value that may hold HTML. `hero.description` is plain text, but
 * it was edited as rich text (TipTap HTML, `<p>…</p>`) before the landing redesign, so a stored
 * value may still carry tags: every reader (landing, preview, metadata) and the PATCH route run it
 * through this, so old markup degrades to its text instead of showing literal tags.
 */
export function toPlainText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>|<\/(?:p|li|h[1-6]|blockquote|pre)>/gi, ' ')
  return stripHtml(spaced)
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, (_, e: string) => ENTITIES[e.toLowerCase()] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}
