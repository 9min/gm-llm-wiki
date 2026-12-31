import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'
import { spreadsheet, word } from './documents.mjs'

const dir = mkdtempSync(join(tmpdir(), 'gm-wiki-ui-files-'))
const store = createStore(dir)
const main = store.list()[0].id
const other = store.create('다른 위키')
const calls = [],
  errors = []
let connected = true
const running = Promise.withResolvers()
const server = app({
  store,
  login: () => connected,
  agent: async (ctx, signal) => {
    calls.push(ctx)
    assert.equal(ctx.skill.id, 'wiki-ingest')
    assert.equal(ctx.sources.length, 1)
    const [source] = ctx.sources
    assert.doesNotMatch(source.body, /숨긴|비공개/)
    if (source.title === '대기.docx') {
      running.resolve()
      await new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    }
    if (source.title === '충돌.docx') {
      const wiki = store.read(main).docs.find((d) => d.refs.includes(source.id))
      store.change(main, [{ ...wiki, body: '다른 탭에서 수정함' }])
    }
    return { title: '정리', body: '- 핵심 내용 [1]', tags: ['회의'] }
  },
})
let browser, page
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
const wait = (text) => page.getByText(text, { exact: true }).first().waitFor()
const pref = () => page.getByRole('checkbox', { name: '새 파일을 Codex로 자동 요약' })
async function drop(files) {
  const dt = await page.evaluateHandle(
    (entries) => {
      const data = new DataTransfer()
      for (const [name, bytes] of entries)
        data.items.add(new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], name))
      return data
    },
    Object.entries(files).map(([name, buffer]) => [name, buffer.toString('base64')]),
  )
  await page.locator('main').dispatchEvent('drop', { dataTransfer: dt })
  await dt.dispose()
}
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch()
  page = await browser.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port, { waitUntil: 'networkidle' })
  const input = page.locator('input[type=file][multiple]')
  assert.match(await input.getAttribute('accept'), /\.pdf,\.xlsx,.*\.docx/)
  await drop({
    '회의.docx': word(),
    '손상.pdf': Buffer.from('oops'),
    '예산.xlsx': spreadsheet(),
    '기록.txt': Buffer.from('텍스트 비공개'),
  })
  await wait('위키 문서 2개를 만들었습니다')
  await wait('가져오기 실패')
  assert.equal(calls.length, 0)
  assert.equal(store.read(main).docs.length, 5)
  await page.setViewportSize({ width: 320, height: 700 })
  assert(await page.locator('dialog').evaluate((el) => el.scrollWidth === el.clientWidth))
  await click('Codex 요약 추가')
  await wait('Codex 요약 완료')
  await click('예산.xlsx 열기')
  assert.equal(calls.length, 2)
  await page.locator('.reader table').first().waitFor()
  assert.equal(await page.locator('.reader table').count(), 2)
  await page.locator('.reader .citation').click()
  await page.locator('.reader pre.raw').waitFor()
  assert.match(await page.locator('.reader pre.raw').innerText(), /90%/)
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('홈')
  await click('이 PC에서만 정리')
  assert.equal(await pref().isChecked(), false)
  await pref().check()
  await page.keyboard.press('Escape')
  await page.reload({ waitUntil: 'networkidle' })
  await wait('Codex 자동 요약 켜짐')
  await drop({ '회의.docx': word() })
  await wait('기존 위키 유지')
  assert.equal(calls.length, 2)
  assert.equal(store.read(main).docs.length, 5)
  await page.keyboard.press('Escape')
  console.log(
    '✓ mixed drop, per-file errors, local default, one-time summaries, source links and repeated import',
  )

  await input.setInputFiles({
    name: '긴 문서.docx',
    mimeType: 'application/octet-stream',
    buffer: word('가'.repeat(59992) + '🚀끝'),
  })
  await wait('Codex 요약 완료')
  const long = store.read(main).docs.find((d) => d.title === '긴 문서.docx')
  assert.equal(calls.length, 4)
  assert.equal(
    calls
      .slice(2)
      .map((c) => c.sources[0].body)
      .join(''),
    long.body,
  )
  assert(calls.slice(2).every((c) => c.sources[0].truncated))
  await page.keyboard.press('Escape')
  await drop({ '충돌.docx': word() })
  await wait('위키 저장 · 요약 실패')
  assert.equal(store.read(main).docs.find((d) => d.title === '충돌').body, '다른 탭에서 수정함')
  await click('닫기')
  connected = false
  await drop({ '오프라인.docx': word() })
  await wait('위키 저장 · 요약 실패')
  assert.match(store.read(main).docs.find((d) => d.title === '오프라인').body, /배포 회의/)
  connected = true
  await click('Codex 요약 추가')
  await wait('Codex 요약 완료')
  await page.keyboard.press('Escape')
  await drop({ '대기.docx': word() })
  await wait('Codex로 요약하는 중')
  await Promise.race([
    running.promise,
    page.waitForTimeout(5000).then(() => {
      throw Error('request did not start')
    }),
  ])
  await click('중지')
  await wait('위키 저장 · 요약 중지')
  await click('닫기')
  console.log('✓ automatic chunked summary, edit conflicts, offline retry and cancellation')

  const count = calls.length
  await click('워크스페이스 선택')
  await page.locator('.spaces').getByText('다른 위키', { exact: true }).click()
  await wait('이 PC에서만 정리')
  await click('새 문서')
  const field = page.getByRole('textbox', { name: '문서 본문', exact: true })
  await field.fill('작성 중인 편집본')
  await drop({ '회의.docx': word() })
  await wait('위키 문서 1개를 만들었습니다')
  await page.keyboard.press('Escape')
  assert.equal(await field.inputValue(), '작성 중인 편집본')
  assert.equal(calls.length, count)
  assert.equal(store.read(other.id).docs.length, 2)
  assert.deepEqual(errors, [])
  console.log('✓ separate automatic-summary preferences and unsaved editor state across drops')
} catch (e) {
  if (page) console.error((await page.locator('body').innerText()).slice(-1100))
  throw e
} finally {
  await browser?.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
