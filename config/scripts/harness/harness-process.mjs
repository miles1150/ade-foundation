import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { runProcess } from '@orca/process-host'
import { resolvePnpmCliInvocation } from '../tool-invocation/pnpm-cli-invocation.mjs'

export const root = resolve(import.meta.dirname, '../../..')
export const { readProductConfig, desktopCommandName } = createRequire(import.meta.url)(
  '../../product-config.cjs'
)

export function args(options) {
  return parseArgs({ options, strict: true, args: process.argv.slice(2) }).values
}

export const stringOption = { type: 'string' }
export const booleanOption = { type: 'boolean' }

export function required(value, name) {
  if (!value) {
    throw new Error(`--${name} is required`)
  }
  return value
}

export function git(argv) {
  return execFileSync('git', argv, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
}

export function revision(ref) {
  return git(['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]).trim()
}

export function changePlan({ base, head }, { requireCheckout = true } = {}) {
  const checkoutHead = revision('HEAD')
  const headSha = head ? revision(head) : checkoutHead
  const baseSha = git(['merge-base', revision(required(base, 'base')), headSha]).trim()
  const dirty = git(['status', '--porcelain', '-z'])
  if (requireCheckout && head && (headSha !== checkoutHead || dirty)) {
    throw new Error('Run this command in a clean checkout of --head.')
  }
  const workingTree = !head && Boolean(dirty)
  const changed = git([
    'diff',
    '--name-only',
    '-z',
    '--diff-filter=ACMRT',
    baseSha,
    ...(workingTree ? [] : [headSha]),
    '--'
  ])
  const untracked = workingTree ? git(['ls-files', '--others', '--exclude-standard', '-z']) : ''
  return {
    base: baseSha,
    head: headSha,
    workingTree,
    changedPaths: [...new Set((changed + untracked).split('\0').filter(Boolean))]
  }
}

export async function run(program, argv, env = process.env) {
  const result = await runProcess({
    program,
    args: argv,
    cwd: root,
    env,
    stdio: 'inherit',
    timeoutMs: null
  })
  if (result.code !== 0) {
    throw new Error(
      `${program} ${argv.join(' ')} exited with ${result.code ?? result.signal ?? 'an error'}`
    )
  }
}

export function pnpm(argv, env = process.env) {
  const { command, prefixArgs } = resolvePnpmCliInvocation()
  return run(command, [...prefixArgs, ...argv], env)
}

export async function main(action) {
  try {
    await action()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
