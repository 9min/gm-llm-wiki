// Regression checks against a disposable wiki. All AI responses are local fixtures.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-recovery-'))
const store = createStore(dir)
const id = store.list()[0].id
const [pageDoc, raw] = store.change(id, [
  { title: '운영 지침', kind: 'wiki', body: '첫 버전', tags: ['절차'] },
  { title: '장문.txt', kind: 'raw', body: '가'.repeat(85000) + '마감기한은 금요일입니다.' },
])
const broken = store.create('손상 위키')
const code = [
  '\x60items[1]\x60 / array[1] / \\[1] / [1](https://example.com)',
  '\x60\x60\x60js\nconst x = items[1]\n\x60\x60\x60',
  '청구서 [1] / 올바르지 않은 번호 [99]',
].join('\n\n')
const calls = []
const server = app({
  store,
  login: async () => true,
  agent: async (ctx) => {
    calls.push(ctx)
    return { title: '코드와 출처', body: code, tags: ['개발'] }
  },
})
const errors = []
let browser, page
const button = (p, name) => p.getByRole('button', { name, exact: true }).first()
const text = (p, name) => p.getByRole('textbox', { name, exact: true })
const heading = (p, name) => p.getByRole('heading', { name, exact: true }).first().waitFor()
const click = (name) => button(page, name).click()
const field = (name) => text(page, name)
const screenshot = async (name) => {
  if (process.env.UI_SHOTS) await page.screenshot({ path: join(process.env.UI_SHOTS, name + '.png') })
}
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ viewport: { width: 1370, height: 860 } })
  async function open() {
    const p = await context.newPage()
    p.setDefaultTimeout(6000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('dialog', (dialog) => dialog.accept())
    await p.goto(url)
    await heading(p, '개인 위키')
    return p
  }
  page = await open()
  const other = await open()
  for (const tab of [page, other]) {
    await tab.locator('.docmain').filter({ hasText: '운영 지침' }).click()
    await button(tab, '편집').click()
  }
  await text(other, '문서 본문').fill('다른 탭의 초안')
  await field('문서 본문').fill('변경된 운영 지침')
  await page.getByText(/이 탭에 임시 저장됨/).waitFor()
  assert.equal(store.read(id).docs[0].body, '첫 버전')
  await page.reload()
  await page.locator('.resumed').waitFor()
  assert.equal(await field('문서 본문').inputValue(), '변경된 운영 지침')
  let finish
  const hold = new Promise((resolve) => {
    finish = resolve
  })
  await page.route(
    '**/api/change',
    async (route) => {
      const response = await route.fetch()
      await hold
      await route.fulfill({ response })
    },
    { times: 1 },
  )
  await click('저장')
  await page.locator('.editor[inert]').waitFor()
  await page.keyboard.type('more')
  assert.equal(await page.locator('.writing textarea').inputValue(), '변경된 운영 지침')
  finish()
  await heading(page, '운영 지침')
  assert.equal(
    await page.evaluate(() => Object.keys(sessionStorage).some((k) => k.includes('.draft.'))),
    false,
  )
  page = other
  await click('저장')
  await heading(page, '다른 창에서 문서가 변경되었습니다')
  await page.locator('.conflict summary').click()
  assert.match(await page.locator('.conflict .diff').innerText(), /변경된 운영 지침/)
  assert.match(await page.locator('.conflict .diff').innerText(), /다른 탭의 초안/)
  await screenshot('conflict')
  await click('내 편집본을 사본으로 저장')
  await heading(page, '운영 지침 (사본)')
  const after = store.read(id).docs
  assert.equal(after.find((d) => d.id === pageDoc.id).body, '변경된 운영 지침')
  assert.equal(after.find((d) => d.title === '운영 지침 (사본)').body, '다른 탭의 초안')
  console.log('✓ tab-local recovery, in-flight save lock, two-tab comparison and save as copy')

  await field('AI 요청').fill('마감기한')
  await click('자료 가져오기')
  await page.locator('.paste textarea').fill('별도\t참고 자료\r\n다른 메모')
  await click('원본 저장 후 정리')
  await heading(page, '별도 참고 자료')
  assert.equal(await field('AI 요청').inputValue(), '마감기한')
  await click('참고 자료 확인')
  await heading(page, '보낼 자료를 확인하세요')
  assert.equal(await page.locator('.sources button').count(), 1)
  await page.locator('.sources button').click()
  const excerpt = await page.locator('.agent .raw').textContent()
  assert.match(excerpt, /마감기한은 금요일/)
  assert(excerpt.length <= 48000)
  await click('← 자료 확인으로')
  assert.equal(calls.length, 0)
  await click('Codex 실행')
  await heading(page, '코드와 출처')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].sources[0].body, excerpt)
  assert.deepEqual(await page.locator('.agent code').allTextContents(), [
    'items[1]',
    'const x = items[1]\n',
  ])
  assert.equal(await page.locator('.agent .citation').count(), 1)
  await screenshot('answer')
  await click('문서로 편집')
  const expected = code.replace('청구서 [1]', '청구서 [[1]](#source-' + raw.id + ')')
  assert.equal(await field('문서 본문').inputValue(), expected)
  await click('새 요청')
  await field('AI 요청').fill('다음 주 배포는?')
  // A change outside the app leaves both the revision and file length untouched.
  writeFileSync(
    join(dir, id, 'raw', raw.id + '-' + raw.rev + '.md'),
    raw.body.replace('금요일', '월요일'),
  )
  await click('저장')
  await heading(page, 'AI가 참고한 자료가 변경되었습니다')
  assert.equal(
    store.read(id).docs.some((d) => d.title === '코드와 출처'),
    false,
  )
  assert.equal(await field('문서 본문').inputValue(), expected)
  await page.locator('.conflict summary').click()
  assert.match(await page.locator('.conflict .raw').textContent(), /마감기한은 월요일/)
  await click('변경 확인 후 계속 편집')
  await click('저장')
  await heading(page, '코드와 출처')
  assert.equal(await field('AI 요청').inputValue(), '다음 주 배포는?')
  await page.locator('.reader .citation').click()
  await heading(page, '장문.txt')
  assert.equal(store.read(id).docs.find((d) => d.title === '코드와 출처').body, expected)
  await click('자료 정리')
  await page.locator('.chosen').waitFor()
  await click('휴지통으로 이동')
  await page.getByRole('alert').filter({ hasText: '휴지통' }).waitFor()
  assert.equal(await page.locator('.chosen').count(), 0)
  await click('새 요청')
  console.log(
    '✓ preserved prompts, reviewed late excerpts, safe code citations, changed and trashed sources',
  )

  await page.setViewportSize({ width: 390, height: 760 })
  for (const [label, selector] of [
    ['AI 도우미 열기', '.agent'],
    ['메뉴 열기', '.side'],
  ]) {
    await click(label)
    for (const key of ['Tab', 'Shift+Tab', 'Shift+Tab', ...Array(18).fill('Tab')]) {
      await page.keyboard.press(key)
      assert(
        await page.evaluate(
          (s) => document.querySelector(s).contains(document.activeElement),
          selector,
        ),
      )
    }
    await page.keyboard.press('Escape')
    await page.waitForFunction((s) => document.activeElement.getAttribute('aria-label') === s, label)
  }
  console.log('✓ mobile dialog focus stays inside and returns to opener')
  await page.setViewportSize({ width: 1180, height: 800 })
  writeFileSync(join(dir, broken.id, 'workspace.json'), '{')
  await page.evaluate((wid) => sessionStorage.setItem('gm-llm-wiki.active', wid), broken.id)
  await page.reload()
  await heading(page, '위키를 열지 못했습니다')
  await screenshot('recovery')
  await click('개인 위키')
  await heading(page, '개인 위키')
  await page.route('**/api/init', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      json: { ...(await response.json()), skills: [], warnings: ['스킬 파일 오류'] },
    })
  })
  await page.reload()
  await heading(page, '사용할 수 있는 스킬이 없습니다')
  await click('새 문서')
  await field('문서 제목').fill('오프라인 메모')
  await field('문서 본문').fill('초안 취소 여부')
  await page.getByText(/이 탭에 임시 저장됨/).waitFor()
  await click('취소')
  await page.reload()
  await heading(page, '개인 위키')
  assert.equal(await page.locator('.editor').count(), 0)
  assert.equal(calls.length, 1)
  console.log('✓ corrupt workspace fallback, no-skills mode and deliberate draft discard')
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('Storage unavailable', 'SecurityError')
        },
      })
  })
  await page.reload()
  await heading(page, '개인 위키')
  await click('새 문서')
  await field('문서 제목').fill('차단 환경')
  await field('문서 본문').fill('임시 저장소 없이 저장')
  await page.getByText(/임시 저장 실패/).waitFor()
  await click('저장')
  await heading(page, '차단 환경')
  assert.equal(store.read(id).docs[0].body, '임시 저장소 없이 저장')
  assert.deepEqual(errors, [])
  console.log('✓ app still opens and saves documents when browser storage is blocked')
} catch (e) {
  if (page) console.error((await page.locator('body').innerText()).slice(-650), errors)
  throw e
} finally {
  await browser?.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
