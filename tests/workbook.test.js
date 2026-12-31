import { test } from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { workbook } from '../src/workbook.js'
test('Workbook is zipped and user text remains literal', async () => {
  const zip = await JSZip.loadAsync(
    await workbook([
      ['ID', 'Name'],
      ['001', '=SUM(2)&<'],
    ]),
  )
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string')
  assert.match(xml, /001/)
  assert.match(xml, /=SUM\(2\)&amp;&lt;/)
  assert.ok(!xml.includes('<f>'))
})
