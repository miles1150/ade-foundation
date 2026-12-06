const { readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const {
  parseProductConfig,
  desktopCommandName
} = require('../src/shared/product/product-schema.ts')

const defaultProductPath = resolve(__dirname, '../product.json')

function readProductConfig(path = process.env.ADE_PRODUCT_CONFIG_PATH || defaultProductPath) {
  return parseProductConfig(JSON.parse(readFileSync(path, 'utf8')))
}

function productBuildDefines() {
  return { ADE_COMPILED_PRODUCT: JSON.stringify(readProductConfig()) }
}

module.exports = { defaultProductPath, readProductConfig, productBuildDefines, desktopCommandName }

if (require.main === module) {
  const source = resolve(__dirname, '../src/shared/product/product-config-data.ts')
  const canonical = readProductConfig(defaultProductPath)
  if (process.argv[2] === '--write') {
    writeFileSync(
      source,
      '// Generated from product.json for unbundled runtime entry points.\n' +
        `export const DEFAULT_PRODUCT_CONFIG = ${JSON.stringify(canonical, null, 2)}\n`
    )
  } else {
    const { DEFAULT_PRODUCT_CONFIG } = require(source)
    if (JSON.stringify(DEFAULT_PRODUCT_CONFIG) !== JSON.stringify(canonical)) {
      throw new Error(
        'Update runtime product defaults with node config/product-config.cjs --write.'
      )
    }
  }
}
