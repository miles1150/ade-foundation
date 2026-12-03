import { readFileSync } from 'node:fs'

const root = new URL('../../../../', import.meta.url)
const desktopFile = 'src/renderer/src/assets/main.css'
const mobileFile = 'mobile/src/theme/mobile-theme.ts'
const semanticTokens = [
  'background',
  'foreground',
  'card',
  'popover',
  'primary',
  'secondary',
  'muted',
  'accent',
  'destructive',
  'border',
  'ring',
  'agent-question',
  'agent-working',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5'
]
const securityTokens = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'border',
  'input',
  'ring',
  'floating-surface',
  'dialog-surface'
]

function cssTokens(css, selector) {
  const tokens = new Map()
  for (const [, selectors, body] of css.matchAll(/(?:^|\n)([^\s{}][^{};]*?)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some((item) => item.trim() === selector)) {
      continue
    }
    for (const [, name, value] of body.matchAll(/(?:^|;)\s*(--[\w-]+)\s*:\s*([^;]*)(?=;|$)/g)) {
      tokens.set(name, value.trim())
    }
  }
  return tokens
}

function paletteKeys(source, name) {
  const body = source.match(
    new RegExp(`^const ${name}(?:: \\w+)?\\s*=\\s*\\{([^{}]*)\\}`, 'm')
  )?.[1]
  const keys = new Set()
  for (const line of body?.trim().split('\n') ?? []) {
    if (!line.trim()) {
      continue
    }
    const property = line.match(
      /^\s*([\w$]+|'[\w$-]+'|"[\w$-]+")\s*:\s*(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*,?\s*$/
    )
    const key = property?.[1].replace(/^['"]|['"]$/g, '')
    if (!key || keys.has(key)) {
      throw new Error(
        `${mobileFile}: ${name} has an invalid or duplicate color property: ${line.trim()}`
      )
    }
    keys.add(key)
  }
  return keys
}

const css = readFileSync(new URL(desktopFile, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const light = cssTokens(css, ':root')
const dark = cssTokens(css, '.dark')
const security = cssTokens(css, '.plugin-security-chrome')
const errors = []

for (const name of semanticTokens) {
  const token = `--${name}`
  if (!light.get(token)) {
    errors.push(`${desktopFile}: :root is missing ${token}`)
  }
  // The dark spinner shares the root hue; the dark label uses --agent-working-text.
  if (!dark.get(token) && name !== 'agent-working') {
    errors.push(`${desktopFile}: .dark is missing ${token}`)
  }
}

for (const name of securityTokens) {
  const token = `--orca-security-${name}`
  for (const [selector, tokens] of Object.entries({ ':root': light, '.dark': dark })) {
    if (!tokens.get(token)) {
      errors.push(`${desktopFile}: ${selector} is missing ${token}`)
    }
  }
  if (security.get(`--${name}`) !== `var(${token})`) {
    errors.push(`${desktopFile}: .plugin-security-chrome must bind --${name} to ${token}`)
  }
}

const mobile = readFileSync(new URL(mobileFile, root), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/[^\n]*/gm, '')
const lightKeys = paletteKeys(mobile, 'lightColors')
const darkKeys = paletteKeys(mobile, 'darkColors')
for (const { name, keys, other } of [
  { name: 'lightColors', keys: lightKeys, other: darkKeys },
  { name: 'darkColors', keys: darkKeys, other: lightKeys }
]) {
  if (keys.size === 0) {
    errors.push(`${mobileFile}: ${name} must declare a nonempty palette`)
  }
  const missing = [...other].filter((key) => !keys.has(key)).sort()
  if (missing.length > 0) {
    errors.push(`${mobileFile}: ${name} is missing ${missing.join(', ')}`)
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`ADE design tokens verified (${lightKeys.size} mobile colors).`)
}
