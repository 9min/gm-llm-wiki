import { createRequire } from 'node:module'
import { buffer } from 'node:stream/consumers'
import { check } from './store.mjs'

const require = createRequire(import.meta.url)
const maxXML = 32 * 1024 * 1024

// Validate the package before unpacking it. Never extract paths to disk.
async function inspectOffice(bytes, word) {
  const archive = await require('yauzl').fromBufferPromise(bytes)
  let total = 0,
    main
  try {
    check(archive.entryCount <= 4096, '파일에 항목이 너무 많습니다. 나누어 가져오세요.')
    for await (const entry of archive.eachEntry()) {
      total += entry.uncompressedSize
      check(!entry.isEncrypted(), '암호를 해제한 복사본을 가져오세요.')
      check(
        total <= 80 * 1024 * 1024 && entry.uncompressedSize <= maxXML,
        '압축을 푼 문서가 너무 큽니다. 문서를 나누어 가져오세요.',
      )
      if (entry.fileName === (word ? 'word/document.xml' : 'xl/workbook.xml')) main = entry
    }
    check(main, '문서 형식과 확장자가 일치하지 않습니다.')
    if (word) return await buffer(await archive.openReadStreamPromise(main))
  } finally {
    archive.close()
  }
}

// Only visible Word body text. Ignore field instructions, revisions marked as
// deleted, headers, comments, embedded objects and external relationships.
function wordBody(xml, doc) {
  const { SaxesParser } = require('saxes')
  const parser = new SaxesParser({ xmlns: true })
  let text = '',
    heading = 0,
    reading = false,
    hidden = false,
    skip = 0
  let rows, row, cell
  const word = (tag) =>
    tag.uri.endsWith('/wordprocessingml/2006/main') || tag.uri.endsWith('/wordprocessingml/main')
  parser.on('doctype', () => check(false, '이 Word 문서의 XML 형식은 지원하지 않습니다.'))
  parser.on('opentag', (tag) => {
    if (skip) {
      skip++
      return
    }
    if (!word(tag)) return
    const name = tag.local
    const val = Object.values(tag.attributes).find((a) => a.local === 'val')?.value
    if (['del', 'moveFrom', 'drawing', 'object', 'pict'].includes(name)) skip = 1
    else if (name === 'r') hidden = false
    else if (name === 'vanish') hidden = !['0', 'false', 'off'].includes(val)
    else if (name === 't') reading = !hidden
    else if (name === 'tab' && !hidden) text += '\t'
    else if ((name === 'br' || name === 'cr') && !hidden) text += '\n'
    else if (name === 'pStyle') {
      const match = /^(?:heading|제목)\s*(\d)$/i.exec(val || '')
      if (match) heading = Number(match[1])
      else if (/^(title|제목)$/i.test(val || '')) heading = 1
    } else if (name === 'outlineLvl' && /^[0-5]$/.test(val)) heading = Number(val) + 1
    else if (name === 'tbl') {
      if (rows) {
        doc.warnings.add('표 안에 중첩된 표는 제외했습니다.')
        skip = 1
      } else rows = []
    } else if (name === 'tr') row = []
    else if (name === 'tc') cell = []
  })
  parser.on('closetag', (tag) => {
    if (skip) {
      skip--
      return
    }
    if (!word(tag)) return
    if (tag.local === 't') reading = false
    else if (tag.local === 'p') {
      if (text.trim()) {
        if (cell) cell.push(text.trim())
        else doc.paragraph(text, heading)
      }
      text = ''
      heading = 0
    } else if (tag.local === 'tc') {
      row.push(cell.join(' / '))
      cell = undefined
    } else if (tag.local === 'tr') {
      if (row.some(Boolean)) rows.push(row)
    } else if (tag.local === 'tbl') {
      doc.table(rows)
      rows = undefined
    }
  })
  parser.on('text', (value) => {
    if (reading && !skip) text += value
  })
  parser.write(new TextDecoder('utf-8', { fatal: true }).decode(xml)).close()
}

function spreadsheet(bytes, doc) {
  const { read, utils } = require('xlsx')
  const book = read(bytes, { type: 'buffer', cellStyles: true, cellHTML: false, cellNF: true })
  const hidden = () => doc.warnings.add('숨겨진 시트나 행·열은 제외했습니다.')
  for (const [i, name] of book.SheetNames.entries()) {
    if (book.Workbook?.Sheets?.[i]?.Hidden) {
      hidden()
      continue
    }
    const sheet = book.Sheets[name]
    if (!sheet || sheet['!type']) continue
    const cells = new Map(),
      columns = new Set()
    // Visit populated cells, never the (possibly enormous) declared range.
    for (const address of Object.keys(sheet)) {
      if (!/^[A-Z]+\d+$/.test(address)) continue
      const { r, c } = utils.decode_cell(address)
      if (sheet['!rows']?.[r]?.hidden || sheet['!cols']?.[c]?.hidden) {
        hidden()
        continue
      }
      const cell = sheet[address]
      let value
      if (cell.f && (cell.v == null || cell.t === 'z')) {
        doc.warnings.add(
          '저장된 계산값이 없는 수식은 표시하지 않았습니다. Excel에서 다시 계산 후 저장하세요.',
        )
        value = '(계산값 없음)'
      } else {
        value = (cell.w ?? utils.format_cell(cell)).trim().replace(/[\t\r\n]+/g, ' ')
      }
      if (!value) continue
      if (!cells.has(r)) cells.set(r, new Map())
      cells.get(r).set(c, value)
      columns.add(c)
    }
    if (!cells.size) continue
    check(
      cells.size * columns.size <= 250000,
      '시트의 행 또는 열이 너무 많습니다. 표를 나누어 가져오세요.',
    )
    const ordered = [...columns].sort((a, b) => a - b)
    const lines = [...cells].sort(([a], [b]) => a - b)
    const rows = lines.map(([, row]) => ordered.map((c) => row.get(c) || ''))
    // Workbooks often start with a merged title and a note above the field names.
    // Only move full-width, single-value rows if a tabular header follows.
    const merged = new Set(
      (sheet['!merges'] || [])
        .filter(({ s, e }) => s.r === e.r && s.c === ordered[0] && e.c >= ordered.at(-1) && e.c > s.c)
        .map(({ s }) => s.r),
    )
    const header = lines.findIndex(([r, row]) => row.size > 1 || !merged.has(r))
    doc.table(rows, name, header > 0 && lines[header][1].size > 1 ? header : 0)
  }
}

export async function parseOffice(ext, bytes, doc) {
  const legacy = ext === 'xls' || ext === 'doc'
  const ole = bytes.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1'
  if (legacy) {
    check(ole, '기존 Office 형식이 아닙니다. DOCX 또는 XLSX로 저장한 뒤 가져오세요.')
    if (ext === 'xls') spreadsheet(bytes, doc)
    else {
      const WordExtractor = require('word-extractor')
      const file = await new WordExtractor().extract(bytes)
      for (const part of file.getBody({ filterUnicode: false }).split(/\r?\n/)) doc.paragraph(part)
    }
  } else {
    check(!ole, '암호 또는 형식을 확인하세요. 암호를 해제한 복사본을 가져오세요.')
    const xml = await inspectOffice(bytes, ext === 'docx')
    if (xml) wordBody(xml, doc)
    else spreadsheet(bytes, doc)
  }
}
