#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import productConfig from '../../../product-config.cjs'
import { buildSwiftCliHelper } from './swift-cli-helper-macos.mjs'

export const notificationStatusOutputPath = path.resolve(
  import.meta.dirname,
  '../../../../native/notification-status-macos/.build/release/orca-notification-status'
)

export function notificationStatusMatchesBundleId(outputPath, bundleId) {
  try {
    const plists = execFileSync('/usr/bin/otool', ['-arch', 'all', '-P', outputPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    })
    const identifiers = [
      ...plists.matchAll(/<key>CFBundleIdentifier<\/key>\s*<string>([^<]+)<\/string>/g)
    ]
    const sliceCount = plists.split('\n').filter((line) => line.startsWith(outputPath)).length
    return (
      sliceCount > 0 &&
      identifiers.length === sliceCount &&
      identifiers.every(([, identifier]) => identifier === bundleId) &&
      spawnSync(
        '/usr/bin/codesign',
        ['--verify', '--strict', `-R=identifier "${bundleId}"`, outputPath],
        { stdio: 'ignore' }
      ).status === 0
    )
  } catch {
    return false
  }
}

function buildNotificationStatus(args) {
  const readArg = (name) => {
    const index = args.indexOf(name)
    return index === -1 ? undefined : args[index + 1]
  }
  const bundleId = readArg('--bundle-id') ?? productConfig.readProductConfig().appId
  if (!/^[A-Za-z0-9.-]+$/.test(bundleId)) {
    throw new Error(`Invalid notification status bundle ID: ${bundleId}`)
  }
  const outputPath = readArg('--output') ?? notificationStatusOutputPath
  const outputDir = path.dirname(outputPath)
  mkdirSync(outputDir, { recursive: true })
  const workDir = mkdtempSync(path.join(outputDir, '.orca-notification-status-'))
  try {
    const plistPath = path.join(workDir, 'Info.plist')
    const stagedOutput = path.join(workDir, 'orca-notification-status')
    writeFileSync(plistPath, embeddedInfoPlist(bundleId), 'utf8')
    buildSwiftCliHelper({
      nativeDir: 'notification-status-macos',
      executable: 'orca-notification-status',
      argv: [
        ...(args.includes('--single-arch') ? ['--single-arch'] : []),
        '--output',
        stagedOutput
      ],
      linkerArgs: [
        '-Xlinker',
        '-sectcreate',
        '-Xlinker',
        '__TEXT',
        '-Xlinker',
        '__info_plist',
        '-Xlinker',
        plistPath
      ]
    })
    execFileSync('/usr/bin/codesign', ['--force', '-s', '-', '-i', bundleId, stagedOutput], {
      stdio: 'inherit'
    })
    renameSync(stagedOutput, outputPath)
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

// Keep the identifier in __TEXT,__info_plist for subsequent release signing.
function embeddedInfoPlist(identifier) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>${identifier}</string>
  <key>CFBundleName</key>
  <string>orca-notification-status</string>
</dict>
</plist>
`
}

if (
  process.platform === 'darwin' &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === import.meta.filename
) {
  buildNotificationStatus(process.argv.slice(2))
}
