import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument, createCanvas } from '@napi-rs/canvas'
import { createStore } from '../server/store.mjs'
import { importFile } from '../server/import.mjs'
import { context } from '../server/agent.mjs'
import { spreadsheet, word } from './documents.mjs'

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'gm-wiki-docs-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const store = createStore(root)
  const id = store.list()[0].id
  const load = (name, bytes, workspace = id, signal = new AbortController().signal) =>
    importFile(store, { workspace, name, data: bytes.toString('base64') }, signal)
  return { store, id, load }
}

test('DOCX preserves headings and tables, skips comments and deleted or hidden runs, links an immutable source', async (t) => {
  const { store, id, load } = setup(t)
  const name = '운영.DOCX'.normalize('NFD')
  const {
    docs: [raw, page],
  } = await load(name, word())
  assert.equal(raw.title, '운영.DOCX')
  assert.equal(raw.kind, 'raw')
  assert.match(raw.body, /담당자\t할 일/)
  assert.doesNotMatch(raw.body, /정보/)
  assert.equal(page.title, '운영')
  assert.deepEqual(page.refs, [raw.id])
  assert.match(page.body, /## 배포 회의/)
  assert.ok(page.body.includes('| 하늘 | 확인 \\| 승인 |'))
  assert.throws(() => store.change(id, [{ ...raw, body: '교체' }]), /원본/)
  const [edited] = store.change(id, [{ ...page, body: '사용자가 편집함' }])
  const again = await load(name, word())
  assert(again.duplicate)
  assert.deepEqual(again.docs, [raw, edited])
  assert.equal(store.read(id).docs.length, 2)
  assert(!(await load(name, word('변경된 내용'))).duplicate)
  assert.equal(store.read(id).docs.length, 4)
  const other = store.create('다른 위키').id
  assert(!(await load(name, word(), other)).duplicate)
  assert.equal(store.read(other).docs.length, 2)
  const restored = store.restore(store.backup(id))[0]
  assert.deepEqual(store.read(restored.id).docs, store.read(id).docs)
})

test('office launch example preserves decision evidence and selects one copy of each untouched import', async (t) => {
  const { store, id, load } = setup(t)
  const names = ['01_모래픽_출시계획.pdf', '02_모래픽_변경회의록.docx', '03_모래픽_준비현황.xlsx']
  const bytes = (name) => readFileSync(new URL('../examples/morae/' + name, import.meta.url))
  const pairs = []
  for (const name of names) pairs.push((await load(name, bytes(name))).docs)
  const [[plan], [minutes], [sheet, table]] = pairs
  assert.match(plan.body, /5분 연속 1\.5% 이상/)
  assert.match(minutes.body, /1월 15일 금요일 14:30[\s\S]+40곳으로 확정/)
  assert.match(sheet.body, /MP-72\t필수\t취소 시나리오 재검증\t김유진/)
  assert.match(table.body, /\| 번호 \| 구분 \| 작업 \| 담당자 [^\n]+\n\| --- \|/)
  assert.match(table.body, /\| 항목 \| 배정액 \| 집행액 \| 잔액 \| 집행 용도 \|\n\| --- \|/)
  assert.match(table.body, /\| 합계 \| 3,800,000 \| 2,460,000 \| 1,340,000 \|/)
  const sources = (wid, ids = []) =>
    context(store.read(wid), { skill: 'wiki-query', question: '모래픽', ids }).sources.map((s) => s.id)
  const originals = [plan.id, minutes.id, sheet.id]
  assert.deepEqual(new Set(sources(id)), new Set(originals))
  assert.deepEqual(sources(id, [table.id, sheet.id]), [table.id, sheet.id])
  const [restored] = store.restore(store.backup(id))
  assert.deepEqual(new Set(sources(restored.id)), new Set(originals))
  const [edit] = store.change(id, [
    { ...table, title: '모래픽 출시 점검', body: table.body + '\n\n수기 메모' },
  ])
  assert.deepEqual(new Set(sources(id)), new Set([...originals, edit.id]))
  store.change(id, [
    { kind: 'wiki', title: '모래픽 종합 답변', body: '인용 [1]', refs: originals },
    { kind: 'wiki', title: '모래픽 예산 답변', body: '인용 [1]', refs: [sheet.id] },
  ])
  const beforeRepeat = store.read(id).docs
  for (const [raw, page] of pairs) {
    const repeat = await load(raw.title, bytes(raw.title))
    assert.equal(repeat.duplicate, true)
    assert.deepEqual(repeat.docs, [raw, beforeRepeat.find((d) => d.id === page.id)])
  }
  assert.deepEqual(store.read(id).docs, beforeRepeat)
  assert.equal(store.read(id).docs.length, 8)
})

test('Excel imports visible sheets, displayed values and cached formulas in XLSX, XLSM and XLS', async (t) => {
  const { load } = setup(t)
  for (const ext of ['xlsx', 'xlsm', 'xls']) {
    const {
      docs: [raw, page],
      warnings,
    } = await load('예산.' + ext, spreadsheet(ext))
    assert.deepEqual(page.tags, ['Excel'])
    assert.match(page.body, /## 예산[\s\S]*## 일정/)
    assert.match(raw.body, /서버\t90%/)
    assert.match(raw.body, /합계\t1/)
    assert.doesNotMatch(raw.body, /비공개|숨긴|SUM\(/)
    assert.match(warnings.join(' '), /숨겨진/)
    if (ext !== 'xls') {
      assert.doesNotMatch(raw.body, /도메인/)
      assert.match(raw.body, /계산값 없음/)
      assert.match(warnings.join(' '), /수식/)
    }
  }
})

test('PDF extracts text and recognizes a scanned page locally, in page order', async (t) => {
  const { load } = setup(t)
  const file = new PDFDocument()
  const page = file.beginPage(660, 200)
  page.font = '24px sans-serif'
  page.fillText('Operations day 12', 30, 40)
  file.endPage()
  const scan = file.beginPage(660, 200)
  const canvas = createCanvas(1320, 400)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 1320, 400)
  ctx.fillStyle = 'black'
  ctx.font = '62px sans-serif'
  ctx.fillText('Project 2027', 80, 150)
  scan.drawImage(canvas, 0, 0, 660, 200)
  file.endPage()
  const {
    docs: [raw, pageDoc],
    warnings,
  } = await load('안내.pdf', file.close())
  assert.match(raw.body, /1쪽[\s\S]*Operations day 12[\s\S]*2쪽 · OCR[\s\S]*2027/)
  assert.match(pageDoc.body, /## 2쪽/)
  assert.match(warnings.join(' '), /OCR/)
})

test('malformed, cancelled and oversized documents never create a partial import', async (t) => {
  const { store, id, load } = setup(t)
  for (const name of ['bad.docx', 'bad.xls', 'bad.pdf', 'bad.png'])
    await assert.rejects(load(name, Buffer.from('invalid')), { status: 400 })
  await assert.rejects(load('empty.doc', Buffer.alloc(0)), /빈 파일/)
  await assert.rejects(load('bad.xlsx', word()), /확장자/)
  await assert.rejects(load('large.docx', word('한'.repeat(350000))), /1 MB/)
  const controller = new AbortController()
  const pending = load('cancel.docx', word(), id, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(store.read(id).docs.length, 0)
})

test('long source slices are limited to one raw ingest source with an exact Unicode range', async (t) => {
  const { store, id, load } = setup(t)
  const {
    docs: [raw, page],
  } = await load('long.docx', word('일정은 다음 주에 확정합니다. ' + '가'.repeat(60000) + '🚀끝'))
  assert.match(page.body, /^## 일정·담당·결정 관련 발췌\n\n- 일정은 다음 주에 확정합니다\./)
  assert.doesNotMatch(raw.body, /발췌/)
  const w = store.read(id)
  const start = raw.body.indexOf('🚀')
  const job = {
    skill: 'wiki-ingest',
    ids: [raw.id],
    question: '요약',
    range: { start, end: start + 3 },
  }
  const [source] = context(w, job).sources
  assert.equal(source.body, '🚀끝')
  assert.equal(source.bodyHash, raw.bodyHash)
  assert(source.truncated)
  for (const fields of [
    { target: page.id },
    { skill: 'wiki-query' },
    { ids: [page.id] },
    { range: { start: 0, end: 60001 } },
    { range: { start, end: start + 1 } },
    { range: { start: -1, end: 10 } },
    { range: null },
  ])
    assert.throws(() => context(w, { ...job, ...fields }))
})
