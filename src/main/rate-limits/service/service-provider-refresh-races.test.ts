import { fetchCodexRateLimits } from '../providers/codex/codex-fetcher'
import { fetchAntigravityRateLimits } from '../providers/antigravity/antigravity-usage-fetcher'
import { fetchActiveClaudeRateLimits } from '../providers/claude/claude-active-usage-fetch'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import { DEFAULT_STATUS_BAR_ITEMS } from '../../../shared/status-bar/status-bar-defaults'
import type { StatusBarItem } from '../../../shared/ui-chrome/ui-chrome-types'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import { resolveProviderUsagePolicy } from '../../providers/accounts/provider-usage-policy'
import { fetchInactiveClaudeAccountUsage } from '../providers/claude/claude-managed-account-usage'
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

describe('RateLimitService provider refresh races', () => {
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

  it('does not probe hidden native-chat previews with the Claude TUI and paired stream enabled', async () => {
    const service = new RateLimitService()
    wirePolicy(service, { disabledTuiAgents: [], statusBarVisible: false })
    const release = service.addUsageViewer()
    service.setInactiveClaudeAccountsResolver(() => [{ id: 'saved' }])
    await service.fetchInactiveClaudeAccountsOnOpen(true)
    expect((await service.getState()).inactiveClaudeAccounts).toEqual([])
    expect(fetchInactiveClaudeAccountUsage).not.toHaveBeenCalled()

    await service.fetchInactiveClaudeAccountsOnOpen()
    expect((await service.getState()).inactiveClaudeAccounts).toMatchObject([
      { accountId: 'saved', rateLimits: { session: { usedPercent: 12 } } }
    ])
    release()
  })

  it('settles queued refreshes if the current cycle loses its resolver', async () => {
    const service = new RateLimitService()
    const auth = Promise.withResolvers<ClaudeRuntimeAuthPreparation>()
    service.setClaudeAuthPreparationResolver(vi.fn().mockReturnValueOnce(auth.promise))
    const failure = new Error('Credential source closed')
    const global = service.refresh().catch((error: unknown) => error)
    let queuedError: unknown
    void service.refreshCursor().catch((error: unknown) => {
      queuedError = error
    })
    auth.reject(failure)
    expect(await global).toBe(failure)
    await Promise.resolve()
    expect(queuedError).toBe(failure)
    expect((await service.refresh()).codex?.session?.usedPercent).toBe(22)
  })

  it('stops preparation after a cycle is cancelled during Codex home resolution', async () => {
    const service = new RateLimitService()
    const entered = Promise.withResolvers<void>()
    const home = Promise.withResolvers<{ kind: 'skip' }>()
    service.setCodexHomePathResolver(() => {
      entered.resolve()
      return home.promise
    })
    const openCodeCredentials = vi.fn(async () => '')
    service.setOpenCodeGoConfigResolver(
      () => ({ sessionCookie: '', workspaceIdOverride: '' }),
      openCodeCredentials
    )
    const pending = service.refresh()
    await entered.promise
    service.stop()
    home.resolve({ kind: 'skip' })
    await pending
    expect(openCodeCredentials).not.toHaveBeenCalled()
  })
})
