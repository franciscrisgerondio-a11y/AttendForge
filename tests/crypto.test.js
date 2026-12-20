import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('offline vault and backup require a matching passphrase and reject corrupted data', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'af-test-'))
  try {
    const out = join(dir, 'vault.cjs')
    await build({
      entryPoints: ['src/scanner.jsx'],
      bundle: true,
      platform: 'node',
      outfile: out,
      format: 'cjs',
    })
    const { seal, unseal } = await import(pathToFileURL(out))
    const sample = { entries: [{ number: 'AF-student', ts: 17 }] }
    const pass = 'example phrase abc',
      box = await seal(pass, sample)
    assert.ok(!JSON.stringify(box).includes('AF-student'))
    assert.deepEqual(await unseal(pass, box), sample)
    await assert.rejects(unseal('other passphrase', box))
    await assert.rejects(unseal(pass, { ...box, text: box.text.slice(4) }))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
