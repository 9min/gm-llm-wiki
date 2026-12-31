import { check, Problem } from './store.mjs'
import { parseOffice } from './office.mjs'
import { parsePDF } from './pdf.mjs'

const limit = 1024 * 1024
const clean = (value) =>
  value
    .replace(/\r\n?/g, '\n')
    .replace(/[\x00-\x08\x0b-\x1f]/g, ' ')
    .trim()
const escape = (value) =>
  value
    .replace(/[\\|*_\x60[\]~<>#]/g, '\\$&')
    .replace(/^[-+] /gm, '\\$&')
    .replace(/^(\d+)\. /gm, '$1\\. ')

function document(format) {
  const raw = [],
    sections = [],
    warnings = new Set()
  const quotes = new Map()
  let size = 0,
    page = ''
  function add(text, markdown) {
    const content = clean(text)
    if (!content) return
    size += Buffer.byteLength(content) + (raw.length ? 2 : 0)
    check(size <= limit, '추출한 글이 1 MB를 넘습니다. 문서를 나누어 가져오세요.')
    raw.push(content)
    sections.push(markdown)
  }
  function paragraph(text, heading = 0) {
    const value = clean(text)
    add(
      value,
      (heading ? '#'.repeat(Math.min(heading + 1, 6)) + ' ' : '') +
        escape(value).replaceAll('\n', '  \n'),
    )
    if (heading && format === 'PDF') page = value
    // Surface verbatim excerpts in long documents even when AI is off.
    if (heading || quotes.size === 5) return
    for (const line of value.split(/\n+|(?<=[.!?。])\s+/)) {
      const sentence = line.trim()
      if (
        sentence.length >= 10 &&
        sentence.length <= 200 &&
        /담당|결정|확정|기한|마감|일정|예정|deadline|decision|due date/i.test(sentence)
      )
        quotes.set(sentence, page)
      if (quotes.size === 5) break
    }
  }
  function table(rows, label = '', headerIndex = 0) {
    if (!rows.length) return
    const width = rows.reduce((n, row) => Math.max(row.length, n), 0)
    if (!width) return
    const columns = Math.min(30, width)
    const preview = rows
      .slice(headerIndex, headerIndex + 101)
      .map(
        (row) =>
          '| ' +
          Array.from({ length: columns }, (_, i) => escape(row[i] || '').replace(/\n/g, ' / ')).join(
            ' | ',
          ) +
          ' |',
      )
    preview.splice(1, 0, '|' + ' --- |'.repeat(columns))
    const note =
      width > columns || rows.length - headerIndex > 101
        ? '\n\n> 표의 앞부분만 표시했습니다. 연결된 원본 자료에서 전체 값을 확인하세요.'
        : ''
    const header = label
      ? '## ' + escape(label) + '\n\n' + rows.length + '행 · ' + width + '열\n\n'
      : ''
    const intro = rows
      .slice(0, headerIndex)
      .map((row) => escape(row.find(Boolean)) + '\n\n')
      .join('')
    add(
      (label ? label + '\n' : '') + rows.map((row) => row.join('\t')).join('\n'),
      header + intro + preview.join('\n') + note,
    )
  }
  function result() {
    check(raw.length, '읽을 수 있는 본문이 없습니다. 빈 파일인지 확인하세요.')
    let markdown = sections.join('\n\n')
    if (markdown.length > 800 && quotes.size) {
      const bullets = [...quotes].map(
        ([line, location]) => '- ' + escape(line) + (location ? ' (' + location + ')' : ''),
      )
      markdown = '## 일정·담당·결정 관련 발췌\n\n' + bullets.join('\n') + '\n\n---\n\n' + markdown
    }
    if (Buffer.byteLength(markdown) > limit) {
      markdown =
        markdown.slice(0, 60000).replace(/[\uD800-\uDBFF]$/, '') +
        '\n\n> 연결된 원본 자료에서 전체 내용을 확인하세요.'
      warnings.add('위키에는 앞부분만 표시했습니다. 추출한 전체 내용은 원본 자료에 있습니다.')
    }
    return { format, raw: raw.join('\n\n'), markdown, warnings: [...warnings] }
  }
  return { paragraph, table, warnings, result }
}

const ext = process.argv[2]
const doc = document(ext === 'pdf' ? 'PDF' : ext.startsWith('xls') ? 'Excel' : 'Word')
try {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const data = Buffer.concat(chunks)
  if (ext === 'pdf') await parsePDF(data, doc)
  else await parseOffice(ext, data, doc)
  process.send(doc.result())
} catch (e) {
  const error =
    e instanceof Problem
      ? e.message
      : /password|encrypted/i.test(e.name + ' ' + e.message)
        ? '암호로 보호된 파일입니다. 암호를 해제한 복사본을 가져오세요.'
        : '파일을 읽을 수 없습니다. 형식이나 파일 손상 여부를 확인하세요.'
  process.send({ error })
}
