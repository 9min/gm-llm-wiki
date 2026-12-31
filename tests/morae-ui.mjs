// Exercise the downloadable examples and the saved, real answers without
// spending Codex usage in the normal UI suite.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gm-wiki-morae-'))
const store = createStore(dir)
const original = store.list()[0].id
const calls = []
const server = app({
  store,
  login: () => true,
  agent: async (ctx) => {
    calls.push(ctx)
    return {
      title: '예산 검토',
      body: '예산 집행 내역\n\n'.repeat(40) + '잔액 1,340,000원 [1]',
      tags: [],
    }
  },
})
let browser, page
const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first().click()
const guide = async () => {
  await click('사용법 가이드')
  await click('업무 파일로 실습하기')
  await page.locator('.example-files a').first().waitFor()
}
const errors = []
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch()
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(12500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  await guide()
  const files = []
  for (const anchor of await page.locator('.example-files a').all()) {
    const [dl] = await Promise.all([page.waitForEvent('download'), anchor.click()])
    const name = dl.suggestedFilename().normalize('NFC')
    const buffer = readFileSync(await dl.path())
    assert.deepEqual(buffer, readFileSync(new URL('../examples/morae/' + name, import.meta.url)))
    files.push({ name, buffer, mimeType: 'application/octet-stream' })
  }
  assert.equal(files.length, 3)
  await click('가이드 닫기')
  await page.setViewportSize({ width: 320, height: 650 })
  await page.locator('input[type=file][multiple]').setInputFiles(files)
  const ask = page.getByRole('button', { name: '원본 3개로 질문' })
  await ask.waitFor()
  assert(
    await ask.evaluate(
      (el) => el.getBoundingClientRect().bottom <= el.closest('dialog').getBoundingClientRect().bottom,
    ),
  )
  await click('원본 3개로 질문')
  const panel = page.locator('.agent')
  const q = panel.getByRole('textbox', { name: 'AI 요청' })
  const first = panel.locator('.ask-examples button').first()
  await first.waitFor()
  assert(
    await first.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <= el.closest('.agent-body').getBoundingClientRect().bottom,
    ),
  )
  assert.match(await panel.locator('.send').innerText(), /참고 자료 확인/)
  await page.setViewportSize({ width: 1440, height: 900 })
  await panel.locator('.ask-examples button').nth(1).click()
  assert.match(await q.inputValue(), /담당자/)
  const question = '모래픽의 예산 잔액은 얼마야?'
  await q.fill(question)
  await click('참고 자료 확인', panel)
  const sources = panel.locator('.sources button')
  await sources.first().waitFor()
  assert.equal(await sources.count(), 3)
  await click('자료 선택 변경', panel)
  const options = panel.locator('label.option input:checked')
  await options.first().waitFor()
  assert.equal(await options.count(), 3)
  await click('선택 해제', panel)
  await panel.locator('label.option').filter({ hasText: '.xlsx' }).locator('input').check()
  await click('선택 완료', panel.locator('.agent-foot'))
  assert.equal(await q.inputValue(), question)
  await click('참고 자료 확인', panel)
  await sources.first().waitFor()
  assert.equal(await sources.count(), 1)
  assert.equal(calls.length, 0)
  await click('Codex 실행', panel)
  const link = panel.locator('.reply .citation')
  await link.scrollIntoViewIfNeeded()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].sources.length, 1)
  const [excel] = calls[0].sources
  assert.match(excel.title, /\.xlsx$/)
  const scroll = () => panel.locator('.agent-body').evaluate((el) => el.scrollTop)
  const previous = await scroll()
  assert(previous > 0)
  await link.click()
  assert.equal(await panel.locator('.raw').textContent(), excel.body)
  await click('← 답변으로', panel)
  await link.waitFor()
  assert.equal(await scroll(), previous)
  assert(await link.evaluate((el) => el === document.activeElement))
  await click('문서로 편집', panel)
  await click('저장', page.locator('.editor'))
  await page.locator('.reader .citation').click()
  assert.equal(await page.locator('.reader pre.raw').textContent(), excel.body)
  const personal = store.backup(original).workspaces
  assert.equal(personal[0].docs.length, 7)
  console.log(
    '✓ download all three files, ask from import results, narrow the preview and return to a citation',
  )

  await guide()
  page.once('dialog', (d) => d.accept())
  await click('모래픽 예제 위키 만들기')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  const sample = store.list().find((s) => s.name === '예제 · 모래픽 출시 점검')
  const { docs } = store.read(sample.id)
  assert.equal(docs.length, 9)
  const answers = docs.filter((d) => d.kind === 'wiki' && !d.importStamp)
  assert.equal(answers.length, 3)
  for (const answer of answers) {
    for (const [index, id] of answer.refs.entries()) {
      await click('홈')
      await page.locator('main').getByText(answer.title, { exact: true }).first().click()
      await click('[' + (index + 1) + ']', page.locator('.reader'))
      const raw = docs.find((d) => d.id === id)
      assert.equal(await page.locator('.reader pre.raw').textContent(), raw.body)
    }
  }
  await guide()
  await click('모래픽 예제 위키 열기')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(store.list().length, 2)
  assert.deepEqual(store.backup(original).workspaces, personal)
  assert.equal(calls.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    '✓ example workspace is separate, reopens without duplication and all saved answers lead to their sources',
  )

  await click('사용법 가이드')
  await click('새 자료 자동 반영')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.example-files a').click(),
  ])
  const memo = {
    name: download.suggestedFilename(),
    mimeType: 'text/plain',
    buffer: readFileSync(await download.path()),
  }
  assert.equal(
    memo.buffer.toString(),
    readFileSync(new URL('../examples/04_모래픽_최종승인.txt', import.meta.url), 'utf8'),
  )
  await click('가이드 닫기')
  const filePicker = page.locator('input[type=file][multiple]')
  await filePicker.setInputFiles(memo)
  const linked = page.locator('.reader .linked-pages')
  await linked.waitFor()
  assert.equal(await linked.locator('button').count(), 2)
  const history = answers.find((d) => d.title.startsWith('모래픽 시범'))
  await linked.getByText(history.title, { exact: true }).click()
  const entry = page.locator('.auto-entry')
  await entry.waitFor()
  assert.match(await entry.innerText(), /신지우/)
  assert.equal(await page.locator('.reader .citation').count(), 22)
  await click('질문', page.locator('.reader'))
  assert.equal(await panel.locator('.chosen').count(), 2)
  await click('본문에 통합 검토', entry)
  assert.equal(await panel.locator('select').inputValue(), history.id)
  await click('참고 자료 확인', panel)
  await panel.locator('.sources button').first().waitFor()
  assert.equal(await panel.locator('.sources button').count(), 2)
  assert.equal(calls.length, 1)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('main').getByText(history.title, { exact: true }).first().click()
  await entry.waitFor()
  await page.setViewportSize({ width: 320, height: 730 })
  assert(await entry.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  page.once('dialog', (d) => d.accept())
  await click('반영 취소', entry)
  await entry.waitFor({ state: 'hidden' })
  const undone = store.read(sample.id).docs.find((d) => d.id === history.id)
  assert.equal(undone.body, history.body)
  assert.deepEqual(undone.refs, history.refs)
  assert.equal(store.read(sample.id).docs.filter((d) => d.updates).length, 1)
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('설정 및 백업')
  const pref = page.getByRole('checkbox', { name: '새 자료를 관련 문서에 자동 반영' })
  await pref.uncheck()
  await page.reload({ waitUntil: 'networkidle' })
  await click('설정 및 백업')
  assert.equal(await pref.isChecked(), false)
  await filePicker.setInputFiles({ ...memo, name: '모래픽_승인추가.txt' })
  await page.locator('.reader pre.raw').waitFor()
  assert.equal(await linked.count(), 0)
  assert.equal(store.read(sample.id).docs.filter((d) => d.updates).length, 1)
  await click('워크스페이스 선택')
  await page.locator('.spaces').getByText('개인 위키', { exact: true }).click()
  await page.getByRole('heading', { name: '개인 위키' }).waitFor()
  await click('설정 및 백업')
  assert.equal(await pref.isChecked(), true)
  assert.deepEqual(store.backup(original).workspaces, personal)
  assert.equal(calls.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    '✓ new evidence updates older answers, supports reviewed consolidation, reversible links and workspace preferences',
  )
  const office = store.create('업무 인수인계')
  const [existing] = store.change(office.id, [
    {
      kind: 'wiki',
      title: '모래픽 시범 출시 점검',
      body: 'MP-72 담당자 확인 필요. 내 메모는 그대로 둔다.',
    },
  ])
  await page.reload({ waitUntil: 'networkidle' })
  await click('워크스페이스 선택')
  await page.locator('.spaces').getByText(office.name, { exact: true }).click()
  await page.getByRole('heading', { name: office.name }).waitFor()
  await filePicker.setInputFiles(files)
  await page.locator('.file-results .linked-pages').getByText(existing.title, { exact: true }).click()
  await page.locator('.auto-entry').first().waitFor()
  assert.equal(await page.locator('.auto-entry').count(), 3)
  const snapshot = store.read(office.id).docs
  assert.equal(snapshot.length, 7)
  const [updated] = snapshot.filter((d) => d.updates)
  assert.equal(updated.id, existing.id)
  assert(updated.body.endsWith(existing.body))
  assert.equal(updated.refs.length, 6)
  assert.equal(snapshot.filter((d) => d.updates).length, 1)
  await click('지식 그래프')
  await page.locator('.point').first().waitFor()
  assert.equal(await page.locator('.edge').count(), 9)
  await filePicker.setInputFiles(files)
  await page.getByRole('button', { name: '원본 3개로 질문' }).waitFor()
  assert.deepEqual(store.read(office.id).docs, snapshot)
  assert.equal(calls.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    '✓ one batch of PDF, Word and Excel updates an existing page and graph exactly once per file',
  )
} catch (error) {
  if (page) console.error((await page.locator('body').innerText()).slice(-800))
  throw error
} finally {
  await browser?.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
