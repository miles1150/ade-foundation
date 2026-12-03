import { providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import { RateLimitServiceProviderCycles } from './service-provider-cycles'
import { fetchDeepSeekFromConfig, hashDeepSeekConfig } from './service-deepseek-usage-fetch'
import { settleSiblingProviderResult } from './service-sibling-provider-result'

/** Dedicated single-provider explicit refreshes (used by Settings > Accounts) that bypass hidden-surface gating when forced. */
export abstract class RateLimitServiceExplicitProviderCycles extends RateLimitServiceProviderCycles {
  protected async runFetchCursorOnlyCycle(): Promise<void> {
    this.updateState({ ...this.state, cursor: providerDisabledUsageSnapshot('cursor') })
  }

  protected async runFetchCopilotOnlyCycle(): Promise<void> {
    this.updateState({ ...this.state, copilot: providerDisabledUsageSnapshot('copilot') })
  }

  protected async runFetchOpenCodeGoOnlyCycle(): Promise<void> {
    this.updateState({ ...this.state, opencodeGo: providerDisabledUsageSnapshot('opencode-go') })
  }

  protected async runFetchZcodeOnlyCycle(): Promise<void> {
    this.updateState({ ...this.state, zcode: providerDisabledUsageSnapshot('zcode') })
  }

  protected async runFetchDeepSeekOnlyCycle(
    signal: AbortSignal,
    options?: { force?: boolean }
  ): Promise<void> {
    if (signal.aborted || (!options?.force && !this.isProviderUsageEnabled('deepseek'))) {
      return
    }
    const providerSignal = this.providerUsageAbortSignal('deepseek')
    const fetchSignal = options?.force ? signal : AbortSignal.any([signal, providerSignal])
    const genAtStart = this.deepseekFetchGeneration
    const resolved = await this.resolveDeepSeekConfig()
    const stillValid = () =>
      !signal.aborted &&
      (options?.force || (!providerSignal.aborted && this.isProviderUsageEnabled('deepseek')))
    if (!stillValid() || genAtStart !== this.deepseekFetchGeneration) {
      return
    }
    const nextHash = hashDeepSeekConfig(resolved)
    const configChanged = nextHash !== this.lastDeepSeekConfigHash
    if (configChanged) {
      this.lastDeepSeekConfigHash = nextHash
      this.deepseekFetchGeneration += 1
    }
    const generation = this.deepseekFetchGeneration
    const previous = this.state.deepseek
    this.updateState({
      ...this.state,
      deepseek: this.withFetchingStatus(configChanged ? null : previous, 'deepseek')
    })
    const settled = await fetchDeepSeekFromConfig(resolved, fetchSignal)
    if (!stillValid() || generation !== this.deepseekFetchGeneration) {
      return
    }
    const deepseek = settleSiblingProviderResult('deepseek', settled)
    this.trackActiveFailureStreak('deepseek', deepseek)
    this.updateState({
      ...this.state,
      deepseek: configChanged ? deepseek : this.applyStalePolicy(deepseek, previous)
    })
  }
}
