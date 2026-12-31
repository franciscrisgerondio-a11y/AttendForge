import JSZip from 'jszip'
const xml = (v) =>
  String(v ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
export async function workbook(matrix) {
  const z = new JSZip(),
    ns = 'http://schemas.openxmlformats.org/',
    rel = ns + 'officeDocument/2006/relationships',
    sheet = ns + 'spreadsheetml/2006/main'
  const add = (name, content) => z.file(name, '<?xml version="1.0" encoding="UTF-8"?>' + content)
  add(
    '[Content_Types].xml',
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  )
  const link = (file, kind, target) =>
    add(
      file,
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        rel +
        '/' +
        kind +
        '" Target="' +
        target +
        '"/></Relationships>',
    )
  link('_rels/.rels', 'officeDocument', 'xl/workbook.xml')
  link('xl/_rels/workbook.xml.rels', 'worksheet', 'worksheets/sheet1.xml')
  add(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      sheet +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Attendance" sheetId="1" r:id="rId1"/></sheets></workbook>',
  )
  add(
    'xl/worksheets/sheet1.xml',
    '<worksheet xmlns="' +
      sheet +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="24" width="21" customWidth="1"/></cols><sheetData>' +
      matrix
        .map(
          (row) =>
            '<row>' +
            row
              .map((v) =>
                Number.isFinite(v)
                  ? '<c><v>' + v + '</v></c>'
                  : '<c t="inlineStr"><is><t xml:space="preserve">' + xml(v) + '</t></is></c>',
              )
              .join('') +
            '</row>',
        )
        .join('') +
      '</sheetData></worksheet>',
  )
  return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
