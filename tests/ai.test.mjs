import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { context, promptFor } from '../server/agent.mjs'

const page = (id, body) => ({
  id,
  rev: 'revision-' + id,
  title: '재고 기록',
  tags: [],
  updated: '2026-12-31',
  kind: 'wiki',
  body,
})
const query = { skill: 'wiki-query', question: '재고 정산은 언제?', ids: [] }

test('a percentage or time in a question does not select unrelated individual digits', () => {
  const docs = [
    page('ops', '오류율 1.5%'),
    page('schedule', '시작 14:30'),
    page('counts', '1건 5회 14일 30명'),
  ]
  for (const [question, id] of [
    ['1.5%로', 'ops'],
    ['14:30에', 'schedule'],
  ]) {
    assert.deepEqual(
      context({ docs }, { ...query, question }).sources.map((s) => s.id),
      [id],
    )
  }
})

test('query excludes unrelated notes and asks for manual selection when no term matches', () => {
  const wiki = { docs: [page('match', '내역'), { ...page('other', '비공개'), title: '인사' }] }
  const ctx = context(wiki, query)
  assert.deepEqual(
    ctx.sources.map((s) => s.id),
    ['match'],
  )
  assert.doesNotMatch(promptFor(ctx), /비공개/)
  const noMatch = { ...query, question: '복리후생' }
  assert.throws(() => context(wiki, noMatch), /직접 선택/)
  const explicit = context(wiki, { ...noMatch, ids: ['other'] })
  assert.equal(explicit.sources[0].body, '비공개')
  for (const skill of ['wiki-lint', 'wiki-onboarding']) {
    assert.equal(context(wiki, { ...noMatch, skill }).sources.length, 2)
  }
})

test('automatic retrieval finds late matches and keeps exact offsets into the original text', () => {
  const fact = '재고 정산은 금요일'.normalize('NFD')
  const long = page('long', '재고 기록' + '🚀'.repeat(40000) + fact)
  const short = page('note', '금액')
  const ctx = context({ docs: [short, long] }, query)
  const [a, b] = ctx.sources
  assert.equal(a.id, long.id)
  assert(a.truncated && a.offset > 0)
  assert(a.body.includes(fact))
  assert(a.body.isWellFormed())
  assert.equal(long.body.slice(a.offset, a.offset + a.body.length), a.body)
  assert.equal(b.body, short.body)
  assert(a.body.length + b.body.length <= 48000)
  const sent = JSON.parse(promptFor(ctx).split('\n').at(-1))
  assert.deepEqual(sent[0], { n: 1, title: a.title, body: a.body, truncated: true })
})

test('automatic retrieval reuses the unused budget of short notes without breaking emoji', () => {
  const docs = [page('short', '한'), page('long', '🚀'.repeat(30000))]
  const { sources } = context({ docs }, query)
  const excerpt = sources.find((s) => s.id === 'long')
  assert.equal(excerpt.offset, 0)
  assert.equal(excerpt.body.length, 47998)
  assert(excerpt.body.isWellFormed())
  const fits = [page('short', '한'), page('long', '안'.repeat(47999))]
  assert(context({ docs: fits }, query).sources.every((s) => !s.truncated))
})

test('explicit draft sources remain whole and the target counts in the budget', () => {
  const wiki = { docs: [page('note', '가'.repeat(55000)), page('target', '나'.repeat(5000))] }
  const job = { ...query, skill: 'wiki-ingest', ids: ['note'], target: 'target' }
  const ctx = context(wiki, job)
  assert.deepEqual(
    ctx.sources.map((s) => s.id),
    ['target', 'note'],
  )
  assert(ctx.sources.every((s) => !s.truncated && s.offset === 0))
  assert.throws(() => context(wiki, { ...job, ids: ['target'] }), /수정 대상/)
  assert.throws(() => context(wiki, { ...job, skill: 'wiki-query' }), /수정할 문서/)
  wiki.docs[1].body += '하'
  assert.throws(() => context(wiki, job), /60,000/)
})

// Give the module its own skills and a fake CLI, without touching the installed CLI or user data.
async function isolated(t) {
  const root = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-ai-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const skills = join(root, 'skills')
  const bin = join(root, 'node_modules', '@openai', 'codex', 'bin')
  mkdirSync(bin, { recursive: true })
  const server = join(root, 'server')
  mkdirSync(server)
  for (const file of ['agent.mjs', 'store.mjs', 'updates.mjs']) {
    copyFileSync(new URL('../server/' + file, import.meta.url), join(server, file))
  }
  const agent = await import(pathToFileURL(join(server, 'agent.mjs')).href)
  return { skills, bin, agent }
}

test('a missing directory, malformed skill or invalid UTF-8 does not disable other skills', async (t) => {
  const { skills, agent } = await isolated(t)
  const missing = []
  assert.deepEqual(agent.getSkills(missing), [])
  assert.match(missing[0], /skills/)
  mkdirSync(skills)
  const warnings = []
  writeFileSync(join(skills, 'empty.md'), '# 제목\nanswer\n설명\n질문\n---\n')
  writeFileSync(join(skills, 'invalid.md'), Buffer.from([0xff]))
  writeFileSync(join(skills, '잘못된 이름.md'), '설명')
  writeFileSync(join(skills, 'ok.md'), '# 제목\r\nanswer\r\n설명\r\n질문\r\n---\r\n지침')
  assert.deepEqual(
    agent.getSkills(warnings).map((s) => s.id),
    ['ok'],
  )
  assert.equal(warnings.length, 3)
  assert(warnings.every((s) => !s.includes(skills)))
  assert.match(warnings.join('\n'), /empty\.md/)
  assert.match(warnings.join('\n'), /invalid\.md/)
  assert.match(warnings.join('\n'), /하이픈/)
})

test('offline CLI checks login asynchronously and rejects invalid or cancelled results', async (t) => {
  const { bin, agent } = await isolated(t)
  writeFileSync(
    join(bin, 'codex.js'),
    `const fs = require('node:fs')
if (process.argv[2] === 'login') process.exit(process.argv[3] === 'status' ? 0 : 1)
const prompt = fs.readFileSync(0, 'utf8')
const reply = JSON.parse(prompt.split('\\n').at(-1))[0].body
fs.writeFileSync(process.argv[process.argv.indexOf('-o') + 1], reply)`,
  )
  const login = agent.connected()
  assert(login instanceof Promise)
  assert.equal(await login, true)
  const ctx = (reply) => context({ docs: [page('note', JSON.stringify(reply))] }, query)
  const valid = ctx({
    title: ' 제목\n내용 ',
    markdown: '응답 [1]',
    tags: ['팀', ' 팀 ', '\0', '검토'],
  })
  assert.deepEqual(await agent.runAgent(valid), {
    title: '제목 내용',
    body: '응답 [1]',
    tags: ['팀', '검토'],
  })
  await assert.rejects(agent.runAgent(ctx(null)), { status: 502 })
  const malformed = ctx({ title: '제목', markdown: '\uD800', tags: [] })
  await assert.rejects(agent.runAgent(malformed), { status: 502 })
  await assert.rejects(agent.runAgent(valid, AbortSignal.abort()), { name: 'AbortError' })
  const controller = new AbortController()
  const pending = agent.runAgent(valid, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})
