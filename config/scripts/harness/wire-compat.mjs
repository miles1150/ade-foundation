import { readDaemonProtocolRevisionFacts } from '../daemon-protocol/schema-facts/daemon-protocol-revision-facts.mjs'
import { selectLatestStableReleaseTag } from '../release/versioning/stable-release-tags.mjs'
import {
  args,
  booleanOption,
  changePlan,
  git,
  main,
  pnpm,
  revision,
  root,
  stringOption
} from './harness-process.mjs'

// The workspace identity downgrade suite pins this release independently of the latest tag.
const WORKTREE_IDENTITY_DOWNGRADE_RELEASE_TAG = 'v1.4.199'

await main(async () => {
  const options = args({
    base: stringOption,
    'baseline-tag': stringOption,
    'allow-missing-baseline': booleanOption
  })
  const plan = changePlan(options)
  const tag =
    options['baseline-tag'] ??
    selectLatestStableReleaseTag(git(['tag', '--list', 'v[0-9]*']).trim().split('\n'))
  const baseline = tag ? `refs/tags/${tag}` : null
  let requiredRef = baseline
  try {
    if (!baseline || revision(baseline) === plan.head) {
      throw new Error('A historical release tag distinct from HEAD is required.')
    }
    readDaemonProtocolRevisionFacts(root, baseline)
    requiredRef = `refs/tags/${WORKTREE_IDENTITY_DOWNGRADE_RELEASE_TAG}`
    if (revision(requiredRef) === plan.head) {
      throw new Error('The downgrade test requires its historical source snapshot.')
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        status: 'blocked_missing_baseline_tag',
        tag,
        requiredRef,
        message: error.message
      })
    )
    if (!options['allow-missing-baseline']) {
      process.exitCode = 1
    }
    return
  }
  const env = { ...process.env, ORCA_CROSS_VERSION_BASELINE_REF: baseline }
  await pnpm(['run', 'check:daemon-protocol-crossing'], env)
  await pnpm(['run', 'check:runtime-launcher-protocol-ratchet', '--base', plan.base], env)
  await pnpm(['run', 'test:node', 'tests/e2e/cross-version-wire/', '--maxWorkers=2'], env)
})
