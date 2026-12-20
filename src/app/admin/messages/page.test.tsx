import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockAuth } from '@/lib/test-utils/mock-factories'

const mockRequireAuth = vi.fn()

vi.mock('@/lib/auth/guard', () => ({
  requireAuth: (role: string) => mockRequireAuth(role),
}))

vi.mock('./_components/ContactMessagesTable', () => ({
  default: function ContactMessagesTable() {
    return null
  },
}))

import MessagesPage, { metadata } from './page'
import ContactMessagesTable from './_components/ContactMessagesTable'
import { findByType } from '@/lib/test-utils/jsx-helpers'

type El = { type: unknown; props: Record<string, unknown> }

function findComponent(node: unknown, component: unknown): El | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findComponent(child, component)
      if (found) return found
    }
    return null
  }
  const el = node as El
  if (el.type === component) return el
  return findComponent(el.props?.children, component)
}

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRequireAuth.mockResolvedValue(createMockAuth())
  })

  it('requires the admin role', async () => {
    await MessagesPage()

    expect(mockRequireAuth).toHaveBeenCalledWith('admin')
  })

  it('does not render when the auth guard rejects', async () => {
    mockRequireAuth.mockRejectedValue(new Error('NEXT_REDIRECT'))

    await expect(MessagesPage()).rejects.toThrow('NEXT_REDIRECT')
  })

  it('renders the heading and the messages table', async () => {
    const tree = await MessagesPage()

    const heading = findByType(tree, 'h1') as El
    expect(heading.props.children).toBe('Messages')
    expect(findComponent(tree, ContactMessagesTable)).not.toBeNull()
  })

  it('exports the page metadata', () => {
    expect(metadata).toEqual({ title: 'Messages | Admin | zyncdata' })
  })
})
