export type ProductConfig = Readonly<{
  productName: string
  applicationName: string
  appId: string
  dataFolderName: string
  userDataDirName: string
  urlProtocol: string
  socketPrefix: string
  publicCloudEnabled: boolean
  autoUpdateEnabled: boolean
  secretStorageMode: 'os-keychain' | 'portable-file'
}>

type ProductInput = { [Field in keyof ProductConfig]?: unknown }

function isProductInput(input: unknown): input is ProductInput {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
}

const pathSegment = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,62}$/
const reservedWindowsName = /^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i
const commandName = /^[a-z][a-z0-9-]{0,31}$/

function safePathSegment(value: string): boolean {
  return pathSegment.test(value) && !/[ .]$/.test(value) && !reservedWindowsName.test(value)
}

function field(
  input: ProductInput,
  name: keyof ProductConfig,
  valid: (value: string) => boolean
): string {
  const value = input[name]
  if (typeof value !== 'string' || !valid(value)) {
    throw new Error(`Invalid product.json field: ${name}`)
  }
  return value
}

function flag(input: ProductInput, name: 'publicCloudEnabled' | 'autoUpdateEnabled'): boolean {
  const value = input[name]
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid product.json field: ${name}`)
  }
  return value
}

export function parseProductConfig(input: unknown): ProductConfig {
  if (!isProductInput(input)) {
    throw new Error('product.json must contain an object')
  }
  const mode = input.secretStorageMode
  if (mode !== 'os-keychain' && mode !== 'portable-file') {
    throw new Error('Invalid product.json field: secretStorageMode')
  }
  return Object.freeze({
    productName: field(input, 'productName', safePathSegment),
    applicationName: field(
      input,
      'applicationName',
      (value) => commandName.test(value) && !reservedWindowsName.test(value)
    ),
    appId:
      input.appId === undefined
        ? 'com.stablyai.orca'
        : field(
            input,
            'appId',
            (value) => value.length <= 100 && /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(value)
          ),
    dataFolderName: field(
      input,
      'dataFolderName',
      (value) => value.startsWith('.') && safePathSegment(value.slice(1))
    ),
    userDataDirName: field(input, 'userDataDirName', safePathSegment),
    urlProtocol: field(input, 'urlProtocol', commandName.test.bind(commandName)),
    socketPrefix: field(input, 'socketPrefix', (value) => /^[a-z][a-z0-9-]{0,15}$/.test(value)),
    publicCloudEnabled: flag(input, 'publicCloudEnabled'),
    autoUpdateEnabled: flag(input, 'autoUpdateEnabled'),
    secretStorageMode: mode
  })
}

export function desktopCommandName(product: ProductConfig, platform: string): string {
  return platform === 'linux' && product.applicationName === 'orca'
    ? 'orca-ide'
    : product.applicationName
}
