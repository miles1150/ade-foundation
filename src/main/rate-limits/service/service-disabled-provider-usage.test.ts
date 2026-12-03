import { fetchInactiveClaudeAccountUsage } from '../providers/claude/claude-managed-account-usage'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { DEFAULT_STATUS_BAR_ITEMS } from '../../../shared/status-bar/status-bar-defaults'
import type { StatusBarItem } from '../../../shared/ui-chrome/ui-chrome-types'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import { resolveProviderUsagePolicy } from '../../providers/accounts/provider-usage-policy'
import { fetchActiveClaudeRateLimits } from '../providers/claude/claude-active-usage-fetch'
import { fetchAntigravityRateLimits } from '../providers/antigravity/antigravity-usage-fetcher'
import { fetchCodexRateLimits } from '../providers/codex/codex-fetcher'
import { RateLimitService } from './rate-limit-service'

const { okReading } = vi.hoisted(() => ({
  okReading: (provider: ProviderRateLimits['provider'], usedPercent = 25): ProviderRateLimits => ({
    provider,
    session: { usedPercent, windowMinutes: 300, resetsAt: null, resetDescription: null },
    weekly: null,
    updatedAt: Date.now(),
    error: null,
    status: 'ok'
  })
}))

vi.mock('../providers/claude/claude-active-usage-fetch', () => ({
  fetchActiveClaudeRateLimits: vi.fn()
}))
vi.mock('../providers/antigravity/antigravity-usage-fetcher', () => ({
  fetchAntigravityRateLimits: vi.fn()
}))
vi.mock('../providers/claude/claude-managed-account-usage', () => ({
  fetchInactiveClaudeAccountUsage: vi.fn()
}))
vi.mock('../providers/codex/codex-fetcher', () => ({
  fetchCodexRateLimits: vi.fn()
}))
vi.mock('../providers/minimax/minimax-fetcher', () => ({
  fetchMiniMaxRateLimits: vi.fn()
}))
vi.mock('../providers/grok/grok-fetcher', () => ({
  fetchGrokRateLimits: vi.fn()
}))
vi.mock('../providers/grok/grok-auth', () => ({
  readGrokAuthSession: vi.fn(() => ({ status: 'missing' as const }))
}))
vi.mock('../providers/cursor/cursor-fetcher', () => ({
  fetchCursorRateLimits: vi.fn()
}))
vi.mock('../providers/cursor/cursor-auth', () => ({
  readCursorAuthSession: vi.fn(async () => ({ status: 'missing' as const }))
}))
vi.mock('../providers/muse/muse-usage-fetcher', () => ({
  fetchMuseRateLimits: vi.fn()
}))
vi.mock('../providers/copilot/copilot-fetcher', () => ({
  fetchCopilotRateLimits: vi.fn()
}))

type PolicyHarnessState = {
  disabledTuiAgents: TuiAgent[]
  statusBarVisible?: boolean
  statusBarItems?: StatusBarItem[]
  claudeManagedAccounts?: { id: string }[]
  codexManagedAccounts?: { id: string }[]
}

function wirePolicy(service: RateLimitService, state: PolicyHarnessState) {
  service.setProviderUsagePolicyResolver((provider, context) =>
    resolveProviderUsagePolicy(
      provider,
      {
        disabledTuiAgents: state.disabledTuiAgents,
        claudeManagedAccounts: state.claudeManagedAccounts ?? [],
        codexManagedAccounts: state.codexManagedAccounts ?? []
      },
      {
        statusBarVisible: state.statusBarVisible ?? true,
        statusBarItems: state.statusBarItems ?? DEFAULT_STATUS_BAR_ITEMS
      },
      context
    )
  )
}

describe('RateLimitService disabled and hidden provider usage gating', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-22T12:00:00Z'))
    vi.mocked(fetchActiveClaudeRateLimits).mockReset().mockResolvedValue(okReading('claude', 11))
    vi.mocked(fetchAntigravityRateLimits)
      .mockReset()
      .mockResolvedValue(okReading('antigravity', 15))
    vi.mocked(fetchInactiveClaudeAccountUsage)
      .mockReset()
      .mockResolvedValue(okReading('claude', 12))
    vi.mocked(fetchCodexRateLimits).mockReset().mockResolvedValue(okReading('codex', 22))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('aborts inactive Codex probes on disable and skips fetchers disabled during preparation', async () => {
    const service = new RateLimitService()
    const policyState: PolicyHarnessState = {
      disabledTuiAgents: [],
      statusBarVisible: true,
      statusBarItems: [...DEFAULT_STATUS_BAR_ITEMS]
    }
    const authGate = Promise.withResolvers<{
      envPatch: Record<string, string>
      provenance: string
      configDir: string
    }>()
    service.setClaudeAuthPreparationResolver(() => authGate.promise)
    wirePolicy(service, policyState)

    try {
      // Disable Claude while auth preparation is still awaiting: fetcher must never start.
      const pendingRefresh = service.refresh()
      await vi.advanceTimersByTimeAsync(0)
      policyState.disabledTuiAgents = ['claude', 'claude-agent-teams']
      service.reconcileProviderUsage()
      authGate.resolve({ envPatch: {}, provenance: 'system', configDir: '/claude' })
      const refreshed = await pendingRefresh
      expect(refreshed.claude?.status).toBe('unavailable')
      expect(fetchActiveClaudeRateLimits).not.toHaveBeenCalled()

      // Disabling Codex mid-flight during inactive account preview aborts its signal.
      const inactiveStarted = Promise.withResolvers<AbortSignal | undefined>()
      const inactiveHold = Promise.withResolvers<ProviderRateLimits>()
      vi.mocked(fetchCodexRateLimits).mockImplementationOnce((options) => {
        inactiveStarted.resolve(options?.signal)
        return inactiveHold.promise
      })
      service.setInactiveCodexAccountsResolver(() => [
        { id: 'codex-2', resolveHome: () => ({ kind: 'ready', managedHomePath: '/codex-2' }) }
      ])
      const pendingInactive = service.fetchInactiveCodexAccountsOnOpen()
      const inactiveSignal = await inactiveStarted.promise
      policyState.disabledTuiAgents = ['claude', 'claude-agent-teams', 'codex']
      service.reconcileProviderUsage()
      expect(inactiveSignal?.aborted).toBe(true)
      inactiveHold.resolve(okReading('codex', 40))
      await pendingInactive
    } finally {
      service.stop()
    }
  })

  it('keeps Claude usage enabled while claude-agent-teams is enabled and disables it only when both are disabled', async () => {
    const service = new RateLimitService()
    const policyState: PolicyHarnessState = {
      disabledTuiAgents: ['claude'],
      statusBarVisible: false
    }
    wirePolicy(service, policyState)

    try {
      const enabledByTeams = await service.refreshIfStale()
      expect(enabledByTeams.claude?.session?.usedPercent).toBe(11)
      expect(fetchActiveClaudeRateLimits).toHaveBeenCalledTimes(1)

      vi.mocked(fetchActiveClaudeRateLimits).mockClear()
      policyState.disabledTuiAgents = ['claude', 'claude-agent-teams']
      service.reconcileProviderUsage()
      const bothDisabled = await service.refresh()
      expect(bothDisabled.claude?.status).toBe('unavailable')
      expect(fetchActiveClaudeRateLimits).not.toHaveBeenCalled()
    } finally {
      service.stop()
    }
  })

  it('enables Antigravity usage by default and respects disabled/hidden policy', async () => {
    const service = new RateLimitService()
    const policyState: PolicyHarnessState = {
      disabledTuiAgents: [],
      statusBarVisible: true,
      statusBarItems: [...DEFAULT_STATUS_BAR_ITEMS]
    }
    wirePolicy(service, policyState)

    try {
      await service.refresh()
      await vi.waitFor(async () => {
        expect((await service.getState()).antigravity?.session?.usedPercent).toBe(15)
      })
      expect(fetchAntigravityRateLimits).toHaveBeenCalledTimes(1)

      vi.mocked(fetchAntigravityRateLimits).mockClear()
      policyState.statusBarItems = DEFAULT_STATUS_BAR_ITEMS.filter((item) => item !== 'antigravity')
      service.reconcileProviderUsage()
      const hidden = await service.refresh()
      expect(hidden.antigravity?.status).toBe('unavailable')
      expect(fetchAntigravityRateLimits).not.toHaveBeenCalled()

      // Paired/remote viewers must not override an explicitly hidden Antigravity status bar item.
      const releaseHiddenViewer = service.addUsageViewer()
      try {
        const watchedHidden = await service.refreshIfStale()
        expect(watchedHidden.antigravity?.status).toBe('unavailable')
        expect(fetchAntigravityRateLimits).not.toHaveBeenCalled()

        const refreshedHidden = await service.refresh()
        expect(refreshedHidden.antigravity?.status).toBe('unavailable')
        expect(fetchAntigravityRateLimits).not.toHaveBeenCalled()
      } finally {
        releaseHiddenViewer()
      }

      const explicit = await service.refreshAntigravity()
      expect(explicit.antigravity?.session?.usedPercent).toBe(15)
      expect(fetchAntigravityRateLimits).toHaveBeenCalledTimes(1)

      // With the Antigravity item still enabled, hiding the local status bar stops local polls
      // while still serving paired/remote viewers.
      vi.mocked(fetchAntigravityRateLimits).mockClear()
      policyState.statusBarItems = [...DEFAULT_STATUS_BAR_ITEMS]
      policyState.statusBarVisible = false
      service.reconcileProviderUsage()
      const localBarHidden = await service.refresh()
      expect(localBarHidden.antigravity?.status).toBe('unavailable')
      expect(fetchAntigravityRateLimits).not.toHaveBeenCalled()

      const releaseVisibleViewer = service.addUsageViewer()
      try {
        // Past MIN_REFETCH_MS, a paired viewer refreshes Antigravity even when the local bar is hidden.
        vi.advanceTimersByTime(5 * 60 * 1000)
        await service.refreshIfStale()
        await vi.waitFor(async () => {
          expect((await service.getState()).antigravity?.session?.usedPercent).toBe(15)
        })
        expect(fetchAntigravityRateLimits).toHaveBeenCalledTimes(1)

        // Hiding the Antigravity item while a paired viewer is connected aborts in-flight work.
        const started = Promise.withResolvers<AbortSignal | undefined>()
        const pendingFetch = Promise.withResolvers<ProviderRateLimits>()
        vi.mocked(fetchAntigravityRateLimits).mockImplementationOnce((options) => {
          started.resolve(options?.signal)
          return pendingFetch.promise
        })
        const inFlight = service.refresh()
        const signal = await started.promise
        policyState.statusBarItems = DEFAULT_STATUS_BAR_ITEMS.filter(
          (item) => item !== 'antigravity'
        )
        service.reconcileProviderUsage()
        expect(signal?.aborted).toBe(true)
        pendingFetch.resolve(okReading('antigravity', 91))
        await inFlight
        expect((await service.getState()).antigravity?.status).toBe('unavailable')
      } finally {
        releaseVisibleViewer()
      }
    } finally {
      service.stop()
    }
  })
})
