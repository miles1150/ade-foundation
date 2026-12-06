import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

import SyncDatabase from '../../../../sqlite/sync-database'
import { KeyedJsonRowCache } from '../../../../sqlite/row-cache/keyed-json-row-cache'
import { lastStatusDatabasePath } from '../../last-status-store'
import { assemble, LAST_STATUS_SCHEMA_VERSION } from '../../last-status-saved-rows'

/** What a restart restores, in the last-status file shape, read straight from the saved rows. */
export function readSavedStatus(lastStatusPath: string): string {
  const cache = new KeyedJsonRowCache(lastStatusDatabasePath(lastStatusPath), {
    schemaVersion: LAST_STATUS_SCHEMA_VERSION
  })
  try {
    const loaded = cache.load(() => null)
    if (loaded.kind === 'unavailable') {
      throw loaded.error
    }
    const { agentExits, ...file } = assemble(loaded.rows)
    return JSON.stringify(agentExits.length > 0 ? { ...file, agentExits } : file)
  } finally {
    cache.close()
  }
}

export function hasSavedStatus(lastStatusPath: string): boolean {
  if (!existsSync(lastStatusDatabasePath(lastStatusPath))) {
    return false
  }
  return Object.keys(JSON.parse(readSavedStatus(lastStatusPath)).entries).length > 0
}

/** Another connection holding the write lock, as a second process would. */
export function holdSavedStatusLock(lastStatusPath: string): () => void {
  mkdirSync(dirname(lastStatusPath), { recursive: true })
  const db = new SyncDatabase(lastStatusDatabasePath(lastStatusPath))
  db.exec('BEGIN EXCLUSIVE')
  return () => {
    db.exec('ROLLBACK')
    db.close()
  }
}
