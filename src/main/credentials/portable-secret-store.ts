import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual
} from 'node:crypto'
import { chmod, lstat, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stageCredentialFile } from './credential-file-io'
import {
  readPrivateWindowsCredentialFile,
  hardenWindowsCredentialPath
} from '../../shared/secure-storage/windows-credential-file-io'
import type { SecretStore } from '../../shared/secure-storage/secret-store'

const MAGIC = Buffer.from([0, 65, 68, 69, 1])
const ID_BYTES = 16
const IV_BYTES = 12
const TAG_BYTES = 16
const KEY_BYTES = 32

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code
}

async function protectPath(path: string, directory: boolean): Promise<void> {
  const stats = await lstat(path)
  if (directory ? !stats.isDirectory() : !stats.isFile()) {
    throw new Error('Portable vault requires a private directory and regular files.')
  }
  if (process.platform === 'win32') {
    if (!(await hardenWindowsCredentialPath(path, directory, true))) {
      throw new Error('Portable vault permissions could not be restricted to this user.')
    }
    return
  }
  if (stats.uid !== process.getuid?.()) {
    throw new Error('Portable vault is owned by another user.')
  }
  const mode = directory ? 0o700 : 0o600
  if ((stats.mode & 0o7777) !== mode) {
    await chmod(path, mode)
  }
}

async function readRecord(path: string): Promise<string | null> {
  try {
    await protectPath(path, false)
    if ((await lstat(path)).size > 256) {
      throw new Error('Portable vault key record is invalid.')
    }
    const contents =
      process.platform === 'win32'
        ? await readPrivateWindowsCredentialFile(path, 256, true)
        : await readFile(path)
    if (!contents) {
      throw new Error('Portable vault key record disappeared while reading.')
    }
    return contents.toString('utf8').trim()
  } catch (error) {
    if (hasCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
}

async function publishOnce(path: string, contents: string): Promise<void> {
  try {
    if (
      !(await stageCredentialFile(path, contents, {
        durable: true,
        currentUserOnly: true,
        exclusive: true
      }))
    ) {
      throw new Error('Portable vault key record could not be saved privately.')
    }
  } catch (error) {
    if (!hasCode(error, 'EEXIST')) {
      throw error
    }
  }
}

function decodeKey(encoded: string): Buffer {
  const key = Buffer.from(encoded, 'base64')
  if (key.length !== KEY_BYTES || encoded !== key.toString('base64')) {
    throw new Error('Portable vault key must be 32 bytes encoded as standard base64.')
  }
  return key
}

async function loadKey(directory: string, appId: string, injectedKey: string | undefined) {
  const injected = injectedKey === undefined ? undefined : decodeKey(injectedKey)
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await protectPath(directory, true)
  const keyPath = join(directory, 'vault.key')
  const checkPath = join(directory, 'vault.check')
  let key = await readRecord(keyPath)
  if (key === null) {
    if ((await readRecord(checkPath)) === null) {
      await publishOnce(keyPath, (injected ?? randomBytes(KEY_BYTES)).toString('base64'))
    }
    key = await readRecord(keyPath)
  }
  if (key === null) {
    throw new Error('Portable vault key is missing. Restore vault.key from a backup.')
  }
  const decoded = decodeKey(key)
  if (injected && !timingSafeEqual(decoded, injected)) {
    throw new Error('Injected portable vault key does not match vault.key.')
  }

  const keyId = createHmac('sha256', decoded)
    .update(`ade-portable-vault/v1:${appId}`)
    .digest()
    .subarray(0, ID_BYTES)
  const check = `1:${keyId.toString('hex')}`
  if ((await readRecord(checkPath)) === null) {
    await publishOnce(checkPath, check)
  }
  if ((await readRecord(checkPath)) !== check) {
    throw new Error('Portable vault key does not match its verification record.')
  }
  return { key: decoded, header: Buffer.concat([MAGIC, keyId]) }
}

export function createPortableSecretStore(
  directory: string,
  appId: string,
  injectedKey = process.env.ADE_PORTABLE_VAULT_KEY
): SecretStore {
  let vault: Awaited<ReturnType<typeof loadKey>> | undefined
  let failure: Error | undefined
  const ready = loadKey(directory, appId, injectedKey).then(
    (loaded) => {
      vault = loaded
      return true
    },
    (error: unknown) => {
      failure = new Error(
        'Portable vault is unreadable. Restore its key and check its file permissions.',
        { cause: error }
      )
      return false
    }
  )
  const readyVault = () => {
    if (!vault) {
      throw failure ?? new Error('Portable vault has not loaded its key yet.')
    }
    return vault
  }
  return {
    // Legacy callers write plaintext when availability is false. A locked vault instead throws.
    isEncryptionAvailable: () => true,
    ready: () => ready,
    describeProtectionGap: () => failure?.message ?? null,
    assessProtection: () =>
      failure
        ? { level: 'unavailable', gap: failure.message }
        : { level: 'portable-file', gap: null },
    describeSealing: () =>
      failure ? { kind: 'none', reason: failure.message } : { kind: 'portable-file' },
    encryptString(plainText) {
      const { key, header } = readyVault()
      const iv = randomBytes(IV_BYTES)
      const cipher = createCipheriv('aes-256-gcm', key, iv)
      cipher.setAAD(header)
      const ciphertext = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
      return Buffer.concat([header, iv, cipher.getAuthTag(), ciphertext])
    },
    decryptString(envelope) {
      const { key, header } = readyVault()
      const tagOffset = header.length + IV_BYTES
      const dataOffset = tagOffset + TAG_BYTES
      if (envelope.length < dataOffset || !envelope.subarray(0, header.length).equals(header)) {
        throw new Error('Portable vault record uses a different key or unsupported format.')
      }
      const decipher = createDecipheriv(
        'aes-256-gcm',
        key,
        envelope.subarray(header.length, tagOffset)
      )
      decipher.setAAD(header)
      decipher.setAuthTag(envelope.subarray(tagOffset, dataOffset))
      return Buffer.concat([
        decipher.update(envelope.subarray(dataOffset)),
        decipher.final()
      ]).toString('utf8')
    }
  }
}
