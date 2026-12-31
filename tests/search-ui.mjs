// Search and navigation use disposable data only. No Codex requests are needed.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-search-'))
const store = createStore(dir)
const current = store.list()[0].id
store.change(current, [
  { kind: 'wiki', title: '배포 10', tags: ['개발'], body: '이번 주 계획' },
  {
    kind: 'wiki',
    title: '배포 2',
    tags: ['개발', '체크리스트'],
    body: '앞부분 '.repeat(30000) + '상세 항목 Release_ID 완료'.normalize('NFD'),
  },
  { kind: 'wiki', title: '배포', body: '운영 계획' },
  { kind: 'raw', title: '숨긴 자료', body: 'Release_ID', trashed: true },
])
const other = store.create('다른 위키')
store.change(other.id, [{ kind: 'wiki', title: '업무 노트', body: '업무' }])
const server = app({ store, login: () => false })
let browser
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 790 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  const search = page.getByRole('combobox', { name: '문서 검색' })
  const active = page.locator('.palette').getByRole('option', { selected: true })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const list = page.getByRole('textbox', { name: '목록에서 검색' })
  const wiki = page.locator('.side .navitem').filter({ hasText: '위키 문서' })

  await page.keyboard.press('Control+k')
  await search.fill('배포')
  assert.equal(await active.locator('b').innerText(), '배포')
  await search.press('ArrowDown')
  assert.equal(await search.getAttribute('aria-activedescendant'), await active.getAttribute('id'))
  assert.equal(await active.locator('b').innerText(), '배포 10')
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  assert(await search.isVisible())
  await search.fill('개발 release_id')
  assert.equal(await active.locator('b').innerText(), '배포 2')
  assert.equal(await active.locator('small mark').innerText(), 'Release_ID')
  assert.equal(await page.locator('.palette [role="status"]').innerText(), '문서 1개')
  await page.keyboard.press('Tab')
  assert(await button('검색 닫기').evaluate((el) => el === document.activeElement))
  await page.keyboard.press('Enter')
  await search.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('main h1').innerText(), '개인 위키')

  await wiki.click()
  await list.fill('상세 항목')
  assert.equal(await page.locator('.docmain small mark').innerText(), '상세')
  await list.fill('체크리스트')
  assert.equal(await page.locator('.docmain small mark').innerText(), '체크리스트')
  await list.fill('개발')
  const sort = page.getByRole('combobox', { name: '정렬' })
  await sort.selectOption('name')
  await button('카드 보기').click()
  assert.deepEqual(await page.locator('.cards .docmain strong').allInnerTexts(), ['배포 2', '배포 10'])
  await page.locator('.docmain').last().click()
  await button('목록').click()
  assert.equal(await list.inputValue(), '개발')
  assert.equal(await sort.inputValue(), 'name')
  assert.equal(await page.locator('.cards .docmain').count(), 2)
  await list.press('Escape')
  assert.equal(await list.inputValue(), '')
  await list.fill('개발')

  await button('워크스페이스 선택').click()
  await page.locator('.spaces').getByText('다른 위키', { exact: true }).click()
  await page.getByRole('heading', { name: '다른 위키' }).waitFor()
  await wiki.click()
  assert.equal(await list.inputValue(), '')
  assert.equal(await sort.inputValue(), 'updated')
  assert.equal(await page.locator('.docmain strong').innerText(), '업무 노트')
  await page.setViewportSize({ width: 320, height: 600 })
  await button('검색').click()
  await search.fill('업무')
  const closeSize = await button('검색 닫기').locator('kbd').boundingBox()
  const iconSize = await active.locator('.docicon').boundingBox()
  const summarySize = await active.locator('b').boundingBox()
  assert(closeSize && closeSize.height < closeSize.width, 'Esc must stay on one line')
  assert(iconSize && summarySize && summarySize.width > iconSize.width * 2)
  await search.press('Enter')
  await page.locator('.reader h1').waitFor()

  assert.deepEqual(errors, [])
  console.log('✓ palette keyboard navigation, long excerpts, natural sort and per-workspace list state')
} finally {
  await browser?.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
