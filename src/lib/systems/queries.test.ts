import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMockSystemDb } from '@/lib/test-utils/mock-factories'

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(),
}))
vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import {
  getEnabledPublicSystems,
  getEnabledSystems,
  getEnabledSystemUrlsAsService,
  getSystemByName,
  getSystems,
  PUBLIC_SYSTEM_SELECT_COLUMNS,
  SYSTEM_SELECT_COLUMNS,
} from '@/lib/systems/queries'

const EXPECTED_SELECT =
  'id, name, url, logo_url, description, status, response_time, display_order, enabled, created_at, updated_at, deleted_at, last_checked_at, category, consecutive_failures, check_interval, timeout_threshold, failure_threshold'
/** Every column but url: what the anon role may read (migration 20261220000001_lock_system_urls) */
const EXPECTED_PUBLIC_SELECT =
  'id, name, logo_url, description, status, response_time, display_order, enabled, created_at, updated_at, deleted_at, last_checked_at, category, consecutive_failures, check_interval, timeout_threshold, failure_threshold'

/** The column names of a select string */
const columnsOf = (select: string) => select.split(',').map((c) => c.trim())

describe('[P0] public (signed-out) select columns', () => {
  it('are every system column except url, and never a wildcard', () => {
    expect(PUBLIC_SYSTEM_SELECT_COLUMNS).toBe(EXPECTED_PUBLIC_SELECT)
    expect(columnsOf(PUBLIC_SYSTEM_SELECT_COLUMNS)).not.toContain('url')
    expect(PUBLIC_SYSTEM_SELECT_COLUMNS).not.toContain('*')
    expect(columnsOf(PUBLIC_SYSTEM_SELECT_COLUMNS)).toEqual(
      columnsOf(SYSTEM_SELECT_COLUMNS).filter((c) => c !== 'url'),
    )
  })
})

describe('getEnabledPublicSystems (signed-out read)', () => {
  const mockSelect = vi.fn()
  const mockEq = vi.fn()
  const mockIs = vi.fn()
  const mockOrder = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    // Even if a backend returned url, the URL-less schema drops it
    mockOrder.mockResolvedValue({
      data: [createMockSystemDb({ name: 'TINEDY', url: 'https://tinedy.dxt-ai.com', display_order: 1 })],
      error: null,
    })
    mockIs.mockReturnValue({ order: mockOrder })
    mockEq.mockReturnValue({ is: mockIs })
    mockSelect.mockReturnValue({ eq: mockEq })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    } as any)
  })

  it('[P0] selects the URL-less columns with the enabled / not-deleted filters, in display order', async () => {
    await getEnabledPublicSystems()
    expect(mockSelect).toHaveBeenCalledTimes(1)
    expect(mockSelect).toHaveBeenCalledWith(EXPECTED_PUBLIC_SELECT)
    expect(columnsOf(mockSelect.mock.calls[0][0])).not.toContain('url')
    expect(mockEq).toHaveBeenCalledWith('enabled', true)
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null)
    expect(mockOrder).toHaveBeenCalledWith('display_order', { ascending: true })
  })

  it('[P0] returns camelCase systems with no url key', async () => {
    const [sys] = await getEnabledPublicSystems()
    expect(sys.name).toBe('TINEDY')
    expect(sys.displayOrder).toBe(1)
    expect(Object.prototype.hasOwnProperty.call(sys, 'url')).toBe(false)
    expect(JSON.stringify(sys)).not.toContain('tinedy.dxt-ai.com')
  })

  it('throws on Supabase error', async () => {
    mockOrder.mockResolvedValue({ data: null, error: { message: 'permission denied for table systems' } })
    await expect(getEnabledPublicSystems()).rejects.toBeTruthy()
  })
})

describe('getEnabledSystemUrlsAsService', () => {
  const mockSelect = vi.fn()
  const mockEq = vi.fn()
  const mockIs = vi.fn()
  const mockFrom = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockIs.mockResolvedValue({ data: [{ url: 'https://a.example' }, { url: 'https://b.example/x' }], error: null })
    mockEq.mockReturnValue({ is: mockIs })
    mockSelect.mockReturnValue({ eq: mockEq })
    mockFrom.mockReturnValue({ select: mockSelect })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    vi.mocked(createServiceClient).mockReturnValue({ from: mockFrom } as any)
  })

  it('[P0] reads only url, with the service-role client (never the visitor cookie client)', async () => {
    expect(await getEnabledSystemUrlsAsService()).toEqual(['https://a.example', 'https://b.example/x'])
    expect(createServiceClient).toHaveBeenCalled()
    expect(createClient).not.toHaveBeenCalled()
    expect(mockFrom).toHaveBeenCalledWith('systems')
    expect(mockSelect).toHaveBeenCalledWith('url')
    expect(mockEq).toHaveBeenCalledWith('enabled', true)
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null)
  })

  it('throws on Supabase error', async () => {
    mockIs.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(getEnabledSystemUrlsAsService()).rejects.toBeTruthy()
  })
})

describe('getEnabledSystems', () => {
  const mockSelect = vi.fn()
  const mockEq = vi.fn()
  const mockIs = vi.fn()
  const mockOrder = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockOrder.mockResolvedValue({
      data: [
        createMockSystemDb({
          name: 'TINEDY',
          url: 'https://tinedy.dxt-ai.com',
          description: 'Task management',
          response_time: 100,
          display_order: 1,
          category: 'dxt_smart_platform',
        }),
        createMockSystemDb({
          id: 'a23bc45d-67ef-8901-b234-5c6d7e8f9012',
          name: 'SCOPELABS',
          url: 'https://scopelabs.dxt-ai.com',
          description: 'Analytics platform',
          status: 'coming_soon',
          display_order: 2,
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
          category: 'dxt_solutions',
        }),
      ],
      error: null,
    })
    mockIs.mockReturnValue({ order: mockOrder })
    mockEq.mockReturnValue({ is: mockIs })
    mockSelect.mockReturnValue({ eq: mockEq })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    } as any)
  })

  it('should query systems with correct filters', async () => {
    await getEnabledSystems()

    expect(mockSelect).toHaveBeenCalledWith(EXPECTED_SELECT)
    expect(mockEq).toHaveBeenCalledWith('enabled', true)
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null)
    expect(mockOrder).toHaveBeenCalledWith('display_order', { ascending: true })
  })

  it('should return enabled systems in camelCase', async () => {
    const result = await getEnabledSystems()

    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({
      id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      name: 'TINEDY',
      url: 'https://tinedy.dxt-ai.com',
      logoUrl: null,
      description: 'Task management',
      status: null,
      responseTime: 100,
      displayOrder: 1,
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
      lastCheckedAt: null,
      category: 'dxt_smart_platform',
      consecutiveFailures: 0,
      checkInterval: null,
      timeoutThreshold: null,
      failureThreshold: null,
    })
    expect(result[1].logoUrl).toBeNull()
    expect(result[1].status).toBe('coming_soon')
    expect(result[1].displayOrder).toBe(2)
  })

  it('should throw on Supabase error', async () => {
    mockOrder.mockResolvedValue({
      data: null,
      error: { message: 'Connection failed' },
    })

    await expect(getEnabledSystems()).rejects.toThrow()
  })

  it('should return empty array when no systems exist', async () => {
    mockOrder.mockResolvedValue({ data: [], error: null })

    const result = await getEnabledSystems()
    expect(result).toEqual([])
  })
})

describe('getSystemByName', () => {
  const mockSelect = vi.fn()
  const mockEqName = vi.fn()
  const mockEqEnabled = vi.fn()
  const mockIs = vi.fn()
  const mockMaybeSingle = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockMaybeSingle.mockResolvedValue({
      data: createMockSystemDb({
        name: 'VOCA',
        url: 'https://voca.dxt-ai.com',
        description: 'AI-powered vocabulary learning',
        status: 'coming_soon',
        response_time: 150,
        display_order: 2,
        category: 'dxt_solutions',
      }),
      error: null,
    })
    mockIs.mockReturnValue({ maybeSingle: mockMaybeSingle })
    mockEqEnabled.mockReturnValue({ is: mockIs })
    mockEqName.mockReturnValue({ eq: mockEqEnabled })
    mockSelect.mockReturnValue({ eq: mockEqName })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    } as any)
  })

  it('[P0] should query by name with correct filters, without url (/coming-soon runs signed out)', async () => {
    await getSystemByName('VOCA')

    expect(mockSelect).toHaveBeenCalledWith(EXPECTED_PUBLIC_SELECT)
    expect(columnsOf(mockSelect.mock.calls[0][0])).not.toContain('url')
    expect(mockEqName).toHaveBeenCalledWith('name', 'VOCA')
    expect(mockEqEnabled).toHaveBeenCalledWith('enabled', true)
    expect(mockIs).toHaveBeenCalledWith('deleted_at', null)
  })

  it('should return system in camelCase when found (no url key)', async () => {
    const result = await getSystemByName('VOCA')

    expect(result).toEqual({
      id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      name: 'VOCA',
      logoUrl: null,
      description: 'AI-powered vocabulary learning',
      status: 'coming_soon',
      responseTime: 150,
      displayOrder: 2,
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
      lastCheckedAt: null,
      category: 'dxt_solutions',
      consecutiveFailures: 0,
      checkInterval: null,
      timeoutThreshold: null,
      failureThreshold: null,
    })
  })

  it('should return null when system not found', async () => {
    mockMaybeSingle.mockResolvedValue({ data: null, error: null })

    const result = await getSystemByName('NONEXISTENT')
    expect(result).toBeNull()
  })

  it('should throw on Supabase error', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: null,
      error: { message: 'Connection failed' },
    })

    await expect(getSystemByName('VOCA')).rejects.toThrow()
  })
})

describe('getSystems', () => {
  const mockSelect = vi.fn()
  const mockOrder = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    mockOrder.mockResolvedValue({
      data: [
        createMockSystemDb({
          name: 'System 1',
          url: 'https://sys1.com',
          description: 'Desc 1',
          status: 'operational',
          response_time: 100,
          category: 'dxt_smart_platform',
        }),
        createMockSystemDb({
          id: 'a23bc45d-67ef-8901-b234-5c6d7e8f9012',
          name: 'System 2',
          url: 'https://sys2.com',
          logo_url: 'https://logo.com/img.png',
          display_order: 1,
          enabled: false,
          created_at: '2026-01-02T00:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
        }),
      ],
      error: null,
    })
    mockSelect.mockReturnValue({ order: mockOrder })
    vi.mocked(createClient).mockResolvedValue({
      from: vi.fn().mockReturnValue({ select: mockSelect }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Supabase client mock requires partial type
    } as any)
  })

  it('should query all systems ordered by display_order', async () => {
    await getSystems()

    expect(mockSelect).toHaveBeenCalledWith(EXPECTED_SELECT)
    expect(mockOrder).toHaveBeenCalledWith('display_order', { ascending: true })
  })

  it('should return all systems including disabled', async () => {
    const result = await getSystems()

    expect(result).toHaveLength(2)
    expect(result[0].enabled).toBe(true)
    expect(result[1].enabled).toBe(false)
  })

  it('should transform snake_case to camelCase', async () => {
    const result = await getSystems()

    expect(result[0]).toEqual({
      id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
      name: 'System 1',
      url: 'https://sys1.com',
      logoUrl: null,
      description: 'Desc 1',
      status: 'operational',
      responseTime: 100,
      displayOrder: 0,
      enabled: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      deletedAt: null,
      lastCheckedAt: null,
      category: 'dxt_smart_platform',
      consecutiveFailures: 0,
      checkInterval: null,
      timeoutThreshold: null,
      failureThreshold: null,
    })
    expect(result[1]).toEqual({
      id: 'a23bc45d-67ef-8901-b234-5c6d7e8f9012',
      name: 'System 2',
      url: 'https://sys2.com',
      logoUrl: 'https://logo.com/img.png',
      description: null,
      status: null,
      responseTime: null,
      displayOrder: 1,
      enabled: false,
      createdAt: '2026-01-02T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
      deletedAt: null,
      lastCheckedAt: null,
      category: null,
      consecutiveFailures: 0,
      checkInterval: null,
      timeoutThreshold: null,
      failureThreshold: null,
    })
  })

  it('should return empty array when no systems', async () => {
    mockOrder.mockResolvedValue({ data: [], error: null })

    const result = await getSystems()
    expect(result).toEqual([])
  })

  it('should throw on Supabase error', async () => {
    mockOrder.mockResolvedValue({
      data: null,
      error: { message: 'Connection failed' },
    })

    await expect(getSystems()).rejects.toThrow()
  })
})
