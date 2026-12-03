import { afterEach, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { fetchActiveClaudeRateLimits } from '../providers/claude/claude-active-usage-fetch'
import { RateLimitService } from './rate-limit-service'

const { unavailable } = vi.hoisted(() => ({
  unavailable:
    (provider: ProviderRateLimits['provider']) => async (): Promise<ProviderRateLimits> => ({
      provider,
      session: null,
      weekly: null,
      updatedAt: Date.now(),
      error: null,
      status: 'unavailable'
    })
}))

vi.mock('../providers/claude/claude-active-usage-fetch', () => ({
  fetchActiveClaudeRateLimits: vi.fn()
}))
vi.mock('../providers/codex/codex-fetcher', () => ({
  fetchCodexRateLimits: async () => reading('codex', 21)
}))
vi.mock('../providers/minimax/minimax-fetcher', () => ({
  fetchMiniMaxRateLimits: unavailable('minimax')
}))
vi.mock('../providers/grok/grok-fetcher', () => ({ fetchGrokRateLimits: unavailable('grok') }))
vi.mock('../providers/grok/grok-auth', () => ({
  readGrokAuthSession: () => ({ status: 'missing' })
}))
vi.mock('../providers/antigravity/antigravity-usage-fetcher', () => ({
  fetchAntigravityRateLimits: unavailable('antigravity')
}))
vi.mock('../providers/cursor/cursor-fetcher', () => ({
  fetchCursorRateLimits: unavailable('cursor')
}))
vi.mock('../providers/cursor/cursor-auth', () => ({
  readCursorAuthSession: async () => ({ status: 'missing' })
}))
vi.mock('../providers/muse/muse-usage-fetcher', () => ({
  fetchMuseRateLimits: unavailable('muse')
}))
vi.mock('../providers/copilot/copilot-fetcher', () => ({
  fetchCopilotRateLimits: async () => ({
    configured: false,
    rateLimits: await unavailable('copilot')()
  })
}))

const start = Date.parse('2026-11-22T12:00:00Z')

afterEach(() => {
  vi.useRealTimers()
})

function reading(
  provider: ProviderRateLimits['provider'],
  usedPercent: number
): ProviderRateLimits {
  return {
    provider,
    session: { usedPercent, windowMinutes: 300, resetsAt: null, resetDescription: null },
    weekly: null,
    updatedAt: Date.now(),
    error: null,
    status: 'ok'
  }
}

function claudeFailure(error: string, retryAtMs?: number): ProviderRateLimits {
  return {
    provider: 'claude',
    session: null,
    weekly: null,
    updatedAt: Date.now(),
    error,
    status: 'error',
    ...(retryAtMs === undefined
      ? {}
      : { usageMetadata: { failureKind: 'rate-limited', retryAtMs } })
  }
}

it('starts Claude backoff when a hold expires during full refresh preparation', async () => {
  vi.setSystemTime(start)
  const service = new RateLimitService()
  const claude = vi.mocked(fetchActiveClaudeRateLimits)
  const ready = { kind: 'ready' as const, codexHomePath: null }
  const homePrepared = Promise.withResolvers<typeof ready>()
  const preparingHome = Promise.withResolvers<void>()
  const resolveCodexHome = vi.fn(async () => ready)
  service.setCodexHomePathResolver(resolveCodexHome)

  try {
    claude.mockImplementation(async () => claudeFailure('Initial failure'))
    expect((await service.refresh()).claude?.error).toBe('Initial failure')

    const holdUntil = start + 310_000
    vi.setSystemTime(start + 1_000)
    claude.mockImplementation(async () => claudeFailure('Rate limited', holdUntil))
    expect((await service.refreshIfStale()).claude?.usageMetadata?.retryAtMs).toBe(holdUntil)

    vi.setSystemTime(start + 300_000)
    resolveCodexHome.mockImplementationOnce(() => {
      preparingHome.resolve()
      return homePrepared.promise
    })
    const activation = service.refreshIfStale()
    await preparingHome.promise
    vi.setSystemTime(holdUntil)
    claude.mockImplementation(async () => claudeFailure('Full read failed'))
    homePrepared.resolve(ready)
    expect((await activation).claude?.error).toBe('Full read failed')

    claude.mockImplementation(async () => reading('claude', 72))
    vi.setSystemTime(start + 311_000)
    expect((await service.refreshIfStale()).claude?.error).toBe('Full read failed')

    vi.setSystemTime(start + 429_000)
    expect((await service.refreshIfStale()).claude?.error).toBe('Full read failed')

    vi.setSystemTime(start + 430_000)
    expect((await service.refreshIfStale()).claude?.session?.usedPercent).toBe(72)
  } finally {
    homePrepared.resolve(ready)
    service.stop()
  }
})
