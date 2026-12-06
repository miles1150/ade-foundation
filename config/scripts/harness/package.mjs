import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import {
  args,
  booleanOption,
  main,
  pnpm,
  readProductConfig,
  required,
  revision,
  git,
  stringOption
} from './harness-process.mjs'
import { packageDigest } from './package-digest.mjs'
import { checkPackage } from './package-check.mjs'

const builderPlatform = { darwin: '--mac', linux: '--linux', win32: '--win' }
const installerFormat = /\.(?:dmg|zip|AppImage|deb|rpm|exe|blockmap|yml)$/

function unpackedApp(output, platform) {
  for (const name of readdirSync(output, { withFileTypes: true })) {
    if (!name.isDirectory()) {
      continue
    }
    if (platform === 'darwin' && name.name.startsWith('mac')) {
      const bundle = readdirSync(join(output, name.name)).find((entry) => entry.endsWith('.app'))
      if (bundle) {
        return join(output, name.name, bundle)
      }
    } else if (name.name.endsWith('-unpacked')) {
      return join(output, name.name)
    }
  }
  throw new Error('electron-builder did not produce an unpacked app.')
}

await main(async () => {
  const options = args({
    platform: stringOption,
    arch: stringOption,
    mode: stringOption,
    'dir-only': booleanOption,
    'product-config': stringOption
  })
  const platform = required(options.platform, 'platform')
  const arch = required(options.arch, 'arch')
  const mode = options.mode ?? 'local'
  if (
    !Object.hasOwn(builderPlatform, platform) ||
    !['x64', 'arm64'].includes(arch) ||
    !['local', 'release'].includes(mode)
  ) {
    throw new Error(
      'Use a supported --platform, --arch (arm64 or x64), and --mode (local or release).'
    )
  }
  if (platform !== process.platform || arch !== process.arch) {
    throw new Error(`host_pending: package requires native host ${platform}-${arch}`)
  }
  const productPath = options['product-config'] ?? process.env.ADE_PRODUCT_CONFIG_PATH
  const product = readProductConfig(productPath)
  const head = revision('HEAD')
  const workingTree = Boolean(git(['status', '--porcelain', '-z']))
  const output = mkdtempSync(join(tmpdir(), 'ade-package-'))
  const configPath = join(output, 'product-input.json')
  writeFileSync(configPath, JSON.stringify(product))
  const env = {
    ...process.env,
    ADE_PRODUCT_CONFIG_PATH: configPath,
    ORCA_BUILD_COMMIT: head,
    ORCA_BACKGROUND_LAUNCH: '1',
    ADE_SKIP_GLOBAL_CLI_INSTALL: '1'
  }
  if (platform === 'darwin') {
    if (mode === 'release') {
      env.ORCA_MAC_RELEASE = '1'
      await pnpm(['run', 'verify:macos-entitlements'], env)
    } else {
      delete env.ORCA_MAC_RELEASE
      env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    }
  }
  console.log(`Package output: ${output}`)
  for (const script of [
    'build:packages',
    'build:wsl-guest',
    'build:native',
    'build:cli',
    'build:electron-vite',
    'verify:built-skills-cli',
    'build:web-from-renderer:manifest',
    'build:mobile-web',
    'ensure:electron-runtime'
  ]) {
    await pnpm(['run', script], env)
  }
  await pnpm(
    [
      'exec',
      'electron-builder',
      '--config',
      'config/electron-builder.config.cjs',
      builderPlatform[platform],
      `--${arch}`,
      '--publish',
      'never',
      `--config.directories.output=${output}`,
      ...(platform === 'darwin' && mode === 'local' ? ['--config.mac.identity=-'] : []),
      ...(options['dir-only'] ? ['--dir'] : [])
    ],
    env
  )
  const app = unpackedApp(output, platform)
  const artifactPaths = readdirSync(output).filter(
    (file) => installerFormat.test(file) && !file.startsWith('builder-')
  )
  if (!options['dir-only'] && !artifactPaths.some((path) => !/\.(?:blockmap|yml)$/.test(path))) {
    throw new Error('electron-builder did not produce a distribution artifact.')
  }
  const paths = [relative(output, app), ...artifactPaths]
  const artifacts = []
  for (const path of paths) {
    artifacts.push({ path, ...(await packageDigest(join(output, path))) })
  }
  const manifestPath = join(output, 'package-manifest.json')
  if (revision('HEAD') !== head) {
    throw new Error('HEAD changed during packaging. Build again from the intended revision.')
  }
  const manifest = {
    version: 1,
    platform,
    arch,
    mode,
    head,
    workingTree,
    product,
    app: relative(output, app),
    artifacts
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  await checkPackage(manifestPath)
})
