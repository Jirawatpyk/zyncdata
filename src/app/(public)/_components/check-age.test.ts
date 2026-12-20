import { describe, it, expect } from 'vitest'
import { checkAge, latestCheck } from './check-age'

const now = Date.parse('2026-12-19T12:00:00Z')

describe('checkAge', () => {
  it('short durations for the {t} templates', () => {
    expect(checkAge('2026-12-19T11:58:00Z', now)).toBe('2 min')
    expect(checkAge('2026-12-19T11:59:50Z', now)).toBe('1 min')
    expect(checkAge('2026-12-19T09:00:00Z', now)).toBe('3 hr')
    expect(checkAge('2026-12-15T12:00:00Z', now)).toBe('4 days')
  })
  it('null without a valid time', () => {
    expect(checkAge(null, now)).toBeNull()
    expect(checkAge('nope', now)).toBeNull()
  })
})

describe('latestCheck', () => {
  it('the most recent check among systems that are not coming soon', () => {
    expect(
      latestCheck([
        { status: 'online', lastCheckedAt: '2026-12-19T11:00:00Z' },
        { status: 'offline', lastCheckedAt: '2026-12-19T11:30:00Z' },
        { status: 'coming_soon', lastCheckedAt: '2026-12-19T11:59:00Z' },
        { status: 'online', lastCheckedAt: null },
      ]),
    ).toBe('2026-12-19T11:30:00Z')
    expect(latestCheck([])).toBeNull()
  })
})
