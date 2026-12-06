import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { isDirectInvocation } from '../tool-invocation/script-entry-detection.mjs'
import {
  args,
  desktopCommandName,
  main,
  readProductConfig,
  required,
  run,
  stringOption
} from './harness-process.mjs'
import { packageDigest } from './package-digest.mjs'

function artifactPath(root, name) {
  const path = resolve(root, name)
  const rel = relative(root, path)
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Artifact must be inside the manifest directory: ${name}`)
  }
  return path
}

function requireFile(path, executable = false) {
  const stat = statSync(path)
  if (!stat.isFile() || !stat.size || (executable && !(stat.mode & 0o111))) {
    throw new Error(`Missing or invalid package file: ${path}`)
  }
}

function readMacInfo(app, key) {
  return execFileSync(
    '/usr/bin/plutil',
    ['-extract', key, 'raw', '-o', '-', join(app, 'Contents', 'Info.plist')],
    { encoding: 'utf8' }
  ).trim()
}

export async function checkPackage(manifestPath) {
  const root = dirname(resolve(manifestPath))
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const { product, platform } = manifest
  if (
    manifest.version !== 1 ||
    !['darwin', 'win32', 'linux'].includes(platform) ||
    !Array.isArray(manifest.artifacts) ||
    !manifest.artifacts.some(({ path }) => path === manifest.app)
  ) {
    throw new Error('Invalid package manifest.')
  }
  if (platform !== process.platform) {
    throw new Error(`host_pending: packaging checks for ${platform} require that host`)
  }
  for (const { path, sha256, bytes } of manifest.artifacts) {
    const digest = await packageDigest(artifactPath(root, path))
    if (digest.bytes !== bytes || digest.sha256 !== sha256) {
      throw new Error(`Package checksum mismatch: ${path}`)
    }
  }
  const app = artifactPath(root, manifest.app)
  const resources =
    platform === 'darwin' ? join(app, 'Contents', 'Resources') : join(app, 'resources')
  const packagedProduct = readProductConfig(join(resources, 'product.json'))
  if (JSON.stringify(product) !== JSON.stringify(packagedProduct)) {
    throw new Error('Packaged product.json differs from the manifest.')
  }
  const command = desktopCommandName(packagedProduct, platform)
  requireFile(join(resources, 'app.asar'))
  requireFile(join(resources, 'app.asar.unpacked', 'out', 'cli', 'index.js'))
  requireFile(
    join(resources, 'bin', platform === 'win32' ? `${command}.cmd` : command),
    platform !== 'win32'
  )
  if (platform === 'darwin') {
    if (
      readMacInfo(app, 'CFBundleIdentifier') !== packagedProduct.appId ||
      readMacInfo(app, 'CFBundleURLTypes.0.CFBundleURLSchemes.0') !== product.urlProtocol
    ) {
      throw new Error('macOS bundle identifier or URL protocol differs from product.json.')
    }
    const executable = join(app, 'Contents', 'MacOS', readMacInfo(app, 'CFBundleExecutable'))
    requireFile(executable, true)
    const slices = execFileSync('/usr/bin/lipo', ['-archs', executable], {
      encoding: 'utf8'
    })
      .trim()
      .split(/\s+/)
    const expectedSlice = manifest.arch === 'x64' ? 'x86_64' : manifest.arch
    if (!slices.includes(expectedSlice)) {
      throw new Error(`macOS app is missing architecture ${expectedSlice}.`)
    }
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app])
  } else if (platform === 'win32') {
    requireFile(join(resources, 'bin', `${command}.exe`))
    requireFile(join(app, `${product.productName}.exe`))
  } else {
    requireFile(join(app, command), true)
    requireFile(join(resources, 'package-type'))
  }
  console.log(
    JSON.stringify({
      status: 'passed',
      platform,
      appId: product.appId,
      command,
      manifest: manifestPath
    })
  )
}

if (isDirectInvocation(import.meta.url, process.argv[1])) {
  await main(async () => {
    const options = args({ manifest: stringOption })
    await checkPackage(required(options.manifest, 'manifest'))
  })
}
