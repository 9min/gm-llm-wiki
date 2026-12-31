// Opt-in, live test. Every selected scenario sends one synthetic request to Codex.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { app } from '../server/index.mjs'
import { createStore } from '../server/store.mjs'

const nonce = 'QA-' + randomUUID().slice(0, 6).toUpperCase()
const scenarios = {
  ingest: {
    name: '자료 정리',
    update: true,
    docs: [
      [
        '다래 운영 지침',
        '운영 상태는 해오름 대시보드에서 확인한다. 운영 기록은 21일간 보관한다.',
        'wiki',
      ],
      [
        '새로운 배포 절차',
        '배포 직후 8분 동안 실패율을 관찰한다. 실패율이 3% 이상이면 배포를 중단하기로 결정했다.',
      ],
      [
        '연락 체계',
        '이상 징후가 발견되면 #darae-ops 채널에 알린다. 야간 대응 담당자는 아직 정하지 않았다.',
      ],
    ],
    facts: [/해오름/, /21\s*일/, /8\s*분/, /3\s*%/, /중단/, /darae-ops/i, /야간/],
  },
  meeting: {
    name: '회의록 정리',
    docs: [
      [
        '다래 개발팀 회의 메모',
        '확정 사항은 시범 사용자를 25명으로 제한하는 것이다. 지원 인력이 부족하기 때문이다. 소담은 2월 12일까지 초대 명단을 작성한다. 도움말 번역도 진행하기로 했지만 담당자와 기한은 정하지 않았다. 정식 공개를 3월로 하자는 제안은 결론을 내지 못했다.',
      ],
    ],
    facts: [
      /25\s*명/,
      /소담/,
      /2(?:월\s*|[-./])12/,
      /명단/,
      /번역/,
      /미정/,
      /3월/,
      /제안|미결|미확정|미합의|보류/,
      /[-*] \[ \]/,
    ],
  },
  lint: {
    name: '지식 점검',
    docs: [
      [
        '다래 운영 정책',
        '정책 D-14에 따라 다래 서비스의 운영 로그는 생성일부터 정확히 17일간 보관 후 삭제한다. 적용일은 2026년 12월 1일이다.',
        'wiki',
      ],
      [
        '다래 당직 매뉴얼',
        '정책 D-14에 따라 다래 서비스의 운영 로그는 생성일부터 정확히 43일간 보관 후 삭제한다. 적용일은 2026년 12월 1일이다.',
        'wiki',
      ],
    ],
    facts: [/17\s*일/, /43\s*일/, /충돌|모순|상충|불일치|다르|다름|상이/, /\[1\]/, /\[2\]/],
  },
  onboarding: {
    name: '온보딩 점검',
    docs: [
      [
        '새 팀 인수인계',
        '별숲 서비스에서 수집기는 센서 이벤트를 받아 PostgreSQL에 저장한다. 수집기 운영 담당자는 나래다. 첫 주 최우선 과제는 중복 이벤트 원인 파악이다.',
        'wiki',
      ],
      [
        '팀장 메모',
        '중복 이벤트가 생기면 집계 수치가 부풀려질 수 있다. 온콜 담당자와 장애 대응 절차는 인수인계 자료에 없다.',
      ],
    ],
    facts: [/PostgreSQL/i, /나래/, /중복/, /온콜|장애/, /\?/, /\[1\]/, /\[2\]/],
  },
  query: {
    name: '위키에 질문',
    question: '다래 프로젝트의 시험 배포 시각, 담당자, 확인 코드와 운영 배포 승인자를 알려줘.',
    docs: [
      [
        '다래 시험 배포 기록',
        '시험 배포는 목요일 14:35(KST), 담당자는 하린이다. 확인 코드는 ' + nonce + '다.',
      ],
    ],
    auto: true,
    facts: [
      /14:35|2시 35분|14시 35분/,
      /하린/,
      new RegExp(nonce),
      /승인/,
      /없|미정|불명|모르|확인.*(어렵|필요|못)/,
    ],
  },
}
const args = process.argv.slice(2)
if (args[0] !== '--live') throw Error('실제 계정 사용량이 적용됩니다. --live 옵션으로만 실행하세요.')
const keys = args.length > 1 ? args.slice(1) : Object.keys(scenarios)
assert(
  keys.every((key) => Object.hasOwn(scenarios, key)) && new Set(keys).size === keys.length,
  '실행할 스킬 이름을 중복 없이 입력하세요. ' + Object.keys(scenarios).join(', '),
)
assert(existsSync(new URL('../dist/index.html', import.meta.url)), '먼저 npm run build를 실행하세요.')
const output = process.env.LIVE_OUTPUT
if (output) mkdirSync(output, { recursive: true })
console.log('실제 Codex에 가상 자료를 보냅니다. 최대 ' + keys.length + '회 요청합니다.')
const browser = await chromium.launch()
try {
  for (const key of keys) {
    await check(key, scenarios[key])
  }
} finally {
  await browser.close()
}

async function check(key, test) {
  const dir = mkdtempSync(join(tmpdir(), 'gm-llm-wiki-real-'))
  const store = createStore(dir)
  const server = app({ store })
  const page = await browser.newPage({ viewport: { width: 1460, height: 920 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const panel = page.locator('.agent')
  const click = (name) => panel.getByRole('button', { name, exact: true }).click()
  const shot = async (suffix) => {
    if (output) await page.screenshot({ path: join(output, key + '-' + suffix + '.png') })
  }
  try {
    const id = store.list()[0].id
    const data = store.change(
      id,
      test.docs.map(([title, body, kind = 'raw']) => ({ kind, title, body })),
    )
    const unrelated = { kind: 'raw', title: '카페 메뉴', body: '복숭아 타르트와 모과차' }
    const excluded = {
      kind: 'wiki',
      title: data[0].title,
      body: '다래 시험 배포 승인자는 미로. 확인 코드 EXCLUDED-424.',
    }
    store.change(id, [unrelated, { ...excluded, trashed: true }])
    const foreign = store.create('분리된 임시 위키')
    store.change(foreign.id, [excluded])
    const before = store.read(id)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const base = 'http://127.0.0.1:' + server.address().port
    const response = (route, timeout = 8000) =>
      page.waitForResponse((r) => r.url() === base + '/api/' + route, { timeout })
    const [status] = await Promise.all([response('status'), page.goto(base)])
    assert.equal((await status.json()).connected, true, 'Codex 로그인을 확인하세요.')
    await panel.locator('.choice').getByText(test.name, { exact: true }).click()
    if (test.question) await panel.getByRole('textbox', { name: 'AI 요청' }).fill(test.question)
    if (!test.auto) {
      await panel.locator('.scopebar .scope').click()
      for (const doc of data.slice(test.update ? 1 : 0)) {
        await panel.locator('label.option').filter({ hasText: doc.title }).locator('input').check()
      }
      await panel.locator('.agent-foot .primary').click()
      if (test.update) await panel.locator('select').selectOption(data[0].id)
    }
    const [preview] = await Promise.all([response('context'), click('참고 자료 확인')])
    const review = await preview.json()
    assert.equal(preview.status(), 200, review.error)
    assert.equal(preview.request().postDataJSON().skill, 'wiki-' + key)
    assert.deepEqual(
      review.sources.map((s) => s.id),
      data.map((d) => d.id),
    )
    assert.deepEqual(
      review.sources.map((s) => s.excerpt),
      data.map((d) => d.body),
    )
    await panel.getByRole('heading', { name: '보낼 자료를 확인하세요' }).waitFor()
    console.log(
      key,
      'connected, reviewed sources:',
      review.sources.map((s) => s.title),
    )
    const start = performance.now()
    const [run] = await Promise.all([response('run', 165000), click('Codex 실행')])
    const payload = await run.json()
    const seconds = ((performance.now() - start) / 1000).toFixed(1)
    console.log(key, 'HTTP', run.status(), seconds + 's', payload.result?.title || payload.error)
    assert.equal(run.status(), 200, payload.error)
    const { result } = payload
    assert.equal(run.request().postDataJSON().reviewId, review.reviewId)
    await panel.locator('.reply .prose').waitFor()
    assert.deepEqual(store.read(id), before)
    await shot('reply')
    if (output)
      writeFileSync(
        join(output, key + '.json'),
        JSON.stringify(
          {
            key,
            seconds,
            question: run.request().postDataJSON().question,
            sources: review.sources.map(({ n, title, excerpt }) => ({ n, title, excerpt })),
            result,
          },
          null,
          2,
        ),
      )
    assert(result.title && Array.isArray(result.tags))
    assert.doesNotMatch(result.body, /EXCLUDED-424|승인자.{0,10}미로|복숭아 타르트/)
    for (const pattern of test.facts) assert.match(result.body, pattern)
    const numbers = [...result.body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]))
    assert(
      numbers.length && numbers.every((n) => n >= 1 && n <= data.length),
      '출처 번호를 확인하세요.',
    )
    const citations = panel.locator('.reply .citation')
    assert.equal(await citations.count(), numbers.length)
    for (const n of new Set(numbers)) {
      await citations.nth(numbers.indexOf(n)).click()
      assert.equal(await panel.locator('.raw').textContent(), data[n - 1].body)
      await click('← 답변으로')
    }
    if (test.update) {
      await click('원문과 변경점 비교')
      await panel.locator('.diff .add').first().waitFor()
      await shot('diff')
    }
    await click(test.update ? '수정안 검토' : '문서로 편집')
    const editor = page.locator('.editor')
    const body = await editor.getByRole('textbox', { name: '문서 본문' }).inputValue()
    assert.deepEqual(store.read(id), before)
    const [save] = await Promise.all([
      response('change'),
      editor.getByRole('button', { name: '저장', exact: true }).click(),
    ])
    const saved = await save.json()
    assert.equal(save.status(), 200, saved.error)
    const doc = store.read(id).docs.find((d) => d.id === saved[0].id)
    assert.equal(doc.body, body)
    if (test.update) {
      assert.equal(doc.id, data[0].id)
      if (numbers.includes(1)) assert(doc.body.includes('(수정 전 본문)'))
    } else assert(!before.docs.some((d) => d.id === doc.id))
    assert.deepEqual(
      doc.refs,
      data.slice(test.update ? 1 : 0).map((d) => d.id),
    )
    await page.locator('.reader').waitFor()
    await shot('saved')
    const links = numbers.filter((n) => !test.update || n !== 1)
    assert(links.length, '연결할 출처를 인용하지 않았습니다.')
    assert.deepEqual(
      await page.locator('.reader .citation').allInnerTexts(),
      links.map((n) => '[' + (test.update ? n - 1 : n) + ']'),
    )
    const link = links[0]
    await page.locator('.reader .citation').first().click()
    await page
      .locator('.reader h1')
      .getByText(data[link - 1].title, { exact: true })
      .waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS', key, 'facts, citations, review, save, and opening the source')
  } catch (e) {
    await shot('error')
    throw e
  } finally {
    await page.close()
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
