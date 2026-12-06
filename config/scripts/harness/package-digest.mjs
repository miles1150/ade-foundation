import { createHash } from 'node:crypto'
import { createReadStream, lstatSync, readlinkSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export async function packageDigest(path) {
  const hash = createHash('sha256')
  let bytes = 0
  async function entry(file, name) {
    const stat = lstatSync(file)
    if (stat.isSymbolicLink()) {
      hash.update(JSON.stringify([name, 'symlink', readlinkSync(file)]))
    } else if (stat.isDirectory()) {
      hash.update(JSON.stringify([name, 'directory']))
      for (const item of readdirSync(file).sort()) {
        await entry(join(file, item), `${name}/${item}`)
      }
    } else if (stat.isFile()) {
      if (name) {
        hash.update(JSON.stringify([name, stat.size, stat.mode & 0o111]))
      }
      for await (const chunk of createReadStream(file)) {
        bytes += chunk.length
        hash.update(chunk)
      }
    } else {
      throw new Error(`Unexpected package entry: ${file}`)
    }
  }
  await entry(path, '')
  if (bytes === 0) {
    throw new Error(`Empty package artifact: ${path}`)
  }
  return { bytes, sha256: hash.digest('hex') }
}
