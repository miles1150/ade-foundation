import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  args,
  changePlan,
  main,
  pnpm,
  readProductConfig,
  stringOption
} from './harness-process.mjs'

const generatedChecks = [
  'verify:product-config',
  'verify:bundled-plugin-index',
  'verify:acp-protocol',
  'verify:rpc-params-catalog',
  'verify:bundled-skill-guides',
  'verify:plugin-authoring-skill-references',
  'verify:skill-bundle-manifest',
  'verify:localization-catalog'
]

await main(async () => {
  const options = args({
    base: stringOption,
    head: stringOption,
    scope: stringOption,
    'json-out': stringOption,
    'md-out': stringOption
  })
  const scope = options.scope ?? 'changed'
  if (scope !== 'changed' && scope !== 'full') {
    throw new Error('--scope must be changed or full')
  }
  const plan = changePlan(options)
  const report = {
    ...plan,
    scope,
    host: { platform: process.platform, arch: process.arch },
    product: readProductConfig(),
    steps: [],
    pending: Object.fromEntries([
      ...['darwin', 'linux', 'win32'].map((platform) => [
        `package:${platform}`,
        platform === process.platform ? 'not_run' : 'host_pending'
      ]),
      ['wsl-e2e', process.platform === 'win32' ? 'not_run' : 'host_pending']
    ])
  }
  const env = { ...process.env, ORCA_CODE_QUALITY_BASE: plan.base }
  const checks =
    scope === 'changed'
      ? [['check:changed', `--base=${plan.base}`, '--timeout=14']]
      : [['lint'], ['check:ratchets'], ['typecheck'], ['test:node', '--maxWorkers=2']]
  checks.push(...generatedChecks.map((name) => [name]))
  for (const argv of checks) {
    const started = performance.now()
    try {
      await pnpm(['run', ...argv], env)
      report.steps.push({
        command: argv.join(' '),
        status: 'passed',
        durationMs: Math.round(performance.now() - started)
      })
    } catch (error) {
      report.steps.push({
        command: argv.join(' '),
        status: 'failed',
        durationMs: Math.round(performance.now() - started)
      })
      console.error(error.message)
      process.exitCode = 1
    }
  }
  const json = `${JSON.stringify(report, null, 2)}\n`
  const markdown = [
    '# ADE harness verification',
    '',
    `- Host: ${process.platform}-${process.arch}`,
    `- Base: \`${report.base}\``,
    `- Head: \`${report.head}\`${report.workingTree ? ' plus working-tree changes' : ''}`,
    `- Product: ${report.product.productName} (\`${report.product.appId}\`)`,
    `- Scope: ${scope}`,
    '',
    '| Command | Status | Duration (ms) |',
    '| --- | --- | ---: |',
    ...report.steps.map(
      ({ command, status, durationMs }) =>
        `| \`${String(command)}\` | ${String(status)} | ${String(durationMs)} |`
    ),
    '',
    ...Object.entries(report.pending).map(([gate, status]) => `- \`${gate}\` — ${status}`),
    ''
  ].join('\n')
  for (const [path, text] of [
    [options['json-out'], json],
    [options['md-out'], markdown]
  ]) {
    if (path) {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, text)
    }
  }
  console.log(json)
})
