import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript-api'
import { expect, it } from 'vitest'

const permitted = new Set([
  'main/host/electron-secret-store.ts',
  'main/host/safe-storage-availability.ts',
  'main/mcp-servers/mcp-server-set-key-secret.ts'
])

it('keeps Electron secret storage behind the host adapter', () => {
  const root = resolve('src')
  const findings: string[] = []
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    const path = file.replaceAll('\\', '/')
    if (
      !/\.[cm]?tsx?$/.test(path) ||
      /\.(?:test|spec|d)\.[cm]?tsx?$/.test(path) ||
      permitted.has(path) ||
      !/^(?:main|shared|cli|preload)\//.test(path)
    ) {
      continue
    }
    const text = readFileSync(resolve(root, path), 'utf8')
    if (!/safeStorage|guardedSafeStorage|ElectronSecretStore/.test(text)) {
      continue
    }
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
    function scan(node: ts.Node): void {
      if (
        (ts.isNewExpression(node) &&
          node.expression.getText(source).endsWith('ElectronSecretStore')) ||
        (ts.isImportSpecifier(node) &&
          /^(?:safeStorage|guardedSafeStorage|ElectronSecretStore)$/.test(
            (node.propertyName ?? node.name).text
          )) ||
        ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
          /(?:^|\.)(?:safeStorage|guardedSafeStorage)(?:\.|\[)/.test(node.getText(source)))
      ) {
        findings.push(path)
      }
      ts.forEachChild(node, scan)
    }
    scan(source)
  }
  expect([...new Set(findings)]).toEqual([])
})
