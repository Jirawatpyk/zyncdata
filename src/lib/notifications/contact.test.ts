import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'

vi.mock('server-only', () => ({}))

const mockSend = vi.fn()
vi.mock('resend', () => ({
  Resend: class MockResend {
    emails = { send: mockSend }
  },
}))

const mockFrom = vi.fn()
const mockMaybeSingle = vi.fn()
const mockSupabaseClient = { from: mockFrom }
const mockCreateServiceClient = vi.fn(() => mockSupabaseClient)

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: () => mockCreateServiceClient(),
}))

import {
  sendContactNotification,
  buildContactSubject,
  buildContactHtml,
  buildContactText,
  type ContactNotificationPayload,
} from './contact'

const payload: ContactNotificationPayload = {
  name: 'Somchai',
  email: 'somchai@example.com',
  message: 'We need access for our finance team.',
  source: 'hero',
}

function setRecipients(emails: string[] | null, error: { message: string } | null = null) {
  mockMaybeSingle.mockResolvedValue({
    data: emails === null ? null : { notification_emails: emails },
    error,
  })
}

describe('sendContactNotification', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, RESEND_API_KEY: 're_test_key' }
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({
        limit: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
      }),
    })
    setRecipients(['admin@dxt.com', 'ops@dxt.com'])
    mockSend.mockResolvedValue({ data: { id: 'email-1' }, error: null })
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  it('sends to every notification email with Reply-To set to the sender', async () => {
    await sendContactNotification(payload)

    expect(mockFrom).toHaveBeenCalledWith('notification_settings')
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'onboarding@resend.dev',
        to: ['admin@dxt.com', 'ops@dxt.com'],
        replyTo: 'somchai@example.com',
        subject: '[Contact] New message from Somchai',
        html: expect.stringContaining('We need access for our finance team.'),
        text: expect.stringContaining('We need access for our finance team.'),
      }),
    )
  })

  it('uses the client passed in instead of creating one', async () => {
    await sendContactNotification(payload, mockSupabaseClient as never)

    expect(mockCreateServiceClient).not.toHaveBeenCalled()
    expect(mockSend).toHaveBeenCalled()
  })

  it('skips without touching the database when RESEND_API_KEY is unset', async () => {
    delete process.env.RESEND_API_KEY

    await sendContactNotification(payload)

    expect(mockCreateServiceClient).not.toHaveBeenCalled()
    expect(mockFrom).not.toHaveBeenCalled()
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('skips when there are no recipients', async () => {
    setRecipients([])

    await sendContactNotification(payload)

    expect(mockSend).not.toHaveBeenCalled()
  })

  it('skips when there is no settings row', async () => {
    setRecipients(null)

    await sendContactNotification(payload)

    expect(mockSend).not.toHaveBeenCalled()
  })

  it('skips when the settings query fails', async () => {
    setRecipients(null, { message: 'db down' })

    await sendContactNotification(payload)

    expect(mockSend).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalled()
  })

  it('resolves (does not throw) when Resend returns an error', async () => {
    mockSend.mockResolvedValue({ data: null, error: { message: 'rate limited' } })

    await expect(sendContactNotification(payload)).resolves.toBeUndefined()
    expect(console.error).toHaveBeenCalledWith(
      '[notifications] Contact notification failed:',
      'rate limited',
    )
  })

  it('resolves (does not throw) when Resend throws', async () => {
    mockSend.mockRejectedValue(new Error('network down'))

    await expect(sendContactNotification(payload)).resolves.toBeUndefined()
    expect(console.error).toHaveBeenCalledWith(
      '[notifications] Contact notification failed:',
      'network down',
    )
  })

  it('resolves (does not throw) when the settings query rejects', async () => {
    mockMaybeSingle.mockRejectedValue(new Error('socket hang up'))

    await expect(sendContactNotification(payload)).resolves.toBeUndefined()
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('never logs the sender name, email or message', async () => {
    mockSend.mockRejectedValue(new Error('network down'))
    await sendContactNotification(payload)
    mockSend.mockResolvedValue({ data: { id: 'email-2' }, error: null })
    await sendContactNotification(payload)

    const logged = JSON.stringify([
      ...vi.mocked(console.info).mock.calls,
      ...vi.mocked(console.error).mock.calls,
    ])
    expect(logged).not.toContain(payload.name)
    expect(logged).not.toContain(payload.email)
    expect(logged).not.toContain(payload.message)
  })
})

describe('buildContactSubject', () => {
  it('strips CR/LF so the name cannot inject headers', () => {
    const subject = buildContactSubject('x\r\nBcc: evil@example.com')

    expect(subject).not.toMatch(/[\r\n]/)
    expect(subject).toBe('[Contact] New message from x Bcc: evil@example.com')
  })

  it('strips other control characters and collapses whitespace', () => {
    expect(buildContactSubject('  Som\tchai\u0000  Dee  ')).toBe(
      '[Contact] New message from Som chai Dee',
    )
  })

  it('caps a long name', () => {
    const subject = buildContactSubject('a'.repeat(100))
    const name = subject.replace('[Contact] New message from ', '')

    expect(name).toHaveLength(60)
    expect(name.endsWith('…')).toBe(true)
  })

  it('falls back when the name is only control characters', () => {
    expect(buildContactSubject('\r\n')).toBe('[Contact] New message')
  })
})

describe('buildContactHtml', () => {
  it('escapes every user field', () => {
    const html = buildContactHtml({
      name: '<script>alert(1)</script>',
      email: '"a"@example.com',
      message: '<img src=x onerror=alert(1)> & \'quoted\'',
      source: 'closing',
    })

    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('&quot;a&quot;@example.com')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &#39;quoted&#39;')
  })

  it('turns message line breaks into <br> after escaping', () => {
    const html = buildContactHtml({ ...payload, message: 'Line one\nLine <two>\r\nLine three' })

    expect(html).toContain('Line one<br>Line &lt;two&gt;<br>Line three')
  })

  it('names the form the message came from', () => {
    expect(buildContactHtml({ ...payload, source: 'hero' })).toContain('Hero form')
    expect(buildContactHtml({ ...payload, source: 'closing' })).toContain('Closing form')
  })

  it('links to the admin inbox', () => {
    expect(buildContactHtml(payload)).toContain('/admin/messages')
  })
})

describe('buildContactText', () => {
  it('includes every field as plain text', () => {
    const text = buildContactText({ ...payload, source: 'closing' })

    expect(text).toContain('Name: Somchai')
    expect(text).toContain('Email: somchai@example.com')
    expect(text).toContain('Sent from: Closing form')
    expect(text).toContain('We need access for our finance team.')
  })
})
