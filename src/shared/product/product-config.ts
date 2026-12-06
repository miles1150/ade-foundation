import { DEFAULT_PRODUCT_CONFIG } from './product-config-data'
import { parseProductConfig } from './product-schema'

declare const ADE_COMPILED_PRODUCT: unknown

export const product = parseProductConfig(
  // oxlint-disable-next-line unicorn/no-typeof-undefined -- Unbundled entry points do not declare a build-time constant.
  typeof ADE_COMPILED_PRODUCT === 'undefined' ? DEFAULT_PRODUCT_CONFIG : ADE_COMPILED_PRODUCT
)

export const productCapabilities = Object.freeze({
  productName: product.productName,
  applicationName: product.applicationName,
  publicCloudEnabled: product.publicCloudEnabled,
  autoUpdateEnabled: product.autoUpdateEnabled,
  secretStorageMode: product.secretStorageMode
})

export function requirePublicCloud(): void {
  if (!product.publicCloudEnabled) {
    throw new Error('public_cloud_unavailable: public cloud is disabled for this product')
  }
}
