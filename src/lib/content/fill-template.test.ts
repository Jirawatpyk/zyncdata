import { describe, it, expect } from 'vitest'
import { fillTemplate, fillTemplateSentences } from './fill-template'

describe('fillTemplate', () => {
  it('fills every known token', () => {
    expect(fillTemplate('{total} {systems}:', { total: 15, systems: 'systems' })).toBe('15 systems:')
  })

  it('fills a token used more than once', () => {
    expect(fillTemplate('{a} and {a}', { a: 'x' })).toBe('x and x')
  })

  it('leaves unknown tokens as written', () => {
    expect(fillTemplate('Thanks, {name}. {other}', { name: 'Ann' })).toBe('Thanks, Ann. {other}')
  })

  it('inserts values literally, never as replacement patterns', () => {
    expect(fillTemplate('Thanks, {name}.', { name: "$& $' $1" })).toBe("Thanks, $& $' $1.")
  })

  it('fills null and undefined as empty text', () => {
    expect(fillTemplate('[{a}][{b}]', { a: null, b: undefined })).toBe('[][]')
  })

  it('does not read inherited keys', () => {
    expect(fillTemplate('{toString}', {})).toBe('{toString}')
  })
})

describe('fillTemplateSentences', () => {
  const sentBody = "Your message is with the DxT team. We'll reply to {email} within {replyTime}."

  it('fills normally when every value is set', () => {
    expect(fillTemplateSentences(sentBody, { email: 'a@b.co', replyTime: '2 working days' })).toBe(
      "Your message is with the DxT team. We'll reply to a@b.co within 2 working days.",
    )
  })

  it('drops the sentence that uses an empty value and keeps the rest', () => {
    expect(fillTemplateSentences(sentBody, { email: 'a.b@c.example', replyTime: '' })).toBe(
      'Your message is with the DxT team.',
    )
  })

  it('returns empty text when the only sentence is dropped', () => {
    expect(fillTemplateSentences('We reply within {replyTime}.', { replyTime: '' })).toBe('')
  })

  it('treats whitespace, null and undefined as empty', () => {
    expect(fillTemplateSentences('A {x}. B.', { x: '  ' })).toBe('B.')
    expect(fillTemplateSentences('A {x}. B.', { x: null })).toBe('B.')
    expect(fillTemplateSentences('A {x}. B.', { x: undefined })).toBe('B.')
  })

  it('keeps sentences whose tokens are unknown (not in values)', () => {
    expect(fillTemplateSentences('A {other}. B {x}.', { x: '' })).toBe('A {other}.')
  })

  it('splits on ! and ? too', () => {
    expect(fillTemplateSentences('Hi! Within {t}? Bye.', { t: '' })).toBe('Hi! Bye.')
  })

  it('drops a whole unpunctuated text (e.g. Thai) that uses an empty value', () => {
    expect(fillTemplateSentences('เราจะตอบกลับภายใน {replyTime}', { replyTime: '' })).toBe('')
  })

  it('does not split on dots inside filled values', () => {
    expect(fillTemplateSentences('Reply to {email} soon. Within {t}.', { email: 'x.y@z.co', t: '' })).toBe(
      'Reply to x.y@z.co soon.',
    )
  })
})
