import { chmodSync, cpSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { product } from '../../shared/product/product-config'
import {
  hardenedDaclSddl,
  findPrivateDaclViolation,
  LOCAL_SYSTEM_SID
} from '../../shared/secure-storage/windows-secure-dacl'
import { writeSecureFile } from '../../shared/secure-storage/secure-file'
import { createProductSecretStore } from './product-secret-store'

const temporary: string[] = []
const config = { ...product, secretStorageMode: 'portable-file' } as const
const key = Buffer.alloc(32, 12).toString('base64')

function home(): string {
  const path = mkdtempSync(join(tmpdir(), 'ade-vault-test-'))
  temporary.push(path)
  return path
}

function credentials(homePath: string): string {
  return join(homePath, config.dataFolderName, 'credentials')
}

async function host(homePath: string) {
  const store = createProductSecretStore(
    () => {
      throw new Error('OS keychain must not initialize')
    },
    config,
    homePath
  )
  await store.ready?.()
  return store
}

afterEach(() => {
  for (const path of temporary.splice(0)) {
    rmSync(path, { recursive: true, force: true })
  }
})

it('opens a copied vault in both product hosts and preserves ciphertext after key loss', async () => {
  const source = home()
  const [desktop, orcad] = await Promise.all([host(source), host(source)])
  const record = desktop.encryptString('desktop credential')
  expect(orcad.decryptString(record)).toBe('desktop credential')
  const destination = home()
  const ciphertext = join(credentials(source), 'copied-credential.enc')
  const fromOrcad = orcad.encryptString('orcad credential')
  writeSecureFile(ciphertext, fromOrcad.toString('base64'), {
    currentUserOnly: true,
    durable: true
  })
  cpSync(credentials(source), credentials(destination), { recursive: true })
  const copied = join(credentials(destination), 'copied-credential.enc')
  const original = readFileSync(copied)
  const keyFile = join(credentials(destination), 'vault.key')
  if (process.platform !== 'win32') {
    chmodSync(keyFile, 0o644)
  }
  const restored = await host(destination)
  expect(restored.decryptString(Buffer.from(original.toString(), 'base64'))).toBe(
    'orcad credential'
  )
  if (process.platform !== 'win32') {
    expect(statSync(keyFile).mode & 0o777).toBe(0o600)
    expect(statSync(copied).mode & 0o777).toBe(0o600)
    expect(statSync(credentials(destination)).mode & 0o777).toBe(0o700)
  }
  const tampered = Buffer.from(fromOrcad)
  tampered[tampered.length - 1] ^= 1
  expect(() => restored.decryptString(tampered)).toThrow()
  const different = await host(home())
  expect(() => different.decryptString(fromOrcad)).toThrow('different key')
  writeSecureFile(keyFile, key, { currentUserOnly: true })
  expect((await host(destination)).describeProtectionGap()).toMatch(/unreadable/)
  rmSync(keyFile)
  const locked = await host(destination)
  expect(locked.isEncryptionAvailable()).toBe(true)
  expect(() => locked.encryptString('replacement')).toThrow('unreadable')
  expect(readFileSync(copied)).toEqual(original)
})

it('requires a Windows vault DACL limited to the current user', () => {
  const sid = 'S-1-5-21-10-20-30-1001'
  expect(hardenedDaclSddl(sid, true, true)).toBe('D:P(A;OICI;FA;;;S-1-5-21-10-20-30-1001)')
  expect(
    findPrivateDaclViolation(
      {
        protected: true,
        aces: [{ type: 0, flags: 0, mask: 0x1f01ff, sid: LOCAL_SYSTEM_SID }]
      },
      sid,
      true
    )
  ).toBe('unexpected rule for S-1-5-18')
})
