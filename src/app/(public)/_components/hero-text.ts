/**
 * Hero text helpers (comp renderVals): the H1 split into rising words and the status legend.
 * Pure, so the server hero and its tests share them.
 */
import type { HeroContent, SystemsContent } from '@/lib/validations/content'
import { fillTemplate } from '@/lib/content/fill-template'
import type { ShownStatus } from './system-status'

export interface HeroWord {
  w: string
  /** ' ' after the word where the statement has a space */
  sp: string
  /** Rise delay (ms): 40ms apart from 150ms, the whole reveal under 600ms */
  delay: number
}

/**
 * One span per word of the statement. Words come from Intl.Segmenter inside each
 * space-separated run, so a spaceless script (Thai) still splits into words that wrap and
 * balance; punctuation rides with its word, and a space follows a word only where the text has one.
 */
export function heroWords(statement: string): HeroWord[] {
  const seg =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null
  const runs = String(statement || '')
    .split(/\s+/)
    .filter(Boolean)
  const words: { w: string; sp: string }[] = []
  runs.forEach((run, ri) => {
    const parts: string[] = []
    let lead = ''
    if (seg) {
      for (const g of seg.segment(run)) {
        if (g.isWordLike) {
          parts.push(lead + g.segment)
          lead = ''
        } else if (parts.length) parts[parts.length - 1] += g.segment
        else lead += g.segment
      }
    }
    if (lead || !parts.length) parts.push(lead || run)
    parts.forEach((w, j) => words.push({ w, sp: j === parts.length - 1 && ri < runs.length - 1 ? ' ' : '' }))
  })
  const step = words.length > 1 ? Math.min(40, 320 / (words.length - 1)) : 0
  return words.map((t, i) => ({ ...t, delay: Math.round(150 + i * step) }))
}

export type LegendMark = 'online' | 'offline' | 'unknown' | 'soon'

export type LegendItem =
  | { kind: 'text'; text: string; mark: LegendMark | null; sep: string }
  /** The last check time: refreshed on the client (CheckAge); `text` is the server's rendering */
  | { kind: 'lastCheck'; text: string; template: string; at: string; narrow: boolean }

const ORDER: { status: ShownStatus; mark: LegendMark }[] = [
  { status: 'online', mark: 'online' },
  { status: 'offline', mark: 'offline' },
  { status: null, mark: 'unknown' },
  { status: 'coming_soon', mark: 'soon' },
]

/**
 * The hero status line, which is also the arc's legend: total, then each state present with a
 * mark drawn like its node, then the last check time. With no systems it says so (legend.liveNone).
 * `lastCheckText` is the filled lastCheck line (null without a check time).
 */
export function heroLegend(
  statuses: readonly ShownStatus[],
  copy: { legend: HeroContent['legend']; status: SystemsContent['status'] },
  lastCheck: { at: string; text: string } | null,
): LegendItem[] {
  const N = statuses.length
  if (N === 0) return [{ kind: 'text', text: copy.legend.liveNone, mark: null, sep: '' }]
  const groups = ORDER.map((g) => ({ ...g, n: statuses.filter((s) => s === g.status).length })).filter((g) => g.n > 0)
  const items: LegendItem[] = [
    {
      kind: 'text',
      text: fillTemplate(copy.legend.total, { total: N, systems: N === 1 ? copy.status.one : copy.status.many }),
      mark: null,
      sep: '',
    },
    ...groups.map(
      (g, i): LegendItem => ({
        kind: 'text',
        text: fillTemplate(copy.status.count[g.mark], { n: g.n }),
        mark: g.mark,
        sep: i < groups.length - 1 ? ', ' : '. ',
      }),
    ),
  ]
  if (lastCheck) items.push({ kind: 'lastCheck', text: lastCheck.text, template: copy.legend.lastCheck, at: lastCheck.at, narrow: false })
  // A legend too long for one line at 640-799 (about 6.8px a character, 20px a mark, 18px gaps)
  // wraps there: drop the rule so it never leads line 2
  const est = items.reduce((a, g) => a + g.text.length * 6.8 + (g.kind === 'lastCheck' || g.mark ? 20 : 0), 0) + 18 * (items.length - 1)
  return items.map((g) => (g.kind === 'lastCheck' && est > 580 ? { ...g, narrow: true } : g))
}
