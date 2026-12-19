/**
 * D3: Shared mock factories for test data.
 *
 * Single source of truth for mock objects. When a schema changes
 * (new column, renamed field), update ONLY here instead of 10+ test files.
 */

import type { System } from '@/lib/validations/system'
import type { HealthCheck, HealthDashboardData, SystemHealthSummary } from '@/lib/validations/health'
import type { User } from '@supabase/supabase-js'
import type { AuthResult } from '@/lib/auth/guard'
import {
  HERO_COPY_DEFAULTS,
  PILLARS_COPY_DEFAULTS,
  SYSTEMS_COPY_DEFAULTS,
  CONTACT_CONTENT_DEFAULTS,
  FOOTER_COPY_DEFAULTS,
  type HeroContent,
  type PillarItem,
  type PillarsContent,
  type SystemsContent,
  type ContactContent,
  type FooterContent,
  type ThemeContent,
} from '@/lib/validations/content'
import type { LandingPageContent } from '@/lib/content/queries'
import type { CmsUser, LoginEvent } from '@/lib/validations/user'
import type { ContactMessage } from '@/lib/validations/contact'

// ── System (camelCase — app shape) ──────────────────────────────────

const SYSTEM_DEFAULTS: System = {
  id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  name: 'Test System',
  url: 'https://example.com',
  logoUrl: null,
  description: null,
  status: null,
  responseTime: null,
  displayOrder: 0,
  enabled: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  deletedAt: null,
  lastCheckedAt: null,
  category: null,
  consecutiveFailures: 0,
  checkInterval: null,
  timeoutThreshold: null,
  failureThreshold: null,
}

export function createMockSystem(overrides?: Partial<System>): System {
  return { ...SYSTEM_DEFAULTS, ...overrides }
}

export function createMockSystemList(count: number, overrides?: Partial<System>): System[] {
  return Array.from({ length: count }, (_, i) =>
    createMockSystem({
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`,
      name: `System ${i + 1}`,
      url: `https://system-${i + 1}.example.com`,
      displayOrder: i,
      ...overrides,
    }),
  )
}

// ── System DB (snake_case — Supabase row shape) ─────────────────────

/** Snake_case shape matching raw Supabase `systems` table rows. */
export type SystemDb = {
  id: string
  name: string
  url: string
  logo_url: string | null
  description: string | null
  status: string | null
  response_time: number | null
  display_order: number
  enabled: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
  last_checked_at: string | null
  category: string | null
  consecutive_failures: number
  check_interval: number | null
  timeout_threshold: number | null
  failure_threshold: number | null
}

const SYSTEM_DB_DEFAULTS: SystemDb = {
  id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  name: 'Test System',
  url: 'https://example.com',
  logo_url: null,
  description: null,
  status: null,
  response_time: null,
  display_order: 0,
  enabled: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  deleted_at: null,
  last_checked_at: null,
  category: null,
  consecutive_failures: 0,
  check_interval: null,
  timeout_threshold: null,
  failure_threshold: null,
}

export function createMockSystemDb(overrides?: Partial<SystemDb>): SystemDb {
  return { ...SYSTEM_DB_DEFAULTS, ...overrides }
}

export function createMockSystemDbList(count: number, overrides?: Partial<SystemDb>): SystemDb[] {
  return Array.from({ length: count }, (_, i) =>
    createMockSystemDb({
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`,
      name: `System ${i + 1}`,
      url: `https://system-${i + 1}.example.com`,
      display_order: i,
      ...overrides,
    }),
  )
}

// ── Health Check ───────────────────────────────────────────────────

const HEALTH_CHECK_DEFAULTS: HealthCheck = {
  id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  systemId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  status: 'success',
  responseTime: 150,
  errorMessage: null,
  checkedAt: '2026-01-01T00:00:00Z',
}

export function createMockHealthCheck(overrides?: Partial<HealthCheck>): HealthCheck {
  return { ...HEALTH_CHECK_DEFAULTS, ...overrides }
}

export function createMockHealthCheckList(count: number, overrides?: Partial<HealthCheck>): HealthCheck[] {
  return Array.from({ length: count }, (_, i) =>
    createMockHealthCheck({
      id: `00000000-0000-4000-b000-${String(i + 1).padStart(12, '0')}`,
      checkedAt: new Date(Date.now() - i * 300_000).toISOString(),
      ...overrides,
    }),
  )
}

// ── Health Dashboard ──────────────────────────────────────────────

const SYSTEM_HEALTH_DEFAULTS: SystemHealthSummary = {
  id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
  name: 'Test System',
  url: 'https://example.com',
  status: 'online',
  responseTime: 150,
  lastCheckedAt: '2026-01-01T00:00:00Z',
  consecutiveFailures: 0,
  category: null,
  enabled: true,
  checkInterval: null,
  timeoutThreshold: null,
  failureThreshold: null,
}

export function createMockSystemHealth(overrides?: Partial<SystemHealthSummary>): SystemHealthSummary {
  return { ...SYSTEM_HEALTH_DEFAULTS, ...overrides }
}

export function createMockSystemHealthList(count: number, overrides?: Partial<SystemHealthSummary>): SystemHealthSummary[] {
  return Array.from({ length: count }, (_, i) =>
    createMockSystemHealth({
      id: `00000000-0000-4000-c000-${String(i + 1).padStart(12, '0')}`,
      name: `System ${i + 1}`,
      url: `https://system-${i + 1}.example.com`,
      responseTime: 100 + i * 50,
      ...overrides,
    }),
  )
}

export function createMockHealthDashboard(overrides?: Partial<HealthDashboardData>): HealthDashboardData {
  const systems = overrides?.systems ?? createMockSystemHealthList(3)
  const onlineCount = systems.filter((s) => s.status === 'online').length
  const offlineCount = systems.filter((s) => s.status === 'offline').length
  const responseTimes = systems.map((s) => s.responseTime).filter((rt): rt is number => rt !== null)
  const avgResponseTime =
    responseTimes.length > 0
      ? Math.round(responseTimes.reduce((sum, rt) => sum + rt, 0) / responseTimes.length)
      : null

  return {
    systems,
    summary: {
      total: systems.length,
      online: onlineCount,
      offline: offlineCount,
      unknown: systems.length - onlineCount - offlineCount,
      avgResponseTime,
    },
    lastUpdated: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

// ── CMS User ─────────────────────────────────────────────────────────

const CMS_USER_DEFAULTS: CmsUser = {
  id: 'user-001',
  email: 'test@dxt.com',
  role: 'admin',
  isConfirmed: true,
  isActive: true,
  deletedAt: null,
  lastSignInAt: '2026-02-14T10:00:00Z',
  createdAt: '2026-01-01T00:00:00Z',
}

export function createMockCmsUser(overrides?: Partial<CmsUser>): CmsUser {
  return { ...CMS_USER_DEFAULTS, ...overrides }
}

export function createMockCmsUserList(count: number, overrides?: Partial<CmsUser>): CmsUser[] {
  return Array.from({ length: count }, (_, i) =>
    createMockCmsUser({
      id: `user-${String(i + 1).padStart(3, '0')}`,
      email: `user${i + 1}@dxt.com`,
      ...overrides,
    }),
  )
}

// ── Login Event ─────────────────────────────────────────────────────

const LOGIN_EVENT_DEFAULTS: LoginEvent = {
  id: 'evt-001',
  userId: 'user-001',
  email: 'test@dxt.com',
  eventType: 'login_success',
  ipAddress: '127.0.0.1',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  metadata: {},
  createdAt: '2026-02-15T10:00:00Z',
}

export function createMockLoginEvent(overrides?: Partial<LoginEvent>): LoginEvent {
  return { ...LOGIN_EVENT_DEFAULTS, ...overrides }
}

export function createMockLoginEventList(count: number, overrides?: Partial<LoginEvent>): LoginEvent[] {
  return Array.from({ length: count }, (_, i) =>
    createMockLoginEvent({
      id: `evt-${String(i + 1).padStart(3, '0')}`,
      createdAt: new Date(Date.now() - i * 3600_000).toISOString(),
      ...overrides,
    }),
  )
}

// ── Contact Message ─────────────────────────────────────────────────

const CONTACT_MESSAGE_DEFAULTS: ContactMessage = {
  id: 'c0a8012e-7f3b-4c5d-9e6f-1a2b3c4d5e6f',
  name: 'Somchai Jaidee',
  email: 'somchai@example.com',
  message: 'Hello, I would like to learn more about your platform.',
  source: 'hero',
  status: 'new',
  createdAt: '2026-12-19T08:00:00+00:00',
  updatedAt: '2026-12-19T08:00:00+00:00',
}

export function createMockContactMessage(overrides?: Partial<ContactMessage>): ContactMessage {
  return { ...CONTACT_MESSAGE_DEFAULTS, ...overrides }
}

export function createMockContactMessageList(
  count: number,
  overrides?: Partial<ContactMessage>,
): ContactMessage[] {
  return Array.from({ length: count }, (_, i) =>
    createMockContactMessage({
      id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`,
      name: `Sender ${i + 1}`,
      email: `sender${i + 1}@example.com`,
      ...overrides,
    }),
  )
}

/** Database row shape (snake_case) as selected by the inbox queries */
export type ContactMessageDb = {
  id: string
  name: string
  email: string
  message: string
  source: string
  status: string
  created_at: string
  updated_at: string
}

export function createMockContactMessageDb(overrides?: Partial<ContactMessageDb>): ContactMessageDb {
  const m = CONTACT_MESSAGE_DEFAULTS
  return {
    id: m.id,
    name: m.name,
    email: m.email,
    message: m.message,
    source: m.source,
    status: m.status,
    created_at: m.createdAt,
    updated_at: m.updatedAt,
    ...overrides,
  }
}

// ── Auth ────────────────────────────────────────────────────────────

export function createMockAuth(overrides?: Partial<AuthResult>): AuthResult {
  return {
    user: { id: 'user-123', email: 'admin@example.com' } as User,
    role: 'admin',
    ...overrides,
  }
}

// ── Content ────────────────────────────────────────────────────────

// New landing copy fields default to the approved design copy (the same
// values the content schemas fall back to). structuredClone keeps nested
// groups independent between tests.

const HERO_DEFAULTS: HeroContent = {
  title: 'Test Title',
  subtitle: 'Test Subtitle',
  description: '<p>Test description</p>',
  ...HERO_COPY_DEFAULTS,
}

export function createMockHeroContent(overrides?: Partial<HeroContent>): HeroContent {
  return { ...structuredClone(HERO_DEFAULTS), ...overrides }
}

const PILLAR_ITEM_DEFAULTS: PillarItem = {
  title: 'Test Pillar',
  description: 'Test pillar description',
  url: 'https://example.com',
  icon: 'Shield',
  category: null,
  linkLabel: '',
}

export function createMockPillarItem(overrides?: Partial<PillarItem>): PillarItem {
  return { ...PILLAR_ITEM_DEFAULTS, ...overrides }
}

const PILLARS_DEFAULTS: PillarsContent = {
  heading: 'Our Pillars',
  items: [PILLAR_ITEM_DEFAULTS],
  ...PILLARS_COPY_DEFAULTS,
}

export function createMockPillarsContent(overrides?: Partial<PillarsContent>): PillarsContent {
  return { ...structuredClone(PILLARS_DEFAULTS), ...overrides }
}

const SYSTEMS_CONTENT_DEFAULTS: SystemsContent = {
  ...SYSTEMS_COPY_DEFAULTS,
  heading: 'Our Systems',
  subtitle: 'Monitoring & management',
}

export function createMockSystemsContent(overrides?: Partial<SystemsContent>): SystemsContent {
  return { ...structuredClone(SYSTEMS_CONTENT_DEFAULTS), ...overrides }
}

export function createMockContactContent(overrides?: Partial<ContactContent>): ContactContent {
  return { ...structuredClone(CONTACT_CONTENT_DEFAULTS), ...overrides }
}

const FOOTER_DEFAULTS: FooterContent = {
  copyright: '2026 zyncdata. All rights reserved.',
  contactEmail: 'contact@example.com',
  links: [{ label: 'Privacy', url: '/privacy' }],
  ...FOOTER_COPY_DEFAULTS,
}

export function createMockFooterContent(overrides?: Partial<FooterContent>): FooterContent {
  return { ...structuredClone(FOOTER_DEFAULTS), ...overrides }
}

// ── Theme ────────────────────────────────────────────────────────

const THEME_DEFAULTS: ThemeContent = {
  colorScheme: 'dxt-default',
  font: 'nunito',
  logoUrl: null,
  faviconUrl: null,
}

export function createMockThemeContent(overrides?: Partial<ThemeContent>): ThemeContent {
  return { ...THEME_DEFAULTS, ...overrides }
}

export function createMockLandingPageContent(overrides?: Partial<LandingPageContent>): LandingPageContent {
  return {
    hero: createMockHeroContent(),
    pillars: createMockPillarsContent(),
    systems: createMockSystemsContent(),
    contact: createMockContactContent(),
    footer: createMockFooterContent(),
    theme: createMockThemeContent(),
    ...overrides,
  }
}
