import { afterEach, expect, it, vi } from 'vitest'
import { parseProductConfig } from '../../shared/product/product-schema'
import { product as orca } from '../../shared/product/product-config'
import { unixSocketPathFits } from '../../shared/network/unix-socket-path-limit'

const alternate = parseProductConfig({
  productName: 'Grocat',
  applicationName: 'grocat',
  appId: 'com.sankuai.grocat',
  dataFolderName: '.grocat',
  userDataDirName: 'Grocat',
  urlProtocol: 'grocat',
  socketPrefix: 'grocat',
  publicCloudEnabled: false,
  autoUpdateEnabled: false,
  secretStorageMode: 'portable-file'
})

async function identity(config: typeof alternate) {
  vi.stubGlobal('ADE_COMPILED_PRODUCT', config)
  vi.resetModules()
  const { productCapabilities } = await import('../../shared/product/product-config')
  const { createRuntimeTransportMetadata } =
    await import('../runtime/rpc/server/runtime-rpc-socket-metadata')
  const { macDaemonJobLabel } =
    await import('../daemon/executable-host/macos/macos-daemon-job-label')
  const { getOrcaCliCommandNameForPlatform } =
    await import('../../shared/cli/orca-cli-command-name')
  const { formatBotDeepLink } = await import('../../shared/bot-deep-link')
  const { getDevInstanceIdentity } =
    await import('../startup/profile-startup/dev-instance-identity')
  const { RELAY_REMOTE_DIR } = await import('../managed-server/install/remote-install-root')
  const { claudeAgentTeams } = await import('../mcp-servers/terminal/terminal-mcp-claude-adapters')
  const path = `/tmp/${'long-home/'.repeat(18)}${config.userDataDirName}`
  const unix = createRuntimeTransportMetadata(path, 456, 'darwin').endpoint
  return {
    unix,
    pipe: createRuntimeTransportMetadata(path, 456, 'win32').endpoint,
    launchd: macDaemonJobLabel(path),
    aumid: getDevInstanceIdentity(false).appUserModelId,
    remote: RELAY_REMOTE_DIR,
    deepLink: formatBotDeepLink({ botId: 'example' }),
    command: getOrcaCliCommandNameForPlatform('linux'),
    teamsCommands: claudeAgentTeams.executables,
    productCapabilities
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('derives isolated OS identities and fits the Unix socket path budget', async () => {
  const vanilla = await identity(orca)
  const grocat = await identity(alternate)
  expect(grocat).toMatchObject({
    aumid: 'com.sankuai.grocat',
    remote: '.grocat-remote',
    deepLink: 'grocat://bot/example',
    command: 'grocat',
    teamsCommands: ['grocat', 'grocat-dev'],
    productCapabilities: { publicCloudEnabled: false, autoUpdateEnabled: false }
  })
  expect(vanilla.command).toBe('orca-ide')
  expect(vanilla.teamsCommands).toContain('orca-ide')
  expect(grocat.launchd).toMatch(/^com\.sankuai\.grocat\./)
  expect(grocat.pipe).toContain('grocat-456')
  expect(grocat.unix).not.toEqual(vanilla.unix)
  expect(unixSocketPathFits(grocat.unix, 'darwin')).toBe(true)
  expect(unixSocketPathFits(vanilla.unix, 'darwin')).toBe(true)
})

it('rejects public service origins and does not register an updater for a private build', async () => {
  vi.stubGlobal('ADE_COMPILED_PRODUCT', alternate)
  vi.resetModules()
  const { getOrcaCloudAuthConfig } =
    await import('../orca-profiles/cloud-auth/profile-cloud-auth-config')
  const { resolveConnectorOrigin } = await import('../connector-cloud/connector-origin')
  const { resolvePushGatewayOrigin } = await import('../runtime/push/push-gateway-origin')
  const { resolveArtifactCloudApiUrl } = await import('../artifacts/artifact-cloud-config')
  const updater = await import('../runtime/hosts/management/remote-server-updater')
  const forbidden = () => {
    throw new Error('A disabled updater must never run')
  }
  updater.configureRemoteServerUpdater(
    {
      getSnapshot: forbidden,
      check: forbidden,
      download: forbidden,
      install: forbidden
    },
    'interactive'
  )
  expect(getOrcaCloudAuthConfig({}, true, false).configured).toBe(false)
  expect(() => resolveConnectorOrigin({}, true)).toThrow('public_cloud_unavailable')
  expect(() => resolvePushGatewayOrigin({}, true)).toThrow('public_cloud_unavailable')
  expect(() => resolveArtifactCloudApiUrl(undefined, {}, true)).toThrow('public_cloud_unavailable')
  expect(updater.isRemoteServerUpdaterConfigured()).toBe(false)
  await expect(updater.checkRemoteServerUpdater('example')).rejects.toThrow(
    'remote_update_manual_required'
  )
})
