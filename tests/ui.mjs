// Runs the built app with a disposable store and an offline Codex response.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-ui-'))
const store = createStore(dir)
let calls = 0
const server = app({
  store,
  login: () => true,
  agent: async (ctx) => {
    calls++
    return {
      title: '시험 배포 일정',
      body: '## 결정 사항\n\n금요일에 시험 배포합니다. [1][' + ctx.sources.length + ']',
      tags: ['배포'],
    }
  },
})
let browser, page
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).first().click()
const heading = (name) => page.getByRole('heading', { name, exact: true }).first().waitFor()
const textField = (name) => page.getByRole('textbox', { name, exact: true })
const errors = []
async function fits() {
  const overflow = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'main, .agent-body, .side, header, .docmain, .plot, .dialog, .agent-foot',
      ),
    ]
      .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
      .map((e) => e.className),
  )
  assert.deepEqual(overflow, [])
}
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch({ headless: true })
  page = await browser.newPage({ viewport: { width: 1430, height: 892 } })
  page.setDefaultTimeout(5200)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => d.accept())
  await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  await heading('개인 위키')
  assert.equal(await page.locator('.choice').count(), 5)
  assert.equal(await page.locator('.brand').innerText(), 'gm-llm-wiki')
  await fits()
  const panel = page.locator('aside.agent')
  const handle = page.getByRole('separator', { name: 'AI 패널 너비' })
  const original = await panel.evaluate((el) => el.offsetWidth)
  await handle.press('ArrowLeft')
  await page.waitForFunction(
    (expected) => document.querySelector('aside.agent').offsetWidth > expected,
    original,
  )
  await handle.press('Home')
  await page.waitForFunction(
    (expected) => document.querySelector('aside.agent').offsetWidth === expected,
    original,
  )
  await page.locator('.example').click()
  await click('만들기')
  await page.locator('.point').first().waitFor()
  assert.equal(await page.locator('.edge').count(), 13)
  await page.locator('.point').first().click()
  await page.locator('.node-info .link').click()
  await heading('결제팀 온보딩 가이드')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: '문서 검색' }).fill('첫 주 인수인계')
  await page.keyboard.press('Enter')
  await heading('첫 주 인수인계.md')
  await click('워크스페이스 선택')
  await page.locator('.spaces').getByText('개인 위키', { exact: true }).click()
  await heading('개인 위키')
  assert.equal(await page.locator('.doc').count(), 0)
  console.log('✓ graph, linked page, command palette, workspace switching')
  await click('새 문서')
  await textField('문서 제목').fill('배포 체크리스트')
  await textField('문서 본문').fill('## 배포 전\n\n- [ ] 환경 확인')
  await textField('태그').fill('운영')
  await click('분할')
  await heading('배포 전')
  await click('저장')
  await heading('배포 체크리스트')
  await click('즐겨찾기 변경')
  await page.locator('.reader .gold').waitFor()
  const dt = await page.evaluateHandle(() => {
    const tx = new DataTransfer()
    tx.items.add(new File(['배포는 금요일입니다.'], '일정.txt', { type: 'text/plain' }))
    return tx
  })
  await page.locator('main').dispatchEvent('drop', { dataTransfer: dt })
  await heading('일정.txt')
  await page.locator('.agent select').selectOption({ index: 1 })
  await click('참고 자료 확인')
  await heading('보낼 자료를 확인하세요')
  assert.equal(calls, 0)
  assert.equal(await page.locator('.sources button').count(), 2)
  await click('Codex 실행')
  await heading('시험 배포 일정')
  await click('원문과 변경점 비교')
  await page.locator('.diff .del').first().waitFor()
  assert((await page.locator('.diff .del').allTextContents()).join(' ').includes('환경 확인'))
  assert((await page.locator('.diff .add').allTextContents()).join(' ').includes('시험 배포'))
  await click('본문 보기')
  await page.locator('.reply .citation').first().click()
  await heading('[1] 배포 체크리스트')
  await click('← 답변으로')
  await page.locator('.reply .citation').nth(1).click()
  await heading('[2] 일정.txt')
  await click('← 답변으로')
  assert.equal(calls, 1)
  assert(
    store
      .read(store.list()[0].id)
      .docs.find((d) => d.kind === 'wiki')
      .body.includes('환경 확인'),
  )
  await click('수정안 검토')
  assert.match(await textField('문서 본문').inputValue(), /\(수정 전 본문\)\[\[1\]\]\(#source-/)
  await click('저장')
  await heading('배포 체크리스트')
  assert.deepEqual(await page.locator('.reader .citation').allInnerTexts(), ['[1]'])
  await page.locator('.reader .citation').click()
  await heading('일정.txt')
  console.log('✓ editor, split preview, drag and drop, review, diff, inline citations and approval')
  await click('홈')
  await click('여러 문서 선택')
  await page.locator('.doc input').first().check()
  await page.locator('.doc input').last().check()
  await click('AI에 첨부')
  assert.equal(await page.locator('.chosen').count(), 2)
  await click('카드 보기')
  await page.locator('.cards').waitFor()
  await click('목록 보기')
  await click('다크 모드')
  await page.reload({ waitUntil: 'networkidle' })
  assert(await page.locator('.app').evaluate((el) => el.classList.contains('dark')))
  await click('설정 및 백업')
  const done = page.waitForEvent('download')
  await click('백업 다운로드')
  const backup = await done
  assert.match(backup.suggestedFilename(), /^gm-llm-wiki-.*\.json$/)
  const data = JSON.parse(readFileSync(await backup.path(), 'utf8'))
  assert.equal(data.workspaces[0].docs.length, 2)
  data.format = 'folio-wiki'
  await page.locator('input[accept=".json"]').setInputFiles({
    name: 'test.folio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await heading('개인 위키 (복원 1)')
  console.log('✓ bulk selection, view modes, theme, backup and legacy restore')
  for (const width of [1100, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 780 })
    await fits()
  }
  await click('AI 도우미 열기')
  await fits()
  await click('AI 패널 닫기')
  await click('텍스트 입력')
  await page.locator('.paste textarea').fill('개인 메모')
  await click('원본 저장 후 정리')
  await page.locator('.chosen').first().waitFor()
  await click('AI 패널 닫기')
  await heading('개인 메모')
  await fits()
  await click('메뉴 열기')
  await click('지식 그래프')
  await page.locator('.point').first().waitFor()
  await fits()
  assert.deepEqual(errors, [])
  console.log('✓ mobile layout, panel toggle, paste and graph')
} catch (e) {
  if (page) {
    console.error((await page.locator('body').innerText()).slice(-1200))
    if (process.env.UI_SCREENSHOT) await page.screenshot({ path: process.env.UI_SCREENSHOT })
  }
  throw e
} finally {
  await browser?.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
