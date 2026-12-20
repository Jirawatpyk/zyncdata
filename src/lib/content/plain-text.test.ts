import { describe, it, expect } from 'vitest'
import { toPlainText } from './plain-text'

describe('toPlainText', () => {
  it('leaves plain text alone (spaces collapsed, trimmed)', () => {
    expect(toPlainText('  From DxT,   one portal. ')).toBe('From DxT, one portal.')
  })

  it('reduces TipTap HTML to its text, with a space between blocks', () => {
    expect(toPlainText('<p>From <strong>DxT</strong>.</p><p>One portal.</p>')).toBe('From DxT. One portal.')
    expect(toPlainText('<p>a<br>b</p>')).toBe('a b')
  })

  it('drops script and style content and decodes the common entities', () => {
    expect(toPlainText('<p>A &amp; B</p><script>alert(1)</script>')).toBe('A & B')
  })
})
