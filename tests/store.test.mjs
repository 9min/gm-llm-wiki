import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { createStore, resolveHome } from '../server/store.mjs'
import { app } from '../server/index.mjs'
import { context, promptFor } from '../server/agent.mjs'

function newHome(t) {
  const dir = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
const doc = (title, body, kind = 'wiki') => ({ title, body, kind })
test('empty setup, persistence, raw preservation, isolation and revision conflicts', (t) => {
  const root = newHome(t),
    store = createStore(root)
  const first = store.list()[0].id
  assert.equal(store.list().length, 1)
  assert.equal(store.read(first).docs.length, 0)
  const second = store.create('사이드 프로젝트').id
  assert.throws(() => store.create('사이드 프로젝트'))
  const [raw] = store.change(first, [doc('기록', '메모 원문\r\n', 'raw')])
  const [page] = store.change(first, [{ ...doc('회의록', '결제 정책'), refs: [raw.id] }])
  const [changed] = store.change(first, [{ ...page, body: '변경 사항' }])
  assert.throws(() => store.change(first, [{ ...page, body: 'stale' }]), /다른 창/)
  assert.throws(() => store.change(first, [{ ...raw, body: 'edit source' }]), /원본/)
  assert.throws(() => store.change(second, [page]))
  assert.throws(() => store.change(second, [{ ...doc('타 위키', '교차'), refs: [raw.id] }]))
  assert.throws(() => store.read('../'))
  assert.equal(store.read(second).docs.length, 0)
  assert.equal(store.read(first).docs[0].rev, changed.rev)
  assert.equal(store.read(first).docs[1].body, '메모 원문\r\n')
  assert.equal(readdirSync(join(root, first, 'wiki')).length, 1)
  assert.equal(
    readFileSync(join(root, first, 'wiki', readdirSync(join(root, first, 'wiki'))[0]), 'utf8'),
    '변경 사항',
  )
  store.rename(first, '일지')
  assert.deepEqual(createStore(root).read(first), store.read(first))
})
test('malformed updates and multi-workspace imports fail before any writes', (t) => {
  const store = createStore(newHome(t)),
    id = store.list()[0].id
  assert.throws(() => store.change(id, [doc('ok', '1'), doc('bad', '\0')]))
  assert.equal(store.read(id).docs.length, 0)
  store.change(id, [doc('표준', '기록')])
  const data = store.backup()
  const evil = structuredClone(data.workspaces[0])
  evil.docs[0].rev = '../escape'
  data.workspaces.push(evil)
  assert.throws(() => store.restore(data))
  assert.equal(store.list().length, 1)
  assert.throws(() => store.restore({ format: 'folio-wiki', version: 2, workspaces: [] }))
})
test('all or one workspace is restored without overwrite including trash, tags and references', (t) => {
  const store = createStore(newHome(t)),
    id = store.list()[0].id
  const [raw] = store.change(id, [doc('문서.txt', 'raw', 'raw')])
  store.change(id, [
    { ...doc('설계', 'hello'), tags: ['study'], refs: [raw.id], starred: true },
    { ...doc('임시', '삭제됨'), trashed: true },
  ])
  const second = store.create('업무').id
  store.change(second, [doc('메모', 'other')])
  assert.equal(store.backup(id).workspaces.length, 1)
  const copy = createStore(newHome(t), { init: false })
  const [a, b] = copy.restore(JSON.parse(JSON.stringify(store.backup())))
  assert.deepEqual(copy.read(a.id).docs, store.read(id).docs)
  assert.deepEqual(copy.read(b.id).docs, store.read(second).docs)
  const [c] = copy.restore(store.backup(id))
  assert.notEqual(c.id, a.id)
  assert.equal(c.name, '개인 위키 (복원 1)')
  assert.equal(copy.list().length, 3)
})
test('CLI backup and restore work between separate directories with spaces', (t) => {
  const a = newHome(t),
    b = newHome(t),
    target = join(a, 'gm-llm-wiki-백업 파일.json')
  const store = createStore(a)
  store.change(store.list()[0].id, [doc('제목', '새 PC')])
  for (const [home, task] of [
    [a, 'backup'],
    [b, 'restore'],
  ]) {
    const result = spawnSync(process.execPath, ['server/transfer.mjs', task, target], {
      env: { ...process.env, GM_LLM_WIKI_HOME: home },
    })
    assert.equal(result.status, 0, result.stderr.toString())
  }
  const restored = createStore(b)
  assert.equal(restored.read(restored.list()[0].id).docs[0].body, '새 PC')
})
test('retrieval selects only live pages in this workspace and respects explicit scope', (t) => {
  const s = createStore(newHome(t)),
    id = s.list()[0].id
  const [a, b, c] = s.change(id, [
    doc('정산', '금요일'),
    doc('주문', '월요일'),
    { ...doc('정산', '휴지통'), trashed: true },
  ])
  const other = s.create('외부').id
  const [foreign] = s.change(other, [doc('정산', '누출되면 안 됨')])
  const job = { question: '정산은 언제?', skill: 'wiki-query', ids: [] }
  const ctx = context(s.read(id), job)
  assert.equal(ctx.sources[0].id, a.id)
  assert.equal(ctx.sources.length, 1)
  assert.doesNotMatch(promptFor(ctx), /누출되면|휴지통/)
  assert.throws(() => context(s.read(id), { ...job, ids: [foreign.id] }))
  assert.throws(() => context(s.read(id), { ...job, ids: [c.id] }))
  assert.deepEqual(
    context(s.read(id), { ...job, ids: [b.id] }).sources.map((x) => x.id),
    [b.id],
  )
  assert.throws(() => context(s.read(id), { ...job, skill: 'wiki-meeting' }))
})
test('loopback API previews inputs and requires confirmation before agent call, never auto-saves', async (t) => {
  const store = createStore(newHome(t)),
    workspace = store.list()[0].id
  const [one] = store.change(workspace, [doc('테스트', '본문')])
  let calls = 0
  const server = app({
    store,
    login: () => true,
    agent: async (ctx) => {
      calls++
      return { title: 'result', body: ctx.sources[0].body, tags: [] }
    },
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const post = (route, value, headers = {}) =>
    fetch(url + '/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GM-LLM-Wiki': '1', ...headers },
      body: JSON.stringify({ workspace, ...value }),
    })
  const args = { ids: [one.id], skill: 'wiki-query', question: '제목' }
  assert.equal((await post('read', {}, { Origin: 'https://invalid.example' })).status, 403)
  assert.equal((await post('read', {}, { 'X-GM-LLM-Wiki': '0' })).status, 403)
  assert.equal((await post('run', args)).status, 409)
  const { sources, reviewId } = await (await post('context', args)).json()
  assert.equal(sources[0].excerpt, '본문')
  assert.equal((await post('run', { ...args, reviewId, question: '다른 요청' })).status, 409)
  assert.equal(calls, 0)
  const output = await (await post('run', { ...args, reviewId })).json()
  assert.equal(output.result.body, '본문')
  assert.equal(calls, 1)
  assert.equal(store.read(workspace).docs.length, 1)
  store.change(workspace, [{ ...one, body: '수정' }])
  assert.equal((await post('run', { ...args, reviewId })).status, 409)
  assert.equal(calls, 1)
})

test('renamed app reuses existing libraries and imports older backups', (t) => {
  const root = newHome(t)
  const current = join(root, '.gm-llm-wiki')
  const previous = join(root, '.folio-wiki')
  assert.equal(resolveHome(root, {}), current)
  const old = createStore(previous)
  const id = old.list()[0].id
  old.change(id, [doc('개인 기록', '이전 자료')])
  assert.equal(resolveHome(root, {}), previous)
  assert.deepEqual(createStore(resolveHome(root, {})).read(id), old.read(id))
  const backup = old.backup()
  assert.equal(backup.format, 'gm-llm-wiki')
  const fresh = createStore(current, { init: false })
  const [restored] = fresh.restore({ ...backup, format: 'folio-wiki' })
  assert.deepEqual(fresh.read(restored.id).docs, old.read(id).docs)
  assert.equal(resolveHome(root, {}), current)
  assert.equal(resolveHome(root, { FOLIO_HOME: previous }), previous)
  assert.equal(resolveHome(root, { FOLIO_HOME: previous, GM_LLM_WIKI_HOME: current }), current)
})
