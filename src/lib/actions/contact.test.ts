import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { submitContactAction } from './contact'
import type { ContactState } from './contact'

const mockLimit = vi.fn()
const mockGetContactRatelimit = vi.fn()
const mockHeaders = vi.fn()
const mockCreateContactMessage = vi.fn()
const mockSendContactNotification = vi.fn()
const mockAfter = vi.fn()

vi.mock('server-only', () => ({}))

const mockFallbackLimit = vi.fn()

vi.mock('@/lib/ratelimit/contact', () => ({
  getContactRatelimit: () => mockGetContactRatelimit(),
  contactFallbackLimiter: { limit: (id: string) => mockFallbackLimit(id), reset: () => {} },
}))

vi.mock('next/headers', () => ({
  headers: () => mockHeaders(),
}))

vi.mock('next/server', () => ({
  after: (task: () => unknown) => mockAfter(task),
}))

vi.mock('@/lib/contact/mutations', () => ({
  createContactMessage: (...args: unknown[]) => mockCreateContactMessage(...args),
}))

vi.mock('@/lib/notifications/contact', () => ({
  sendContactNotification: (...args: unknown[]) => mockSendContactNotification(...args),
}))

type Fields = {
  name?: string
  email?: string
  message?: string
  dx_hp_7f3?: string
  source?: string
}

const validFields: Required<Fields> = {
  name: 'Somchai',
  email: 'somchai@example.com',
  message: 'We need access for our finance team.',
  dx_hp_7f3: '',
  source: 'hero',
}

function buildFormData(overrides: Fields = {}, omit: (keyof Fields)[] = []): FormData {
  const fd = new FormData()
  for (const [key, value] of Object.entries({ ...validFields, ...overrides })) {
    if (!omit.includes(key as keyof Fields)) fd.set(key, value)
  }
  return fd
}

const initialState: ContactState = { status: 'idle' }

/** Queued after() tasks; run them to simulate the response having been sent */
let afterTasks: (() => unknown)[] = []
async function runAfterTasks() {
  for (const task of afterTasks) await task()
}

beforeEach(() => {
  vi.clearAllMocks()
  afterTasks = []
  mockHeaders.mockResolvedValue(
    new Headers({ 'x-forwarded-for': '1.2.3.4', 'user-agent': 'TestAgent' }),
  )
  mockGetContactRatelimit.mockReturnValue({ limit: mockLimit })
  mockLimit.mockResolvedValue({ success: true })
  mockFallbackLimit.mockReturnValue(true)
  mockCreateContactMessage.mockResolvedValue({ id: 'msg-1' })
  mockSendContactNotification.mockResolvedValue(undefined)
  mockAfter.mockImplementation((task: () => unknown) => {
    afterTasks.push(task)
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('submitContactAction', () => {
  describe('rate limiting', () => {
    it('returns rateLimited with the sent values when the limit is exceeded', async () => {
      mockLimit.mockResolvedValue({ success: false })

      const result = await submitContactAction(initialState, buildFormData())

      expect(result).toEqual({
        status: 'rateLimited',
        values: {
          name: 'Somchai',
          email: 'somchai@example.com',
          message: 'We need access for our finance team.',
        },
      })
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
      expect(mockAfter).not.toHaveBeenCalled()
    })

    it('keys the limit on the first x-forwarded-for entry', async () => {
      mockHeaders.mockResolvedValue(new Headers({ 'x-forwarded-for': ' 10.0.0.1 , 172.16.0.1' }))

      await submitContactAction(initialState, buildFormData())

      expect(mockLimit).toHaveBeenCalledWith('10.0.0.1')
    })

    it('keys the limit on 127.0.0.1 when there is no x-forwarded-for header', async () => {
      mockHeaders.mockResolvedValue(new Headers())

      await submitContactAction(initialState, buildFormData())

      expect(mockLimit).toHaveBeenCalledWith('127.0.0.1')
    })

    it('prefers x-real-ip over x-forwarded-for', async () => {
      mockHeaders.mockResolvedValue(new Headers({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '10.0.0.1' }))

      await submitContactAction(initialState, buildFormData())

      expect(mockLimit).toHaveBeenCalledWith('9.9.9.9')
      expect(mockCreateContactMessage).toHaveBeenCalledWith(expect.objectContaining({ ipAddress: '9.9.9.9' }))
    })

    it('validates before counting: an invalid message costs no rate-limit budget', async () => {
      const result = await submitContactAction(initialState, buildFormData({ email: 'bad' }))

      expect(result.status).toBe('invalid')
      expect(mockLimit).not.toHaveBeenCalled()
    })

    it('a honeypot hit costs no rate-limit budget either', async () => {
      await submitContactAction(initialState, buildFormData({ dx_hp_7f3: 'spam' }))

      expect(mockLimit).not.toHaveBeenCalled()
    })

    it('uses the in-process fallback when the rate-limit backend is unavailable', async () => {
      mockLimit.mockRejectedValue(new Error('ENOTFOUND upstash'))

      const result = await submitContactAction(initialState, buildFormData())

      expect(mockFallbackLimit).toHaveBeenCalledWith('1.2.3.4')
      expect(result.status).toBe('success')
      expect(mockCreateContactMessage).toHaveBeenCalled()
    })

    it('does not fail open: the fallback refusing means rateLimited', async () => {
      mockLimit.mockRejectedValue(new Error('ENOTFOUND upstash'))
      mockFallbackLimit.mockReturnValue(false)

      const result = await submitContactAction(initialState, buildFormData())

      expect(result.status).toBe('rateLimited')
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
      expect(mockAfter).not.toHaveBeenCalled()
    })

    it('uses the fallback when the limiter cannot be constructed', async () => {
      mockGetContactRatelimit.mockImplementation(() => {
        throw new Error('Missing UPSTASH_REDIS_REST_URL')
      })

      const result = await submitContactAction(initialState, buildFormData())

      expect(mockFallbackLimit).toHaveBeenCalled()
      expect(result.status).toBe('success')
    })
  })

  describe('validation', () => {
    it.each([
      ['name', ''],
      ['name', '   '],
      ['email', ''],
      ['email', '  '],
      ['message', ''],
      ['message', '\n  \n'],
    ] as const)('reports "required" for an empty %s (%j)', async (field, value) => {
      const result = await submitContactAction(initialState, buildFormData({ [field]: value }))

      expect(result.status).toBe('invalid')
      expect(result.fieldErrors).toEqual({ [field]: 'required' })
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
    })

    it('reports "invalidEmail" for a malformed email', async () => {
      const result = await submitContactAction(initialState, buildFormData({ email: 'name@' }))

      expect(result.fieldErrors).toEqual({ email: 'invalidEmail' })
    })

    it('reports "tooShort" for a message under 10 characters', async () => {
      const result = await submitContactAction(initialState, buildFormData({ message: 'Hi there' }))

      expect(result.fieldErrors).toEqual({ message: 'tooShort' })
    })

    it('reports "tooLong" for an over-long name and message', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ name: 'a'.repeat(101), message: 'a'.repeat(5001) }),
      )

      expect(result.fieldErrors).toEqual({ name: 'tooLong', message: 'tooLong' })
    })

    it('reports one key per field, for every invalid field at once', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ name: '', email: 'nope', message: 'short' }),
      )

      expect(result).toEqual({
        status: 'invalid',
        fieldErrors: { name: 'required', email: 'invalidEmail', message: 'tooShort' },
        values: { name: '', email: 'nope', message: 'short' },
      })
    })

    it('treats missing fields as empty', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({}, ['name', 'email', 'message']),
      )

      expect(result.fieldErrors).toEqual({
        name: 'required',
        email: 'required',
        message: 'required',
      })
      expect(result.values).toEqual({ name: '', email: '', message: '' })
    })

    it('treats a file upload in a text field as empty', async () => {
      const fd = buildFormData()
      fd.set('name', new Blob(['Somchai']), 'name.txt')

      const result = await submitContactAction(initialState, fd)

      expect(result.fieldErrors).toEqual({ name: 'required' })
    })

    it('echoes the raw values so the form can refill its fields', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ name: '  Somchai  ', email: 'bad email' }),
      )

      expect(result.values).toEqual({
        name: '  Somchai  ',
        email: 'bad email',
        message: 'We need access for our finance team.',
      })
    })

    it('drops NUL and other control characters before storing, keeping line breaks', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({
          name: 'Som\u0000chai',
          email: 'somchai@example.com\u0000',
          message: 'Line one\u0000\u0007\nLine two\twith a tab',
        }),
      )

      expect(result.status).toBe('success')
      expect(mockCreateContactMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Somchai',
          email: 'somchai@example.com',
          message: 'Line one\nLine two\twith a tab',
        }),
      )
      expect(result.values).toEqual({
        name: 'Somchai',
        email: 'somchai@example.com',
        message: 'Line one\nLine two\twith a tab',
      })
    })

    it('does not count control characters toward the message minimum', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ message: 'Hi\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000' }),
      )

      expect(result.fieldErrors).toEqual({ message: 'tooShort' })
      expect(result.values?.message).toBe('Hi')
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
    })

    it.each(['', 'footer'])('returns error (no field errors) for an invalid source %j', async (source) => {
      const result = await submitContactAction(initialState, buildFormData({ source }))

      expect(result.status).toBe('error')
      expect(result.fieldErrors).toBeUndefined()
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
    })

    it('returns error for a missing source', async () => {
      const result = await submitContactAction(initialState, buildFormData({}, ['source']))

      expect(result.status).toBe('error')
    })

    it('shows field errors rather than error when the source is also invalid', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ name: '', source: 'footer' }),
      )

      expect(result.status).toBe('invalid')
      expect(result.fieldErrors).toEqual({ name: 'required' })
    })
  })

  describe('honeypot', () => {
    it('reports success without storing or emailing when the honeypot is filled in', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ dx_hp_7f3: 'Acme Corp' }),
      )

      expect(result).toEqual({
        status: 'success',
        values: {
          name: 'Somchai',
          email: 'somchai@example.com',
          message: 'We need access for our finance team.',
        },
      })
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
      expect(mockAfter).not.toHaveBeenCalled()
      expect(mockSendContactNotification).not.toHaveBeenCalled()
    })

    it('reports success even when the bot also sent invalid fields', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ dx_hp_7f3: 'spam', email: 'nope', message: '' }),
      )

      expect(result.status).toBe('success')
      expect(result.fieldErrors).toBeUndefined()
      expect(mockCreateContactMessage).not.toHaveBeenCalled()
    })

    it('returns the same shape as a real success', async () => {
      const bot = await submitContactAction(initialState, buildFormData({ dx_hp_7f3: 'spam' }))
      const human = await submitContactAction(initialState, buildFormData())

      expect(bot).toEqual(human)
    })

    it('logs the drop without the visitor details', async () => {
      await submitContactAction(initialState, buildFormData({ dx_hp_7f3: 'spam' }))

      expect(console.warn).toHaveBeenCalledTimes(1)
      const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls)
      expect(logged).not.toContain('Somchai')
      expect(logged).not.toContain('somchai@example.com')
    })

    it('a value in the old `company` field name is not a honeypot hit any more', async () => {
      const fd = buildFormData()
      fd.set('company', 'Acme Corp')

      const result = await submitContactAction(initialState, fd)

      expect(result.status).toBe('success')
      expect(mockCreateContactMessage).toHaveBeenCalled()
    })

    it('never echoes the honeypot value', async () => {
      const result = await submitContactAction(initialState, buildFormData({ dx_hp_7f3: 'spam' }))

      expect(JSON.stringify(result)).not.toContain('spam')
    })
  })

  describe('success', () => {
    it('stores the trimmed message with source, IP and user agent', async () => {
      await submitContactAction(
        initialState,
        buildFormData({
          name: '  Somchai ',
          email: ' somchai@example.com ',
          message: '  We need access for our finance team.  ',
          source: 'closing',
        }),
      )

      expect(mockCreateContactMessage).toHaveBeenCalledWith({
        name: 'Somchai',
        email: 'somchai@example.com',
        message: 'We need access for our finance team.',
        source: 'closing',
        ipAddress: '1.2.3.4',
        userAgent: 'TestAgent',
      })
    })

    it('caps the stored user agent (512) and IP (64)', async () => {
      mockHeaders.mockResolvedValue(new Headers({ 'x-forwarded-for': '1'.repeat(100), 'user-agent': 'U'.repeat(2000) }))

      await submitContactAction(initialState, buildFormData())

      const [row] = mockCreateContactMessage.mock.calls[0] as [{ ipAddress: string; userAgent: string }]
      expect(row.ipAddress).toHaveLength(64)
      expect(row.userAgent).toHaveLength(512)
    })

    it('stores null IP and user agent when the headers are absent', async () => {
      mockHeaders.mockResolvedValue(new Headers())

      await submitContactAction(initialState, buildFormData())

      expect(mockCreateContactMessage).toHaveBeenCalledWith(
        expect.objectContaining({ ipAddress: null, userAgent: null }),
      )
    })

    it('returns success with the trimmed values and no field errors', async () => {
      const result = await submitContactAction(
        initialState,
        buildFormData({ name: ' Somchai ' }),
      )

      expect(result).toEqual({
        status: 'success',
        values: {
          name: 'Somchai',
          email: 'somchai@example.com',
          message: 'We need access for our finance team.',
        },
      })
    })

    it('never echoes the IP address', async () => {
      const result = await submitContactAction(initialState, buildFormData())

      expect(JSON.stringify(result)).not.toContain('1.2.3.4')
    })

    it('schedules the email after the response instead of awaiting it', async () => {
      await submitContactAction(initialState, buildFormData({ source: 'closing' }))

      expect(mockAfter).toHaveBeenCalledTimes(1)
      expect(mockSendContactNotification).not.toHaveBeenCalled()

      await runAfterTasks()

      expect(mockSendContactNotification).toHaveBeenCalledWith({
        name: 'Somchai',
        email: 'somchai@example.com',
        message: 'We need access for our finance team.',
        source: 'closing',
      })
    })

    it('ignores the previous state', async () => {
      const prev: ContactState = { status: 'invalid', fieldErrors: { name: 'required' } }

      const result = await submitContactAction(prev, buildFormData())

      expect(result.status).toBe('success')
      expect(result.fieldErrors).toBeUndefined()
    })
  })

  describe('insert failure', () => {
    it('returns error with the sent values and sends no email', async () => {
      mockCreateContactMessage.mockRejectedValue({ message: 'violates check constraint', code: '23514' })

      const result = await submitContactAction(initialState, buildFormData())

      expect(result).toEqual({
        status: 'error',
        values: {
          name: 'Somchai',
          email: 'somchai@example.com',
          message: 'We need access for our finance team.',
        },
      })
      expect(mockAfter).not.toHaveBeenCalled()
      expect(console.error).toHaveBeenCalledWith(
        '[contact] Failed to store message:',
        'violates check constraint',
      )
    })

    it('handles a thrown Error and a non-object rejection', async () => {
      mockCreateContactMessage.mockRejectedValueOnce(new Error('fetch failed'))
      const first = await submitContactAction(initialState, buildFormData())

      mockCreateContactMessage.mockRejectedValueOnce('boom')
      const second = await submitContactAction(initialState, buildFormData())

      expect(first.status).toBe('error')
      expect(second.status).toBe('error')
      expect(console.error).toHaveBeenCalledWith('[contact] Failed to store message:', 'fetch failed')
      expect(console.error).toHaveBeenCalledWith('[contact] Failed to store message:', 'Unknown error')
    })

    it('does not log the visitor name, email or message', async () => {
      mockCreateContactMessage.mockRejectedValue({ message: 'db down' })

      await submitContactAction(initialState, buildFormData())

      const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
      expect(logged).not.toContain('Somchai')
      expect(logged).not.toContain('somchai@example.com')
      expect(logged).not.toContain('finance team')
    })
  })

  describe('email failure', () => {
    it('stays success when the notification rejects', async () => {
      mockSendContactNotification.mockRejectedValue(new Error('Resend down'))

      const result = await submitContactAction(initialState, buildFormData())

      expect(result.status).toBe('success')
      await expect(runAfterTasks()).resolves.toBeUndefined()
    })

    it('sends straight away (and stays success) when after() is unavailable', async () => {
      mockAfter.mockImplementation(() => {
        throw new Error('`after` was called outside a request scope')
      })
      mockSendContactNotification.mockRejectedValue(new Error('Resend down'))

      const result = await submitContactAction(initialState, buildFormData())

      expect(result.status).toBe('success')
      expect(mockSendContactNotification).toHaveBeenCalledTimes(1)
    })
  })
})
