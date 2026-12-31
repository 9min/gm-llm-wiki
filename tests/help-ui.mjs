// Practice, help and resume must work without Codex or a real workspace.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const root = mkdtempSync(join(tmpdir(), 'gm-wiki-help-'))
const store = createStore(root)
const original = store.backup()
let runs = 0
const server = app({
  store,
  login: () => false,
  agent: async () => {
    runs++
    throw Error('Practice must stay offline')
  },
})
const errors = [],
  calls = []
let browser, page
const btn = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const click = (name) => btn(name, page.locator('dialog')).click()
const heading = (name) => page.locator('dialog').getByRole('heading', { name, exact: true }).waitFor()
const close = async () => {
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
}
const reload = () => page.reload({ waitUntil: 'networkidle' })
const checkTarget = (name) =>
  page.waitForFunction((target) => {
    const controls = Array.from(document.querySelectorAll('[data-tour="' + target + '"]'))
    const button = controls.find((el) => el.getClientRects().length)?.getBoundingClientRect()
    const ring = document.querySelector('.tour-ring:not([hidden])')?.getBoundingClientRect()
    const card = document.querySelector('.tour-card')?.getBoundingClientRect()
    if (!button || !ring || !card || button.width === 0) return false
    return (
      Math.abs(ring.left - button.left + 4) < 1 &&
      Math.abs(ring.top - button.top + 4) < 1 &&
      Math.abs(ring.width - button.width - 8) < 1 &&
      Math.abs(ring.height - button.height - 8) < 1 &&
      card.left >= 0 &&
      card.right <= innerWidth &&
      card.top >= ring.bottom &&
      card.bottom <= innerHeight + 1
    )
  }, name)
const fits = async () => {
  const overflow = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '.intro, dialog[open],.help-top,.lesson-body,.guide-layout,.guide-article,.lesson-example,header,main',
      ),
    ]
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
      .map((e) => e.className || e.tagName),
  )
  assert.deepEqual(overflow, [])
}
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch()
  const url = 'http://127.0.0.1:' + server.address().port
  page = await browser.newPage({ viewport: { width: 1420, height: 900 } })
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.method() === 'POST') calls.push(new URL(r.url()).pathname)
  })
  await page.goto(url, { waitUntil: 'networkidle' })
  await btn('화면 둘러보기').click()
  await checkTarget('space')
  await click('다음')
  await checkTarget('import')
  await page.setViewportSize({ width: 390, height: 760 })
  await checkTarget('import')
  // Clicking a highlighted control must not dismiss the tour or import real files.
  await page.locator('.tour-ring').click()
  await checkTarget('create')
  await click('다음')
  await checkTarget('search')
  await page.setViewportSize({ width: 1420, height: 900 })
  await checkTarget('search')
  await click('다음')
  await checkTarget('ai')
  await click('둘러보기 마치기')
  await btn('사이드바 닫기').click()
  await btn('사용법 가이드').click()
  await click('화면 둘러보기')
  await checkTarget('space')
  await page.keyboard.press('ArrowRight')
  await checkTarget('import')
  await page.keyboard.press('ArrowLeft')
  await checkTarget('space')
  await close()
  await btn('메뉴 열기').click()
  console.log(
    '✓ guided tour tracks visible controls, viewport changes, collapsed navigation and keyboard input',
  )
  await btn('튜토리얼 시작').click()
  await heading('예제 파일을 가져오세요')
  const files = await page.evaluateHandle(() => {
    const data = new DataTransfer()
    data.items.add(new File(['ignore'], 'private.txt'))
    return data
  })
  await page.locator('.lesson-drop').dispatchEvent('drop', { dataTransfer: files })
  await page.locator('.tutorial [role="alert"]').waitFor()
  await files.dispose()
  await page.locator('.memo-file').dragTo(page.locator('.lesson-drop'))
  await heading('정리할 내용을 확인하세요')
  await click('참고 자료 확인')
  await heading('어떤 자료를 보낼까요?')
  await click('이전 단계')
  await click('나중에 계속')
  await btn('튜토리얼 이어하기').click()
  await heading('정리할 내용을 확인하세요')
  await page.keyboard.press('Tab')
  assert(
    await btn('참고 자료 확인', page.locator('dialog')).evaluate((el) => el === document.activeElement),
  )
  await page.keyboard.press('?')
  await heading('원본을 위키 문서로 정리하려면')
  assert.match(await page.locator('.practice-hint').innerText(), /참고 자료 확인/)
  await page.keyboard.press('Escape')
  await heading('정리할 내용을 확인하세요')
  await click('나중에 계속')
  await reload()
  await btn('튜토리얼 이어하기').click()
  await heading('정리할 내용을 확인하세요')
  await click('참고 자료 확인')
  await click('Codex 실행 연습')
  await heading('원본과 초안을 비교하세요')
  await page.locator('.tutorial .citation').click()
  assert.equal(await page.locator('.memo-source mark').innerText(), '금요일 오후 3시')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  const practice = page.locator('.tutorial')
  const title = practice.getByRole('textbox', { name: '문서 제목' })
  await title.fill(' ')
  assert(await btn('저장', practice).isDisabled())
  await title.fill('실습 전용 제목')
  const practiceBody = practice.getByRole('textbox', { name: '문서 본문' })
  await practiceBody.fill('바꾼 본문 [1]')
  await practiceBody.press('?')
  await click('사용법 가이드')
  await heading('나중에 다시 찾기 쉽게 쓰려면')
  assert.match(await page.locator('.practice-hint').innerText(), /이번 주 배포 일정/)
  await page.getByRole('textbox', { name: '사용법 검색' }).fill('백업')
  await heading('문서를 복구하거나 다른 PC로 옮기려면')
  await click('실습으로 돌아가기')
  // A stray click outside the dialog shouldn't discard practice edits.
  await page.mouse.click(4, 4)
  assert.equal(await title.inputValue(), '실습 전용 제목')
  assert.equal(await practiceBody.inputValue(), '바꾼 본문 [1]?')
  await practiceBody.press('Control+s')
  await practice.getByText('실습 전용 제목').waitFor()
  await click('이전 단계')
  await practiceBody.press('Meta+s')
  await practice.locator('.citation').click()
  await heading('첫 위키 연습을 마쳤습니다')
  await click('연습 마치기')
  await reload()
  assert.equal(await page.locator('.intro').count(), 0)
  assert.deepEqual(store.backup().workspaces, original.workspaces)
  assert.deepEqual([...new Set(calls)].sort(), ['/api/init', '/api/read', '/api/status'])
  assert.doesNotMatch(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    /실습 전용|바꾼 본문/,
  )
  console.log(
    '✓ local practice drag and drop, progress, replayable steps, edits and citations without writes or AI',
  )

  await btn('사용법 가이드').click()
  await heading('어디서부터 시작하면 될까요?')
  const search = page.getByRole('textbox', { name: '사용법 검색' })
  await search.fill('자동 요약')
  await heading('언제 내 자료가 전송되나요?')
  await search.fill('백업'.normalize('NFD'))
  await heading('문서를 복구하거나 다른 PC로 옮기려면')
  await search.fill('찾을수없는주제')
  await heading('일치하는 사용법이 없습니다')
  await click('전체 주제 보기')
  await click('튜토리얼 다시 보기')
  await click('예제 파일 가져오기')
  await click('처음부터')
  await heading('예제 파일을 가져오세요')
  await close()
  await btn('시작 안내 숨기기').click()
  await reload()
  assert.equal(await page.locator('.intro').count(), 0)
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: '문서 검색' }).fill('사용법')
  await page.keyboard.press('Enter')
  await heading('사용법 가이드')
  await click('파일과 메모 가져오기')
  await click('자료 가져오기')
  await page.locator('.paste textarea').waitFor()
  await close()
  console.log('✓ help search, topic ranking, hide, replay, quick search and direct navigation')

  await btn('새 문서').click()
  const body = page.locator('.editor textarea')
  await body.fill('편집 중')
  await body.press('?')
  assert.equal(await body.inputValue(), '편집 중?')
  await page.locator('.agent textarea').fill('입력한 질문')
  await btn('사용법 가이드').click()
  await heading('나중에 다시 찾기 쉽게 쓰려면')
  await click('튜토리얼 시작')
  await click('예제 파일 가져오기')
  await heading('정리할 내용을 확인하세요')
  await close()
  assert.equal(await body.inputValue(), '편집 중?')
  assert.equal(await page.locator('.agent textarea').inputValue(), '입력한 질문')
  await btn('사용법 가이드').focus()
  await page.keyboard.press('?')
  await heading('사용법 가이드')
  await click('편집 화면으로 돌아가기')
  assert.equal(await body.inputValue(), '편집 중?')
  console.log('✓ contextual guide and ? shortcut protect the active editor and AI request')

  await page.setViewportSize({ width: 320, height: 568 })
  await btn('메뉴 열기').click()
  await btn('사용법 가이드').click()
  await heading('사용법 가이드')
  const select = page.getByRole('combobox', { name: '사용법 주제 선택' })
  for (const value of await select.locator('option').evaluateAll((rows) => rows.map((x) => x.value))) {
    await select.selectOption(value)
    await fits()
  }
  await select.selectOption('space')
  await click('워크스페이스 목록 열기')
  await page.locator('.spaces').waitFor()
  await page.keyboard.press('Escape')
  await btn('메뉴 열기').click()
  await btn('사용법 가이드').click()
  await click('튜토리얼 이어하기')
  for (const action of [
    '참고 자료 확인',
    'Codex 실행 연습',
    '문서로 편집',
    '저장',
    '주간 회의.txt',
    '내 자료 가져오기',
  ]) {
    await fits()
    await click(action)
  }
  await page.locator('.paste textarea').waitFor()
  await close()
  assert.equal(await body.inputValue(), '편집 중?')
  assert.equal(runs, 0)
  assert.deepEqual(store.backup().workspaces, original.workspaces)
  assert.deepEqual(errors, [])
  console.log('✓ narrow screens, accessible topic chooser, workspace menu and handoff to real import')

  // Playwright normally scrolls before a click. Check the first view on a
  // touch screen before each tap so a buried next action fails the test.
  page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url, { waitUntil: 'networkidle' })
  await btn('화면 둘러보기').tap()
  const visibleAction = async (name) => {
    const action = btn(name, page.locator('dialog'))
    await action.waitFor()
    const covered = await action.evaluate((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      const hit = (x, y) => el.contains(document.elementFromPoint(x, y))
      return (
        top < 0 ||
        bottom > innerHeight ||
        left < 0 ||
        right > innerWidth ||
        !hit((left + right) / 2, top + 5) ||
        !hit((left + right) / 2, bottom - 5)
      )
    })
    assert(!covered, name + ' should be fully visible without scrolling')
    return action
  }
  for (const name of [
    '다음',
    '다음',
    '다음',
    '다음',
    '튜토리얼 시작',
    '예제 파일 가져오기',
    '참고 자료 확인',
    'Codex 실행 연습',
    '1',
    '문서로 편집',
  ]) {
    await (await visibleAction(name)).tap()
  }
  await page.locator('.lesson-editor textarea').fill('인용을 지운 실습 본문')
  await (await visibleAction('저장')).tap()
  await click('사용법 가이드')
  assert.match(await page.locator('.practice-hint').innerText(), /인용 번호를 지웠어도/)
  await click('가이드 닫기')
  await page.locator('.lesson-example').getByText('인용을 지운 실습 본문').waitFor()
  await (await visibleAction('주간 회의.txt')).tap()
  await visibleAction('연습 마치기')
  await visibleAction('예제 위키 만들기')
  await (await visibleAction('내 자료 가져오기')).tap()
  await visibleAction('원본 저장 후 정리')
  assert(await page.locator('.paste textarea').evaluate((el) => el !== document.activeElement))
  await close()
  await btn('메뉴 열기').tap()
  await btn('사용법 가이드').tap()
  await click('튜토리얼 다시 보기')
  await heading('예제 파일을 가져오세요')
  assert.equal(runs, 0)
  assert.deepEqual(store.backup().workspaces, original.workspaces)
  assert.deepEqual(errors, [])
  console.log('✓ first-run touch walkthrough without auto-scroll, source fallback and mobile import')
} catch (e) {
  if (page) console.error((await page.locator('body').innerText()).slice(-1200))
  throw e
} finally {
  await browser?.close()
  server.close()
  rmSync(root, { recursive: true, force: true })
}
