import { product } from '../../../../shared/product/product-config'
import { homedir } from 'node:os'
import { join } from 'node:path'

// Parallel Orca instances must share one user-wide script path.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return join(homedir(), product.dataFolderName, 'agent-hooks', scriptFileName)
}
