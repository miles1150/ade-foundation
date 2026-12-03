import { join } from 'node:path'
import { ANTIGRAVITY_HOOK_BUNDLE_NAME } from '../../antigravity/hook-events'
import { createAntigravityManagedCommandMatcher } from '../../antigravity/hooks-json-bundle'
import { getAntigravityHookConfigPath } from '../../antigravity/hook-service'
import {
  combineAgentHookFootprints,
  readAgentHookFootprintFile,
  type AgentHookFootprint
} from './agent-hook-footprint-file'
import {
  inspectHookEventRegistrations,
  readHookJsonFootprint
} from './agent-hook-registration-footprint'

const LEGACY_HOOK_CONFIGS = [
  ['.qoder/settings.json', 'qoder-hook.sh'],
  ['.qoder-cn/settings.json', 'qoder-cn-hook.sh'],
  ['.qwen/settings.json', 'qwen-code-hook.sh'],
  ['.codebuddy/settings.json', 'codebuddy-hook.sh'],
  ['.cursor/hooks.json', 'cursor-hook.sh'],
  ['.copilot/hooks.json', 'copilot-hook.sh'],
  ['.commandcode/hooks.json', 'command-code-hook.sh'],
  ['.factory/settings.json', 'droid-hook.sh'],
  ['.factory/hooks.json', 'droid-hook.sh'],
  ['.factory/hooks/hooks.json', 'droid-hook.sh'],
  ['.grok/config.toml', 'grok-hook.sh'],
  ['.kimi-code/config.toml', 'kimi-hook.sh'],
  ['.dsh/cordis.patch.yml', 'orca-managed-dsh-hooks'],
  ['.config/muse/settings.json', 'muse-hooks.json'],
  ['.jcode/config.toml', 'jcode-hook.sh'],
  ['.kiro/hooks/orca-agent-status.json', 'kiro-hook.sh'],
  ['.zcode/cli/config.json', 'zcode-hook.sh']
] as const

export function readLocalProviderHookFootprint(userHome: string): AgentHookFootprint {
  const antigravity = readHookJsonFootprint(getAntigravityHookConfigPath(), (config) =>
    inspectHookEventRegistrations(
      config[ANTIGRAVITY_HOOK_BUNDLE_NAME],
      createAntigravityManagedCommandMatcher()
    )
  )
  if (antigravity === 'present') {
    return antigravity
  }
  function* legacyChecks(): Iterable<AgentHookFootprint> {
    yield antigravity
    for (const [path, marker] of LEGACY_HOOK_CONFIGS) {
      // An existing retired config without a recognized marker still cannot prove a clean profile.
      yield readAgentHookFootprintFile(join(userHome, path), (text) =>
        text.includes(marker) ? 'present' : 'unknown'
      )
    }
  }
  return combineAgentHookFootprints(legacyChecks())
}
