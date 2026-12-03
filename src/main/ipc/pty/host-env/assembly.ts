import { applyClaudeAgentViewEnv, stripInheritedClaudePluginDir } from './claude-agent-view'
import { resolveSetupAgentSequenceLaunchCommand } from '../../../../shared/agent-launch/startup/setup-agent-sequencing'
import { applyTerminalGitCredentialPromptGuard } from '../../../../shared/shell/launch/terminal-git-credential-guard'
import { agentHookServer } from '../../../agent-hooks/server/agent-hook-server'
import { getLoadedWslHookRelayManager } from '../../../agent-hooks/wsl-relay/lazy-wsl-hook-relay'
import { wslInteropHealthMonitor } from '../../../wsl/execution/wsl-interop-health'
import { prependOrcaCliDirToChildPath } from '../../../cli/launchers/orca-cli-child-path'
import { appendManagedAgentDirsToChildPath } from '../../../managed-agent-cli/managed-agent-cli-registry'
import { resolveTerminalBrowserCommand } from './terminal-browser-command'
import { getManagedWslCliDir, getWslCliCommandName } from '../../../cli/wsl/wsl-managed-cli'
import { stripLegacyTerminalShimEnv } from '../../../pty/shell-startup/legacy-terminal-shim-dir'
import { mergePersistedWindowsPath } from '../../../pty/environment/windows-environment-path'
import { resolveCodexShellLaunchPreflightCommand } from '../../../pty/shell-startup/codex-shell-launch-preflight'
import { scheduleCodexHookReconcile } from '../../../codex/hooks/reconciliation/codex-hook-reconcile'
import { buildConfiguredProxyEnv } from '../../../../shared/network/network-proxy'
import { isTuiAgentEnabled } from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import type { BuildPtyHostEnvOptions } from './types'
import { stripInheritedOrcaCodexHomeOverride } from './codex-home'
import { restoreOrStripOverlayEnv } from '../../../../shared/agent-launch/startup/agent-overlay-env'
import { AGENT_HOOK_RUNTIME_ENV_KEYS } from './spawn-env-keys'
import { CLAUDE_HOOK_PLUGIN_DIR_ENV } from '../../../../shared/agent-hook-listener/providers/claude/claude-hook-plugin'
import { getClaudeHookPluginDir } from '../../../claude/hooks/claude-hook-plugin'
import { applyManagedDataAccountEnvironment } from '../../../managed-data-accounts/launch-environment'
import { applyRemoteViewerClipboardEnv } from './remote-viewer-clipboard-env'

/** Mutate host-local PTY environment only for local execution; SSH cannot use these loopback endpoints or filesystem paths. */
export function buildPtyHostEnv(
  _id: string,
  baseEnv: Record<string, string>,
  opts: BuildPtyHostEnvOptions
): Record<string, string> {
  mergePersistedWindowsPath(baseEnv)
  Object.assign(baseEnv, buildConfiguredProxyEnv(opts.networkProxySettings))

  const launchCommandHint = resolveSetupAgentSequenceLaunchCommand(baseEnv, opts.launchCommand)
  applyManagedDataAccountEnvironment(baseEnv, { ...opts, launchCommand: launchCommandHint })
  applyClaudeAgentViewEnv(baseEnv, opts)
  // Unattended agents must fail instead of waiting on OS credential prompts.
  applyTerminalGitCredentialPromptGuard(baseEnv, {
    launchCommand: launchCommandHint,
    isUnattended: opts.launchAgent !== undefined,
    deferGitConfigGuardToHost: opts.deferGitConfigGuardToDaemon
  })

  // Older builds redirected MIMOCODE_HOME; a nested pane must not inherit that overlay.
  restoreOrStripOverlayEnv(baseEnv, {
    primary: 'MIMOCODE_HOME',
    overlay: 'ORCA_MIMOCODE_HOME',
    source: 'ORCA_MIMOCODE_SOURCE_HOME'
  })
  restoreOrStripOverlayEnv(baseEnv, {
    primary: 'MIMOCODE_CONFIG_DIR',
    overlay: 'ORCA_MIMOCODE_CONFIG_DIR',
    source: 'ORCA_MIMOCODE_SOURCE_CONFIG_DIR',
    preserveExplicitPrimary: true
  })
  restoreOrStripOverlayEnv(baseEnv, {
    primary: 'OPENCODE_CONFIG_DIR',
    overlay: 'ORCA_OPENCODE_CONFIG_DIR',
    source: 'ORCA_OPENCODE_SOURCE_CONFIG_DIR',
    preserveExplicitPrimary: true
  })
  for (const agent of ['PI', 'OMP']) {
    restoreOrStripOverlayEnv(baseEnv, {
      primary: 'PI_CODING_AGENT_DIR',
      overlay: `ORCA_${agent}_CODING_AGENT_DIR`,
      source: `ORCA_${agent}_SOURCE_AGENT_DIR`
    })
  }
  delete baseEnv.ORCA_OMP_STATUS_EXTENSION
  delete baseEnv.ORCA_PRIME_AGENT_SOURCE_AGENT_DIR
  delete baseEnv.ORCA_PRIME_AGENT_STATUS_EXTENSION

  // Remove inherited hook coordinates before injecting the owning pane's receiver.
  stripInheritedClaudePluginDir(baseEnv, CLAUDE_HOOK_PLUGIN_DIR_ENV)
  for (const key of AGENT_HOOK_RUNTIME_ENV_KEYS) {
    delete baseEnv[key]
  }
  if (opts.agentStatusHooksEnabled) {
    Object.assign(baseEnv, agentHookServer.buildPtyEnv())
    if (opts.isWsl !== true && isTuiAgentEnabled('claude', opts.disabledTuiAgents)) {
      baseEnv[CLAUDE_HOOK_PLUGIN_DIR_ENV] = getClaudeHookPluginDir(opts.userDataPath)
    }
    const wslHookRelay =
      opts.isWsl === true ? (opts.wslHookRelay ?? getLoadedWslHookRelayManager()) : null
    if (opts.isWsl === true && wslHookRelay) {
      // Windows loopback is outside WSL's NAT namespace; use the guest relay endpoint.
      const distro = opts.wslDistro ?? null
      wslHookRelay.ensureForDistro(distro, opts.selectedCodexHomePath)
      const guestEndpoint = wslHookRelay.getGuestEndpointFilePath(distro)
      if (guestEndpoint) {
        baseEnv.ORCA_AGENT_HOOK_ENDPOINT = guestEndpoint
      }
      const claude =
        opts.claudeSubagentNavigationEnabled !== false &&
        isTuiAgentEnabled('claude', opts.disabledTuiAgents)
          ? wslHookRelay.getClaudeAgentView(distro)
          : null
      if (claude) {
        baseEnv.ORCA_CLAUDE_AGENT_VIEW_PLUGIN_DIR = claude.pluginDir
        baseEnv.ORCA_CLAUDE_CONFIG_DIR = claude.configDir
      }
    }
  }

  // Keep managed Codex home selection PTY-scoped across dev/prod instances.
  if (opts.skipCodexHomeEnv) {
    delete baseEnv.CODEX_HOME
    delete baseEnv.ORCA_CODEX_HOME
    delete baseEnv.ORCA_CODEX_LAUNCH_PREFLIGHT
  } else if (opts.selectedCodexHomePath) {
    baseEnv.CODEX_HOME = opts.selectedCodexHomePath
    // Startup files may re-export CODEX_HOME; wrappers restore this pane's selected runtime home.
    baseEnv.ORCA_CODEX_HOME = opts.selectedCodexHomePath
    const preflightCommand = resolveCodexShellLaunchPreflightCommand({
      hooksEnabled:
        opts.agentStatusHooksEnabled && isTuiAgentEnabled('codex', opts.disabledTuiAgents),
      isPackaged: opts.isPackaged,
      isWsl: opts.isWsl,
      managedHomePath: opts.selectedCodexHomePath,
      resourcesPath: opts.resourcesPath
    })
    if (preflightCommand) {
      baseEnv.ORCA_CODEX_LAUNCH_PREFLIGHT = preflightCommand
    } else {
      delete baseEnv.ORCA_CODEX_LAUNCH_PREFLIGHT
    }
  } else if (opts.stripInheritedOrcaCodexHome) {
    stripInheritedOrcaCodexHomeOverride(baseEnv)
    delete baseEnv.ORCA_CODEX_LAUNCH_PREFLIGHT
  } else {
    delete baseEnv.ORCA_CODEX_LAUNCH_PREFLIGHT
  }

  if (!opts.isWsl) {
    // Native panes may run Codex later by typing it; recheck hooks against any updated Codex install.
    scheduleCodexHookReconcile()
  }

  // An inherited WSL CLI path belongs to another launch.
  delete baseEnv.ORCA_WSL_CLI_DIR
  // WSL wrapper state and development CLI routing require the owning instance's userData root.
  if (opts.isWsl) {
    wslInteropHealthMonitor.noteActivity(opts.wslDistro ?? null)
    baseEnv.ORCA_USER_DATA_PATH = opts.userDataPath
    // Advertise the managed WSL CLI name for agent guidance.
    baseEnv.ORCA_CLI_COMMAND = getWslCliCommandName(opts.isPackaged)
    const managedCliDir = getManagedWslCliDir(opts)
    if (managedCliDir) {
      baseEnv.ORCA_WSL_CLI_DIR = managedCliDir
    }
  } else {
    if (!opts.isPackaged) {
      baseEnv.ORCA_USER_DATA_PATH ??= opts.userDataPath
    }
    delete baseEnv.ORCA_CLI_COMMAND
  }
  const cliLauncher = prependOrcaCliDirToChildPath(baseEnv, {
    isPackaged: opts.isPackaged,
    userDataPath: opts.userDataPath,
    resourcesPath: opts.resourcesPath
  })
  appendManagedAgentDirsToChildPath(baseEnv)

  if (
    opts.routeBrowserOpensToClient === true &&
    baseEnv.BROWSER === undefined &&
    process.env.BROWSER === undefined
  ) {
    baseEnv.BROWSER = opts.isWsl
      ? getWslCliCommandName(opts.isPackaged)
      : resolveTerminalBrowserCommand(cliLauncher)
  }
  // Browser-relayed and SSH-managed headless hosts both have viewers on another machine.
  applyRemoteViewerClipboardEnv(baseEnv, {
    launchAgent: opts.launchAgent,
    viewerIsRemote: opts.routeBrowserOpensToClient === true
  })

  // Scrub after prepends: sparse daemon env may make them reread unsanitized ambient PATH.
  stripLegacyTerminalShimEnv(baseEnv, process.platform)

  return baseEnv
}
