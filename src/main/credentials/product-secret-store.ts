import { homedir } from 'node:os'
import { join } from 'node:path'
import { product } from '../../shared/product/product-config'
import type { ProductConfig } from '../../shared/product/product-schema'
import type { SecretStore } from '../../shared/secure-storage/secret-store'
import { createPortableSecretStore } from './portable-secret-store'

export function createProductSecretStore<T extends SecretStore>(
  createPlatformStore: () => T,
  config: ProductConfig = product,
  home = homedir()
): SecretStore | T {
  if (config.secretStorageMode === 'portable-file') {
    return createPortableSecretStore(join(home, config.dataFolderName, 'credentials'), config.appId)
  }
  return createPlatformStore()
}
