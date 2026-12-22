// Run only in a clean, disposable Windows user profile with Node 24.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
if (process.platform !== 'win32' || !process.argv.includes('--disposable-profile'))
  throw Error('Requires a clean Windows x64 test profile and --disposable-profile')
const root = resolve(import.meta.dirname, '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json')))
const exe = join(root, 'AttendForge-Setup-' + version + '.exe')
const dest = join(process.env.LOCALAPPDATA, 'AttendForge')
const reg = String.raw`HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\AttendForge`
const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
function inspect(code) {
  return execFileSync(
    ps,
    ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + code],
    { encoding: 'utf8' },
  ).trim()
}
const shortcut = join(inspect("[Environment]::GetFolderPath('Programs')"), 'AttendForge.lnk')
const registered = () =>
  inspect("Test-Path -LiteralPath 'Registry::" + reg.replace('HKCU', 'HKEY_CURRENT_USER') + "'") ===
  'True'
if (existsSync(dest) || existsSync(shortcut) || registered())
  throw Error('Existing installation or files found. Use a disposable profile.')
const marker = join(dest, 'test-' + randomUUID() + '.attendforge')
const markerText = JSON.stringify({ fictional: true, id: randomUUID() })
function install() {
  execFileSync(exe, ['/S'], { timeout: 120000 })
  for (const f of ['AttendForge.html', 'THIRD-PARTY.txt'])
    assert.equal(Buffer.compare(readFileSync(join(dest, f)), readFileSync(join(root, f))), 0, f)
  assert.ok(existsSync(shortcut) && registered())
  assert.ok(existsSync(join(dest, 'AttendForge.exe')) && existsSync(join(dest, 'Uninstall.exe')))
  const regExe = join(process.env.SystemRoot, 'System32', 'reg.exe')
  assert.ok(
    execFileSync(regExe, ['query', reg, '/v', 'DisplayVersion'], { encoding: 'utf8' }).includes(version),
  )
}
install()
writeFileSync(marker, markerText, { flag: 'wx' })
install()
assert.equal(readFileSync(marker, 'utf8'), markerText)
execFileSync(join(dest, 'Uninstall.exe'), ['/S'], { timeout: 120000 })
for (
  let i = 0;
  i < 100 && (existsSync(join(dest, 'Uninstall.exe')) || existsSync(shortcut) || registered());
  i++
)
  await pause(300)
for (const name of ['AttendForge.exe', 'Uninstall.exe', 'AttendForge.html', 'THIRD-PARTY.txt'])
  assert.ok(!existsSync(join(dest, name)), name)
assert.ok(!existsSync(shortcut) && !registered())
assert.equal(readFileSync(marker, 'utf8'), markerText)
unlinkSync(marker)
rmdirSync(dest)
console.log(
  'Installation, same-version reinstall, removal, and preservation of the fictional project passed.',
)
