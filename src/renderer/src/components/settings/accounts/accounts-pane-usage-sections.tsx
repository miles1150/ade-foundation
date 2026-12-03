import type { RateLimitState } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { matchesSettingsSearch } from '../search/settings-search'
import { getAccountsDeepSeekSearchEntries } from './accounts-search'
import { DeepSeekAccountsSection } from './usage/DeepSeekAccountsSection'
import type { UsageCredentialHost } from './usage/usage-credential-host'

export function renderAccountsUsageSections(options: {
  searchQuery: string
  accountOwnerKey: string
  usageCredentialHost: UsageCredentialHost
  deepSeekRateLimits: RateLimitState['deepseek']
}): (React.JSX.Element | null)[] {
  const { searchQuery, accountOwnerKey, usageCredentialHost, deepSeekRateLimits } = options

  return [
    matchesSettingsSearch(searchQuery, getAccountsDeepSeekSearchEntries()) ? (
      <DeepSeekAccountsSection
        key={`deepseek:${accountOwnerKey}`}
        host={usageCredentialHost}
        deepseekRateLimits={deepSeekRateLimits}
      />
    ) : null
  ]
}
