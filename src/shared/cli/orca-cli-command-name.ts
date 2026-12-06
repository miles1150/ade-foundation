import { product } from '../product/product-config'
import { desktopCommandName } from '../product/product-schema'
import { getAppEnvironment, hasAppEnvironment } from '../app-lifecycle/app-environment'

export function getOrcaCliCommandNameForPlatform(platform: NodeJS.Platform): string {
  const name = desktopCommandName(product, platform)
  return platform === 'win32' ? `${name}.cmd` : name
}

/** The GNOME-conflict `orca-ide` rename is desktop-only: SSH relays and headless Orca servers put plain `orca` on PATH. */
export function skipsLinuxOrcaCliRename(isRemote: boolean | undefined): boolean {
  if (isRemote) {
    return true
  }
  // Only a headless server publishes its own launcher; Windows ones (WSL launches) keep the rename.
  const launcher = hasAppEnvironment() ? getAppEnvironment().getCliLauncherPath?.() : null
  return launcher?.endsWith(`/${product.applicationName}`) ?? false
}
