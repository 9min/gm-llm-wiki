import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStore } from '../server/store.mjs'
import { context } from '../server/agent.mjs'
const fixture = (file) => readFileSync(new URL('../examples/' + file, import.meta.url), 'utf8')
const title = '04_모래픽_최종승인.txt'
const memo = { kind: 'raw', title, body: fixture(title) }
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'gm-update-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const store = createStore(root)
  const id = store.list()[0].id
  return { root, store, id }
}
const wiki = {
  kind: 'wiki',
  title: '기능별 검증',
  body: 'MP-72 취소 검증 대기 중.\r\n직접 쓴 메모\n',
  starred: true,
  tags: ['검증'],
}

test('new evidence updates only the relevant pages, keeps original citations and survives restore', (t) => {
  const { store, id } = setup(t)
  const [w] = store.restore(JSON.parse(fixture('morae-wiki.json')))
  store.change(id, [wiki])
  const before = store.read(w.id)
  const [raw, ...updated] = store.change(w.id, [memo])
  assert.equal(updated.length, 2)
  for (const d of updated) {
    const old = before.docs.find((x) => x.id === d.id)
    assert.match(old.body, /MP-72/)
    assert(d.body.endsWith(old.body))
    assert.match(d.body, /신지우.*1월 16일 09:30/)
    assert.deepEqual(d.refs, [...old.refs, raw.id])
    assert.deepEqual(d.tags, old.tags)
    assert.notEqual(old.rev, d.rev)
    assert.equal(d.updates[0].source, raw.id)
    assert.throws(() => store.change(w.id, [old]), { status: 409 })
  }
  const lookup = context(store.read(w.id), {
    skill: 'wiki-query',
    ids: [updated[0].id],
    question: '최종 승인자',
  })
  assert.match(lookup.sources[0].body, /신지우/)
  const snapshot = store.read(w.id).docs
  assert.deepEqual(store.change(w.id, [memo]), [raw])
  assert.deepEqual(store.read(w.id).docs, snapshot)
  assert.equal(store.read(id).docs[0].body, wiki.body)
  const [copy] = store.restore(store.backup(w.id))
  assert.deepEqual(store.read(copy.id).docs, snapshot)
  const [budget, ...targets] = store.change(w.id, [
    { kind: 'raw', title: '모래픽 예산 변경.txt', body: '매장 안내물 예산 10만원 추가 집행' },
  ])
  assert.equal(targets.length, 2)
  assert(targets.every((d) => d.body.includes('3,800,000') && d.refs.includes(budget.id)))
  const unrelated = store.change(w.id, [
    {
      kind: 'raw',
      title: '오로라 이벤트.txt',
      body: '새로운 시범 오픈 일정 1월 16일, 서울 매장 대상.',
    },
  ])
  assert.equal(unrelated.length, 1)
})

test('each automatic update can be removed without losing later comments, earlier links or manual citations', (t) => {
  const { store, id } = setup(t)
  const [initial] = store.change(id, [wiki])
  const [first, second, edited] = store.change(id, [
    memo,
    { ...memo, title: '담당자.txt', body: 'MP-72 담당자를 추가 배정했다.' },
  ])
  assert.deepEqual(
    edited.updates.map((u) => u.source),
    [second.id, first.id],
  )
  const [note] = store.change(id, [{ ...edited, body: edited.body + '내가 추가한 문장' }])
  const [partial] = store.change(id, [{ ...note, removeUpdate: first.id }])
  assert.doesNotMatch(partial.body, /신지우/)
  assert.deepEqual(partial.refs, [second.id])
  assert.equal(partial.updates.length, 1)
  const [undo] = store.change(id, [{ ...partial, removeUpdate: second.id }])
  assert.equal(undo.body, initial.body + '내가 추가한 문장')
  assert.deepEqual(undo.refs, [])
  assert(undo.starred)
  assert.deepEqual(undo, store.read(id).docs[0])
  assert.equal(store.read(id).docs.length, 3)
})

test('Word-style imports link both page and raw, skip batch siblings and preserve hand edits on repeat', (t) => {
  const { store, id } = setup(t)
  const [old, hidden] = store.change(id, [wiki, { ...wiki, trashed: true }])
  const raw = { title: '검증기록.docx', body: 'MP-72 새 증빙 추가' }
  const page = { title: '검증기록', body: '## MP-72 검증 내역' }
  const first = store.importDocument(id, raw, page)
  assert.equal(first.related.length, 1)
  const [[original, formatted], [linked]] = [first.docs, first.related]
  assert.equal(linked.id, old.id)
  assert.deepEqual(linked.refs, [original.id, formatted.id])
  assert.equal(store.read(id).docs.find((d) => d.id === hidden.id).rev, hidden.rev)
  const second = store.importDocument(id, { ...raw, title: '변경.docx' }, page, {
    skip: [formatted.id],
  })
  assert.deepEqual(
    second.related.map((d) => d.id),
    [old.id],
  )
  const [custom] = store.change(id, [{ ...formatted, body: '검토 메모를 추가함' }])
  assert.deepEqual(store.importDocument(id, raw, page).docs, [original, custom])
  const revision = store.importDocument(id, { ...raw, body: '모든 점검이 끝났다.' }, page)
  assert(!revision.duplicate)
  assert(revision.related.find((d) => d.id === custom.id).body.endsWith(custom.body))
})

test('opt-out, repeated pastes, link limits, raw files and authored sections are respected', (t) => {
  const { store, id, root } = setup(t)
  const [initial] = store.change(id, [wiki])
  const [duplicate, second, ...changes] = store.change(id, [memo, memo], { autoUpdate: false })
  assert.equal(duplicate.id, second.id)
  assert.equal(changes.length, 0)
  assert.equal(store.read(id).docs.length, 2)
  const [source, doc] = store.change(id, [{ ...memo, title: '결정.txt' }])
  assert.deepEqual(doc.refs, [source.id])
  assert.equal(doc.id, initial.id)
  const filename = join(root, id, 'wiki', doc.id + '-' + doc.rev + '.md')
  const manual = doc.body.replace('신지우', '수동으로 수정함')
  writeFileSync(filename, manual)
  assert.throws(() => store.change(id, [{ ...doc, removeUpdate: source.id }]), { status: 409 })
  const current = store.read(id).docs.find((d) => d.id === doc.id)
  assert(!current.updates)
  assert.throws(() => store.change(id, [{ ...current, removeUpdate: source.id }]), { status: 409 })
  store.change(id, [{ ...source, trashed: true }])
  assert.equal(readFileSync(filename, 'utf8'), manual)
})

test('trash removes only the generated block and the links for its original', (t) => {
  const { store, id } = setup(t)
  const [old] = store.change(id, [wiki])
  const [source, changed] = store.change(id, [memo])
  const [trashed, page] = store.change(id, [{ ...source, trashed: true }])
  assert(trashed.trashed)
  assert.equal(page.id, old.id)
  assert.equal(page.body, old.body)
  assert.deepEqual(page.refs, [])
  assert.throws(() => store.change(id, [changed]), { status: 409 })
  assert.throws(
    () => context(store.read(id), { skill: 'wiki-query', ids: [], question: '신지우' }),
    /직접 선택/,
  )
})

test('limit updates per source, avoid cascades and accept explicit page links', (t) => {
  const { store, id } = setup(t)
  store.change(
    id,
    Array.from({ length: 7 }, (_, i) => ({ ...wiki, title: '검토 문서 ' + i })),
  )
  const [raw, ...updates] = store.change(id, [memo])
  assert.equal(updates.length, 5)
  assert(updates.every((d) => d.refs.includes(raw.id)))
  assert.equal(
    store.change(id, [{ kind: 'raw', title: '시범 오픈 일정', body: '신지우의 모래픽 오픈 승인 완료' }])
      .length,
    1,
  )
  const [source, explicit] = store.change(id, [
    { kind: 'raw', title: '관련 기록', body: '[[검토 문서 4]] 기준을 확인한다.' },
  ])
  assert.equal(explicit.title, '검토 문서 4')
  assert(explicit.refs.includes(source.id))
})
