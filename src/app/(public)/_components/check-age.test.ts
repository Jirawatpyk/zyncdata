import { describe, it, expect } from 'vitest'
import { STALE_AFTER_MS, batchTime, checkAge, isStale, latestCheck, snapCheckTimes } from './check-age'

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

describe('batchTime', () => {
  const latest = '2026-12-20T02:18:48.088Z'

  it('a check within 5 minutes of the newest reads as the newest (one run, one age)', () => {
    expect(batchTime('2026-12-20T02:18:27.710Z', latest)).toBe(latest)
    expect(batchTime('2026-12-20T02:13:48.088Z', latest)).toBe(latest)
    expect(batchTime(latest, latest)).toBe(latest)
  })

  it('an older check keeps its own time', () => {
    expect(batchTime('2026-12-20T02:13:48.087Z', latest)).toBe('2026-12-20T02:13:48.087Z')
    expect(batchTime('2026-12-19T02:18:48.088Z', latest)).toBe('2026-12-19T02:18:48.088Z')
  })

  it('normalises the database form to ISO (valid for <time dateTime>)', () => {
    expect(batchTime('2026-12-20 02:18:30.975+00', '2026-12-20 02:18:48.088+00')).toBe('2026-12-20T02:18:48.088Z')
    expect(batchTime('2026-12-20 02:18:30.975+00', null)).toBe('2026-12-20T02:18:30.975Z')
  })

  it('leaves an invalid time as it is', () => {
    expect(batchTime('nope', latest)).toBe('nope')
  })
})

describe('snapCheckTimes', () => {
  it('snaps a run to its newest check, keeps nulls, coming soon does not set the run', () => {
    const out = snapCheckTimes([
      { id: 'a', status: 'online', lastCheckedAt: '2026-12-20 02:18:27.71+00' },
      { id: 'b', status: 'offline', lastCheckedAt: '2026-12-20 02:18:48.088+00' },
      { id: 'c', status: null, lastCheckedAt: null },
      { id: 'd', status: 'online', lastCheckedAt: '2026-12-19 20:00:00+00' },
      { id: 'e', status: 'coming_soon', lastCheckedAt: '2026-12-20 02:21:00+00' },
    ])
    expect(out.map((s) => s.lastCheckedAt)).toEqual([
      '2026-12-20T02:18:48.088Z',
      '2026-12-20T02:18:48.088Z',
      null,
      '2026-12-19T20:00:00.000Z',
      '2026-12-20T02:18:48.088Z',
    ])
    expect(out[0]).toMatchObject({ id: 'a', status: 'online' })
  })

  it('no systems, no change', () => {
    expect(snapCheckTimes([])).toEqual([])
  })
})

describe('isStale', () => {
  const latest = '2026-12-19T00:00:00Z'
  it('stale only once the newest check is more than 12 hours old', () => {
    expect(STALE_AFTER_MS).toBe(12 * 3600_000)
    expect(isStale(latest, Date.parse(latest) + STALE_AFTER_MS)).toBe(false)
    expect(isStale(latest, Date.parse(latest) + STALE_AFTER_MS + 1)).toBe(true)
    expect(isStale(latest, Date.parse(latest) + 3600_000)).toBe(false)
  })
  it('no check time (or an invalid one) is not stale', () => {
    expect(isStale(null, now)).toBe(false)
    expect(isStale('nope', now)).toBe(false)
  })
})
