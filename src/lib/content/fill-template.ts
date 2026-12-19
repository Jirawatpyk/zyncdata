/**
 * CMS copy templates use `{token}` placeholders, e.g. 'Thanks, {name}.' or
 * 'We reply within {replyTime}.'. These helpers fill them for the landing page.
 */

export type TemplateValues = Record<string, string | number | null | undefined>

const TOKEN = /\{(\w+)\}/g

/**
 * Replace each `{token}` whose key is in `values`. Unknown tokens stay as written, so a
 * typo in the CMS shows up instead of vanishing. Values are inserted literally (a name like
 * `$&` is never read as a replacement pattern).
 */
export function fillTemplate(template: string, values: TemplateValues): string {
  return template.replace(TOKEN, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : match,
  )
}

/** True when `value` counts as an unset fact ('' or whitespace, null, undefined) */
function isEmptyValue(value: TemplateValues[string]): boolean {
  return value === null || value === undefined || String(value).trim() === ''
}

/** Sentence ends: . ! ? (and the CJK forms) followed by white space */
const SENTENCE_BREAK = /(?<=[.!?。！？])\s+/

/**
 * Fill a template, but first drop every sentence that uses a token whose value is empty.
 *
 * Empty facts hide their lines: while `contact.replyTime` is '', 'We reply within {replyTime}.'
 * disappears, and "Your message is with the DxT team. We'll reply to {email} within {replyTime}."
 * keeps only its first sentence. Sentences are split on the template (before filling), so dots
 * inside a filled value (an email address) never split a sentence. Text without sentence
 * punctuation (e.g. Thai) is one sentence, so it is dropped whole. Returns '' when nothing is left.
 */
export function fillTemplateSentences(template: string, values: TemplateValues): string {
  const kept = template
    .trim()
    .split(SENTENCE_BREAK)
    .filter((sentence) => {
      for (const [, key] of sentence.matchAll(TOKEN)) {
        if (Object.prototype.hasOwnProperty.call(values, key) && isEmptyValue(values[key])) return false
      }
      return true
    })
  return fillTemplate(kept.join(' '), values).trim()
}
