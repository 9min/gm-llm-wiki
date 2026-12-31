import { createHash } from 'node:crypto'

// File formats, dates and boilerplate should never connect two unrelated projects.
const common = new Set(
  (
    'pdf word doc docx excel xlsx xls xlsm txt md markdown csv log json the and for meeting notes project update ' +
    '회의 회의록 자료 원본 문서 위키 내용 공지 변경 변경사항 수정 정리 일정 현황 보고 공유 기록 업무 계획 예정 ' +
    '담당 담당자 기한 완료 진행 확인 검토 논의 결정 확정 요청 관리 업데이트 추가 관련 참고 중요 결과 항목 ' +
    '이후 이전 최종 신규 최신 기준 작업 내역 오늘 이번 내일 오전 오후 주간 일일 월간 보고서 프로젝트 서비스 ' +
    '대한 위해 하는 있는 합니다 있다 그리고 또는 통해 사용 사항 준비 버전 초안 페이지 시트 kst'
  ).split(' '),
)
const normalize = (s) => s.normalize('NFKC').toLowerCase()
const withoutExtension = (s) => s.replace(/\.(pdf|docx?|xlsx?|xlsm|txt|md|markdown|csv|log|json)$/i, '')
const issue = /^[a-z][a-z0-9]*-\d+$/
function terms(text) {
  const result = new Set()
  for (const m of normalize(text).matchAll(/[a-z][a-z0-9]*-\d+|[\p{Letter}\p{Number}]+/gu)) {
    let term = m[0]
    if (/^[가-힣]{3,}$/.test(term))
      term = term.replace(/(에서|으로|까지|은|는|이|가|을|를|의|에|와|과|도)$/, '')
    if (term.length < 2 || term.length > 48 || common.has(term) || /^\d|^v\d/.test(term)) continue
    result.add(term)
    if (result.size >= 2400) break
  }
  return result
}
const intersection = (a, b) => [...a].filter((t) => b.has(t))
const signature = (d) => createHash('sha256').update(d).digest('hex')

// Only untouched generated sections are removable. An edited section belongs
// to the author, including when a Markdown file was changed outside the app.
export function tracked(doc, entries = doc.updates) {
  const kept = []
  let start = 0
  for (const entry of entries || []) {
    const part = doc.body.slice(start, start + entry.size)
    if (!doc.refs.includes(entry.source) || signature(part) !== entry.hash) continue
    kept.push(entry)
    start += entry.size
  }
  return kept
}
export const baseBody = (doc) => doc.body.slice((doc.updates || []).reduce((n, u) => n + u.size, 0))

export function removeUpdates(page, sources) {
  const discard = new Set()
  let body = '',
    offset = 0
  for (const u of page.updates) {
    if (sources.has(u.source)) {
      discard.add(u.source)
      if (u.peer) discard.add(u.peer)
    } else body += page.body.slice(offset, offset + u.size)
    offset += u.size
  }
  body += page.body.slice(offset)
  return {
    ...page,
    body,
    updates: page.updates.filter((u) => !sources.has(u.source)),
    refs: page.refs.filter((id) => !discard.has(id) || body.includes('#source-' + id)),
  }
}

function profile(doc, body) {
  const title = normalize(withoutExtension(doc.title)).trim()
  const heading = terms(title + ' ' + doc.tags.join(' '))
  const all = new Set([...heading, ...terms(body.replace(/#source-[\da-f-]+/gi, ''))])
  return { title, heading, all }
}

function similarity(page, target, incoming, previous) {
  const same = page.refs.some((id) => previous.has(id))
  const overlap = intersection(target.all, incoming.all)
  const important = overlap.filter((t) => target.heading.has(t) || incoming.heading.has(t))
  const subject = intersection(incoming.heading, target.all)
  const named = intersection(target.heading, incoming.heading)
  const ticket = overlap.filter((t) => issue.test(t))
  const exact = target.title === incoming.title && target.heading.size > 0
  const mentioned = incoming.mentions.has(target.title)
  // A single generic match in running text is too weak. A project label
  // repeated in both headings, an issue key or an explicit link is stronger.
  const strong = same || exact || mentioned || ticket.length > 0
  if (!strong) {
    if (incoming.heading.size && !subject.length && !important.some((t) => t.length >= 3)) return
    const sharedTopic = named.some(
      (t) =>
        t.length >= 3 ||
        target.heading.size === 1 ||
        incoming.heading.size === 1 ||
        page.tags.some((tag) => normalize(tag) === t),
    )
    if (!sharedTopic && !(important.length && overlap.length >= 2)) return
  }
  const keys = [...new Set([...ticket, ...named, ...important, ...overlap])]
  const score =
    (same ? 90 : 0) +
    (exact || mentioned ? 70 : 0) +
    Math.min(3, ticket.length) * 15 +
    named.length * 5 +
    important.length * 3 +
    Math.min(overlap.length, 10)
  const reason = same
    ? '같은 이름의 원본'
    : mentioned
      ? '문서 제목 언급'
      : keys
          .slice(0, 3)
          .map((t) => (issue.test(t) ? t.toUpperCase() : t))
          .join(' · ')
  return { score, keys, reason, strong, relevance: subject.length }
}

// Use verbatim, source-ordered lines. Never promote an import timestamp
// to a decision date or invent values that were absent from the new material.
function highlights(body, keys) {
  const focus = new Set(keys.slice(0, 20))
  const best = []
  let index = 0
  for (const match of body.matchAll(/[^\n\r]+/g)) {
    const line = match[0].trim().replace(/\s+/g, ' ')
    if (!line || /^\d+쪽$/.test(line) || best.some((x) => x.text === line)) continue
    const words = terms(line)
    const hits = intersection(focus, words)
    const action =
      /(완료|확정|변경|취소|승인|보류|결정|기한|금액|연기|배포|통과|담당|중단|마감|재개|closed|approved|deadline|done)/i.test(
        line,
      )
    const score =
      hits.length * 3 +
      (hits.some((t) => issue.test(t)) ? 10 : 0) +
      (action ? 5 : 0) +
      (/\d/.test(line) ? 2 : 0) +
      (line.length >= 12 ? 2 : 0)
    let start = 0
    if (line.length > 210 && hits.length) start = Math.max(0, normalize(line).indexOf(hits[0]) - 55)
    const text =
      (start ? '…' : '') +
      line.slice(start, start + 210).toWellFormed() +
      (line.length > start + 210 ? '…' : '')
    best.push({ score, index: index++, text })
    best.sort((a, b) => b.score - a.score || a.index - b.index)
    if (best.length > 3) best.pop()
  }
  return best.sort((a, b) => a.index - b.index).map((b) => b.text)
}

const escape = (s) => s.replace(/[\\\x60*_[\]{}()#<>!|~&]/g, '\\$&')
export function additions(sources, pages, docs) {
  const targets = pages.map((page) => ({ page, target: profile(page, baseBody(page)) }))
  const changed = new Map()
  for (const { source, peer } of sources) {
    const incoming = profile(source, source.body)
    incoming.mentions = new Set(
      [...normalize(source.body).matchAll(/\[\[([^\]\n]{1,200})\]\]/g)].map((m) => m[1].trim()),
    )
    const previous = new Set(
      docs
        .filter((d) => !d.trashed && d.kind === 'raw' && normalize(d.title) === normalize(source.title))
        .map((d) => d.id),
    )
    const ranked = []
    for (const { page, target } of targets) {
      const match = similarity(page, target, incoming, previous)
      if (match) ranked.push({ ...match, page })
    }
    // If the new title identifies a more specific topic (e.g. a project's
    // budget), don't also update every page bearing just the project name.
    const threshold = ranked.reduce((n, m) => Math.max(n, Math.min(m.relevance, 2)), 0)
    const direct = ranked.some((m) => m.strong)
    const matches = ranked.filter((m) => m.strong || (!direct && m.relevance >= threshold))
    for (const { page, keys, reason } of matches.sort((a, b) => b.score - a.score).slice(0, 5)) {
      const current = changed.get(page.id) || page
      if (current.refs.includes(source.id) || current.refs.length >= 100) continue
      const quote = highlights(source.body, keys)
      if (!quote.length) continue
      const block =
        '## 새 자료 · [' +
        escape(source.title) +
        '](#source-' +
        source.id +
        ')\n\n' +
        quote.map((line) => '> ' + escape(line)).join('  \n') +
        '\n\n---\n\n'
      if (Buffer.byteLength(current.body) + Buffer.byteLength(block) > 1048576) continue
      const refs = [...current.refs, source.id]
      const update = { source: source.id, reason, size: block.length, hash: signature(block) }
      if (peer && refs.length < 100) {
        refs.push(peer.id)
        update.peer = peer.id
      }
      changed.set(page.id, {
        ...current,
        refs,
        body: block + current.body,
        updates: [update, ...(current.updates || [])],
      })
    }
  }
  return [...changed.values()]
}
