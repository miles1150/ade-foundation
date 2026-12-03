import { translate } from '@/i18n/i18n'
import type { PreloadApi } from '../../../../../preload/api-types'
import type {
  ClaudeRateLimitAccountsState,
  CodexRateLimitAccountsState
} from '../../../../../shared/agent-accounts/managed-account-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { fetchAccountsSnapshot } from './web-rate-limits-api'
import { renameUnsupportedOnOldHost } from '@/runtime/provider-accounts/observations/runtime-provider-accounts-client'

export function createDeepSeekCredentialsApi(): PreloadApi['deepseekCredentials'] {
  const status = {
    detailsUnavailable: true,
    apiKeyConfigured: false,
    envKeyConfigured: false,
    apiKeyProtection: null
  }
  const unsupported = () =>
    Promise.reject(
      new Error(
        'DeepSeek API keys can only be changed in the desktop app on the computer running Orca.'
      )
    )
  return {
    getStatus: () => Promise.resolve(status),
    saveApiKey: unsupported,
    clearApiKey: unsupported
  }
}

const ACCOUNT_MUTATION_TIMEOUT_MS = 30_000

function rejectHostOnlySignIn(): Promise<never> {
  return Promise.reject(
    new Error(
      translate(
        'auto.components.web.preloadApi.accounts.signInHostOnly',
        'Adding or re-signing an account is only available in the desktop app on the computer running Orca.'
      )
    )
  )
}

function servingHostLabel(): string {
  return translate(
    'auto.components.settings.AccountsPane.remoteServerFallback',
    'the remote server'
  )
}

// Paired server owns accounts; list/select/remove use accounts.* RPCs, while sign-in requires the host login flow.
export function createClaudeAccountsApi(): PreloadApi['claudeAccounts'] {
  return {
    list: async () => (await fetchAccountsSnapshot(false)).claude,
    add: rejectHostOnlySignIn,
    cancelPendingLogin: () => Promise.resolve(false),
    reauthenticate: rejectHostOnlySignIn,
    waitForSignInLink: () => Promise.resolve(null),
    remove: ({ accountId }) =>
      callRuntimeResult<ClaudeRateLimitAccountsState>(
        'accounts.removeClaude',
        { accountId },
        ACCOUNT_MUTATION_TIMEOUT_MS
      ),
    rename: ({ accountId, displayName }) =>
      callRuntimeResult<ClaudeRateLimitAccountsState>(
        'accounts.renameClaude',
        { accountId, displayName },
        ACCOUNT_MUTATION_TIMEOUT_MS
      ).catch((error: unknown) => {
        throw renameUnsupportedOnOldHost(error, servingHostLabel())
      }),
    select: ({ accountId, runtime }) => {
      // No targeted Claude select RPC; null would clear host lane, while concrete account IDs identify their lane.
      if (runtime === 'wsl' && accountId === null) {
        return Promise.reject(
          new Error(
            translate(
              'auto.components.web.preloadApi.accounts.claudeWslDefaultUnavailable',
              'Switching a WSL lane back to the system default is only available in the desktop app.'
            )
          )
        )
      }
      return callRuntimeResult<ClaudeRateLimitAccountsState>(
        'accounts.selectClaude',
        // This window's switcher moves running sessions itself; the host window must not too.
        { accountId, movesRunningSessions: true },
        ACCOUNT_MUTATION_TIMEOUT_MS
      )
    }
  }
}

export function createCodexAccountsApi(): PreloadApi['codexAccounts'] {
  return {
    list: async () => (await fetchAccountsSnapshot(false)).codex,
    add: rejectHostOnlySignIn,
    cancelPendingLogin: () => Promise.resolve(false),
    // Host browser owns login; web has no pending URL or changes to publish.
    getPendingLoginUrl: () => Promise.resolve(null),
    onPendingLoginUrlChanged: () => () => {},
    reauthenticate: rejectHostOnlySignIn,
    remove: ({ accountId }) =>
      callRuntimeResult<CodexRateLimitAccountsState>(
        'accounts.removeCodex',
        { accountId },
        ACCOUNT_MUTATION_TIMEOUT_MS
      ),
    rename: ({ accountId, displayName }) =>
      callRuntimeResult<CodexRateLimitAccountsState>(
        'accounts.renameCodex',
        { accountId, displayName },
        ACCOUNT_MUTATION_TIMEOUT_MS
      ).catch((error: unknown) => {
        throw renameUnsupportedOnOldHost(error, servingHostLabel())
      }),
    // Why: a WSL lane needs the targeted RPC, or a null selection would clear the host lane.
    select: ({ accountId, runtime, wslDistro }) =>
      runtime === 'wsl'
        ? callRuntimeResult<CodexRateLimitAccountsState>(
            'accounts.selectCodexForTarget',
            { accountId, target: { runtime: 'wsl', wslDistro: wslDistro ?? null } },
            ACCOUNT_MUTATION_TIMEOUT_MS
          )
        : callRuntimeResult<CodexRateLimitAccountsState>(
            'accounts.selectCodex',
            { accountId },
            ACCOUNT_MUTATION_TIMEOUT_MS
          ),
    // PTY host owns launch-account records; return no stale panes instead of rejecting the sweep.
    listStalePanes: () => Promise.resolve([]),
    // No web-owned lane records; empty results let every pane use derivation.
    listRecordedPaneLanes: () => Promise.resolve({}),
    forgetStalePanes: () => Promise.resolve()
  }
}
