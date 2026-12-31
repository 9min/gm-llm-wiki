import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs, { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createStore } from '../server/store.mjs'

function library(t) {
  const root = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-storage-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const store = createStore(root)
  return { root, store, id: store.list()[0].id }
}

const note = { kind: 'wiki', title: '개발 기록', body: '보관 내용' }

test('external edits survive a stale star or trash action and are incorporated on reload', (t) => {
  const { root, store, id } = library(t)
  const [doc] = store.change(id, [note])
  const file = join(root, id, 'wiki', doc.id + '-' + doc.rev + '.md')
  writeFileSync(file, '추가 내용')
  for (const update of [{ starred: true }, { trashed: true }, { body: '편집 중' }])
    assert.throws(() => store.change(id, [{ ...doc, ...update }]), { status: 409 })
  const current = store.read(id).docs[0]
  assert.equal(current.rev, doc.rev)
  assert.notEqual(current.bodyHash, doc.bodyHash)
  const [saved] = store.change(id, [{ ...current, starred: true }])
  assert.equal(saved.body, '추가 내용')
  assert.equal(saved.starred, true)
  assert.equal('bodyHash' in store.backup(id).workspaces[0].docs[0], false)
})

test('AI drafts cannot silently cite changed or trashed evidence', (t) => {
  const { store, id } = library(t)
  const [source] = store.change(id, [note])
  const proposal = { ...note, refs: [source.id], evidence: [source] }
  const [latest] = store.change(id, [{ ...source, body: '새 자료' }])
  assert.throws(() => store.change(id, [proposal]), { status: 409 })
  const [hidden] = store.change(id, [{ ...latest, trashed: true }])
  assert.throws(() => store.change(id, [{ ...proposal, evidence: [hidden] }]), { status: 409 })
  assert.equal(store.read(id).docs.length, 1)
})

test('failed manifest publication leaves only committed revisions on disk', (t) => {
  const { root, store, id } = library(t)
  const [doc] = store.change(id, [note])
  const dir = join(root, id)
  const rename = fs.renameSync
  const failure = t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === join(dir, 'workspace.json')) throw Error('manifest write failed')
    return rename(from, to)
  })
  syncBuiltinESMExports()
  try {
    assert.throws(
      () =>
        store.change(id, [
          { ...doc, body: '미저장' },
          { ...note, kind: 'raw' },
        ]),
      /manifest write failed/,
    )
  } finally {
    failure.mock.restore()
    syncBuiltinESMExports()
  }
  assert.deepEqual(store.read(id).docs, [doc])
  assert.deepEqual(readdirSync(join(dir, 'wiki')), [doc.id + '-' + doc.rev + '.md'])
  assert.deepEqual(readdirSync(join(dir, 'raw')), [])
  assert.deepEqual(readdirSync(dir).sort(), ['raw', 'wiki', 'workspace.json'])
})

test('a damaged manifest does not block other workspaces or recovery, but prevents partial backups', (t) => {
  const { root, store, id } = library(t)
  const good = store.create('정상 위키')
  store.change(good.id, [note])
  const file = join(root, id, 'workspace.json')
  writeFileSync(file, '{"id":')
  const restarted = createStore(root)
  const entries = restarted.list()
  assert.equal(entries.length, 2)
  assert.equal(entries[0].id, good.id)
  assert.equal(entries[1].id, id)
  assert.match(entries[1].error, /workspace.json/)
  assert.throws(() => restarted.read(id), { status: 500 })
  assert.throws(() => restarted.change(id, [note]), { status: 500 })
  assert.throws(() => restarted.backup(), /workspace.json/)
  const backup = restarted.backup(good.id)
  const [copy] = restarted.restore(backup)
  assert.deepEqual(restarted.read(copy.id).docs, restarted.read(good.id).docs)
  assert.equal(readFileSync(file, 'utf8'), '{"id":')
})

test('broken internal references never produce an unrestorable download', (t) => {
  const { root, store, id } = library(t)
  const [doc] = store.change(id, [note])
  const file = join(root, id, 'workspace.json')
  const data = JSON.parse(readFileSync(file, 'utf8'))
  data.docs[0].refs = [doc.id]
  writeFileSync(file, JSON.stringify(data))
  assert.match(store.list()[0].error, /workspace.json/)
  assert.throws(() => store.backup(id), { status: 500 })
})

test('invalid or missing Markdown fails explicitly, while BOM and line endings survive', (t) => {
  const { root, store, id } = library(t)
  const [doc] = store.change(id, [{ ...note, kind: 'raw', body: '\uFEFF원문\r\n' }])
  const file = join(root, id, 'raw', doc.id + '-' + doc.rev + '.md')
  assert.equal(store.read(id).docs[0].body, doc.body)
  for (const invalid of [Buffer.from([0xff]), 'bad\0', 'x'.repeat(1048577)]) {
    writeFileSync(file, invalid)
    assert.throws(() => store.backup(), { status: 500 })
  }
  rmSync(file)
  assert.throws(() => store.read(id), { status: 500 })
  assert.throws(() => store.backup(), { status: 500 })
})

test('bad text and malformed metadata are rejected before saving or importing', (t) => {
  const { store, id } = library(t)
  assert.throws(() => store.change(id, [{ ...note, body: '\ud801' }]))
  store.change(id, [note])
  for (const fields of [
    { body: '\ud801' },
    { trashed: 'true' },
    { starred: 1 },
    { updated: '2026-02-31T12:00:00.000Z' },
  ]) {
    const data = store.backup()
    Object.assign(data.workspaces[0].docs[0], fields)
    assert.throws(() => store.restore(data))
  }
  assert.equal(store.list().length, 1)
})

test('omitted fields do not drop references or move trashed documents back into search', (t) => {
  const { store, id } = library(t)
  const [other] = store.change(id, [note])
  const [doc] = store.change(id, [
    { ...note, tags: ['기록'], refs: [other.id], trashed: true, starred: true },
  ])
  const [edited] = store.change(id, [
    { ...note, id: doc.id, rev: doc.rev, bodyHash: doc.bodyHash, body: '새 글' },
  ])
  assert.equal(edited.trashed, true)
  assert.equal(edited.starred, true)
  assert.deepEqual(edited.tags, doc.tags)
  assert.deepEqual(edited.refs, doc.refs)
  assert.throws(() => store.change(id, [{ ...doc, id: '' }]))
  assert.throws(() => store.change(id, [{ ...note, rev: doc.rev }]))
  assert.equal(store.read(id).docs.length, 2)
})

test('an invalid workspace selector never expands to a whole-library export', (t) => {
  const { store } = library(t)
  store.create('다른 위키')
  assert.equal(store.backup().workspaces.length, 2)
  for (const value of [null, '', false, 0]) assert.throws(() => store.backup(value))
})

test('a duplicate name is shortened without breaking a Unicode character', (t) => {
  const { store, id } = library(t)
  store.rename(id, '가'.repeat(34) + '📖')
  const [copy] = store.restore(store.backup(id))
  assert.equal(copy.name.isWellFormed(), true)
  assert.equal(store.read(copy.id).name, copy.name)
})

test('CLI restore rejects corrupt UTF-8, accepts UTF-8 BOM and never overwrites a backup', (t) => {
  const { root, store, id } = library(t)
  store.change(id, [note])
  const file = join(root, '백업.json')
  const transfer = (task) =>
    spawnSync(process.execPath, ['server/transfer.mjs', task, file], {
      env: { ...process.env, GM_LLM_WIKI_HOME: root },
      encoding: 'utf8',
    })
  const bytes = Buffer.from(JSON.stringify(store.backup()))
  bytes[bytes.indexOf(note.body)] = 0xff
  writeFileSync(file, bytes)
  assert.notEqual(transfer('restore').status, 0)
  assert.equal(store.list().length, 1)
  assert.notEqual(transfer('backup').status, 0)
  assert.deepEqual(readFileSync(file), bytes)
  writeFileSync(file, '\uFEFF' + JSON.stringify(store.backup()))
  const result = transfer('restore')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(store.list().length, 2)
})
