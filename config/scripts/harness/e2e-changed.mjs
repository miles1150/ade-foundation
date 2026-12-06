import { existsSync } from 'node:fs'
import {
  hasWslSourceChange,
  selectPrE2eSpecs
} from '../workflow/source-routing/pr-e2e-source-routing.mjs'
import {
  args,
  booleanOption,
  changePlan,
  main,
  pnpm,
  run,
  stringOption
} from './harness-process.mjs'

await main(async () => {
  const options = args({ base: stringOption, head: stringOption, 'dry-run': booleanOption })
  const plan = changePlan(options, { requireCheckout: !options['dry-run'] })
  const specs = selectPrE2eSpecs(plan.changedPaths, console.error)
  const wsl = hasWslSourceChange(plan.changedPaths)
  console.log(
    JSON.stringify({
      base: plan.base,
      head: plan.head,
      workingTree: plan.workingTree,
      specs,
      wsl: wsl
        ? process.platform === 'win32'
          ? 'wsl_gate_required'
          : 'host_pending'
        : 'not_selected'
    })
  )
  if (options['dry-run'] || specs.length === 0) {
    return
  }
  const env = { ...process.env, ORCA_BACKGROUND_LAUNCH: '1' }
  const test = ['run', 'test:e2e', ...specs, '--workers=1']
  if (process.platform === 'linux' && !env.DISPLAY) {
    const { resolvePnpmCliInvocation } = await import('../tool-invocation/pnpm-cli-invocation.mjs')
    const xvfb = '/usr/bin/xvfb-run'
    if (!existsSync(xvfb)) {
      throw new Error('Install xvfb-run or provide a Linux display service for Electron E2E.')
    }
    const { command, prefixArgs } = resolvePnpmCliInvocation()
    await run(xvfb, ['-a', command, ...prefixArgs, ...test], env)
  } else {
    await pnpm(test, env)
  }
})
