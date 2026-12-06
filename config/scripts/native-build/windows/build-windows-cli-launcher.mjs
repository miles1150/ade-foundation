#!/usr/bin/env node

import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compileWindowsRustExecutable } from './windows-rust-executable-build.mjs'

function readArg(name) {
  const index = process.argv.indexOf(name)
  return index !== -1 ? process.argv[index + 1] : undefined
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repoRoot = resolve(import.meta.dirname, '../../../..')
  const crateRoot = join(repoRoot, 'native', 'windows-cli-launcher')
  const iconPath = join(repoRoot, 'resources', 'build', 'icon.ico')
  const { defaultProductPath, readProductConfig } = createRequire(import.meta.url)(
    '../../../product-config.cjs'
  )
  const productPath = resolve(process.env.ADE_PRODUCT_CONFIG_PATH || defaultProductPath)
  const product = readProductConfig(productPath)
  const output = readArg('--output') ?? join(crateRoot, '.build', 'orca.exe')
  for (const binName of ['orca', 'orca-administrator-restart']) {
    compileWindowsRustExecutable({
      repoRoot,
      crateRoot,
      binName,
      label: binName === 'orca' ? 'Windows CLI launcher' : 'Windows administrator restart launcher',
      fingerprintInputs: [
        productPath,
        join(crateRoot, 'src', 'administrator_status.rs'),
        join(crateRoot, 'src', 'administrator_restart.rs'),
        join(crateRoot, 'src', 'administrator_launcher.rs'),
        iconPath,
        join(repoRoot, 'config/scripts/native-build/windows/build-windows-cli-launcher.mjs')
      ],
      arch: readArg('--arch'),
      outputPath: binName === 'orca' ? output : join(dirname(output), `${binName}.exe`),
      buildEnv: (version) => ({
        ORCA_LAUNCHER_VERSION: version,
        ADE_LAUNCHER_ELECTRON_EXE: `${product.productName}.exe`,
        ADE_LAUNCHER_APPLICATION_NAME: product.applicationName,
        ORCA_LAUNCHER_ICON: iconPath,
        ORCA_LAUNCHER_FILENAME: `${binName}.exe`
      })
    })
  }
}
