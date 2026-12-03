import { createHash } from 'node:crypto'
import type {
  ProviderRateLimits,
  UsageReadingAccount
} from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { NetworkProxySettings } from '../../../shared/network/network-proxy'
import type { ClaudeRuntimeAuthPreparation } from '../../claude-accounts/runtime-auth/runtime-auth-types'
import { providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import {
  settleSiblingProviderFetch,
  type SettledProviderResult
} from './service-sibling-provider-result'
import type {
  GatedUsageProvider,
  InternalRateLimitState,
  MiniMaxResolvedConfig,
  OpenCodeGoResolvedConfig,
  ZcodePlanResolvedConfig
} from './service-types'

export const EMPTY_OPENCODE_GO_CONFIG: OpenCodeGoResolvedConfig = {
  sessionCookie: '',
  workspaceIdOverride: '',
  apiKey: '',
  apiKeyError: null,
  apiKeyReadSkipped: false
}

export const EMPTY_MINIMAX_CONFIG_RESULT: MiniMaxResolvedConfig = {
  config: {
    sessionCookie: '',
    groupId: '',
    models: 'general',
    endpoint: 'overseas',
    apiKey: ''
  },
  error: null
}

export const EMPTY_ZCODE_PLAN_CONFIG_RESULT: ZcodePlanResolvedConfig = {
  config: { site: 'zai', apiKey: '' },
  error: null
}

/** Hash credentials so config changes discard stale readings without retaining raw keys. */
export function hashOpenCodeGoConfig(config: OpenCodeGoResolvedConfig): string {
  const apiKeyFingerprint = config.apiKey
    ? createHash('sha256').update(config.apiKey).digest('hex')
    : ''
  return `${config.sessionCookie}|${config.workspaceIdOverride}|${apiKeyFingerprint}|${config.apiKeyError ?? ''}`
}

export function hashMiniMaxConfig(result: MiniMaxResolvedConfig): string {
  const { sessionCookie, groupId, models, endpoint, apiKey } = result.config
  return `${sessionCookie}|${groupId}|${models}|${endpoint}|${apiKey}|${result.error ?? ''}`
}

export function hashZcodePlanConfig(result: ZcodePlanResolvedConfig): string {
  const { site, apiKey } = result.config
  return apiKey
    ? `${site}|${createHash('sha256').update(apiKey).digest('hex')}`
    : (result.error ?? '')
}

/** Fill an undiagnosed empty OpenCode Go reading with its decryption error while keeping cookie errors. */
export function applyOpenCodeGoApiKeyErrorFallback(
  result: PromiseSettledResult<ProviderRateLimits>,
  opencodeSkipped: boolean,
  apiKeyError: string | null
): void {
  if (
    !opencodeSkipped &&
    apiKeyError &&
    result.status === 'fulfilled' &&
    result.value.status === 'unavailable'
  ) {
    result.value = { ...result.value, error: apiKeyError, status: 'error' }
  }
}

export type StartFullCycleProviderFetchesArgs = {
  force?: boolean
  previousState: InternalRateLimitState
  cycleSignal: AbortSignal
  providerSignals: Record<GatedUsageProvider, AbortSignal>
  claudeFetchSignal: AbortSignal
  networkProxySettings: NetworkProxySettings | undefined
  claudeDisabled: boolean
  claudeFetchGated: boolean
  claudeAuthPreparation: ClaudeRuntimeAuthPreparation | undefined
  allowClaudePtyFallback: boolean
  allowClaudeUsagePanelSupplement: boolean
  codexDisabled: boolean
  codexFetchGated: boolean
  codexHomePath: string | null
  codexReadingAccount: UsageReadingAccount | undefined
  missingWslCodexHome: ProviderRateLimits | null
  opencodeSkipped: boolean
  openCodeGoApiKey: string
  openCodeGoCookie: string
  openCodeGoWorkspaceIdOverride: string
  fetchKimi: () => Promise<ProviderRateLimits>
  miniMaxDisabled: boolean
  miniMaxConfigResult: MiniMaxResolvedConfig
  grokDisabled: boolean
  cursorDisabled: boolean
  onCursorAuthConfigured: (configured: boolean) => void
  zcodeSkipped: boolean
  zcodePlanConfigResult: ZcodePlanResolvedConfig
  zcodePlanCredential: { apiKey: string; baseUrl: string } | null
}

export type StartedFullCycleProviderFetches = {
  resultsPromise: Promise<
    [
      PromiseSettledResult<ProviderRateLimits>,
      PromiseSettledResult<ProviderRateLimits>,
      PromiseSettledResult<ProviderRateLimits>,
      PromiseSettledResult<ProviderRateLimits>,
      PromiseSettledResult<ProviderRateLimits>
    ]
  >
  grokResultPromise: Promise<SettledProviderResult>
  cursorResultPromise: Promise<SettledProviderResult>
  zcodeResultPromise: Promise<SettledProviderResult>
}

/** Starts all sibling provider fetches for a full cycle while respecting disabled and gated slots. */
export function startFullCycleProviderFetches(
  args: StartFullCycleProviderFetchesArgs
): StartedFullCycleProviderFetches {
  const { previousState, cycleSignal, providerSignals } = args
  // Bind each provider's pre-captured cycle signal before dynamic imports so mid-import disables abort.
  const boundSignal = (provider: GatedUsageProvider): AbortSignal =>
    AbortSignal.any([cycleSignal, providerSignals[provider]])
  const codexSignal = boundSignal('codex')
  const cursorResultPromise = settleSiblingProviderFetch(
    Promise.resolve(providerDisabledUsageSnapshot('cursor'))
  )
  const zcodeResultPromise = settleSiblingProviderFetch(
    Promise.resolve(providerDisabledUsageSnapshot('zcode'))
  )
  const grokResultPromise = settleSiblingProviderFetch(
    Promise.resolve(providerDisabledUsageSnapshot('grok'))
  )

  const resultsPromise = Promise.allSettled([
    args.claudeFetchGated
      ? Promise.resolve(
          args.claudeDisabled
            ? providerDisabledUsageSnapshot('claude')
            : // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: gated slot preserves prior reading without applying it.
              (previousState.claude as ProviderRateLimits)
        )
      : import('../providers/claude/claude-active-usage-fetch').then(
          ({ fetchActiveClaudeRateLimits }) =>
            args.claudeFetchSignal.aborted
              ? providerDisabledUsageSnapshot('claude')
              : fetchActiveClaudeRateLimits({
                  authPreparation: args.claudeAuthPreparation,
                  allowPtyFallback: args.allowClaudePtyFallback,
                  allowUsagePanelSupplement: args.allowClaudeUsagePanelSupplement,
                  networkProxySettings: args.networkProxySettings,
                  signal: args.claudeFetchSignal
                })
        ),
    args.codexFetchGated
      ? Promise.resolve(
          args.codexDisabled
            ? providerDisabledUsageSnapshot('codex')
            : // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: gated slot preserves prior reading without applying it.
              (previousState.codex as ProviderRateLimits)
        )
      : (args.missingWslCodexHome ??
        import('../providers/codex/codex-fetcher').then(({ fetchCodexRateLimits }) =>
          codexSignal.aborted
            ? providerDisabledUsageSnapshot('codex')
            : fetchCodexRateLimits({
                codexHomePath: args.codexHomePath,
                readingAccount: args.codexReadingAccount,
                networkProxySettings: args.networkProxySettings,
                signal: codexSignal
              })
        )),
    Promise.resolve(providerDisabledUsageSnapshot('opencode-go')),
    Promise.resolve(providerDisabledUsageSnapshot('kimi')),
    Promise.resolve(providerDisabledUsageSnapshot('minimax'))
  ])

  return {
    resultsPromise,
    grokResultPromise,
    cursorResultPromise,
    zcodeResultPromise
  }
}
