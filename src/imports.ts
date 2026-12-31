import { api, err, readFiles, type Doc, type Result, type Source } from './core'
import { citeMarkdown } from './citations'

export const office = /\.(pdf|xls|xlsx|xlsm|doc|docx)$/i
export const acceptFiles = '.pdf,.xlsx,.xls,.xlsm,.docx,.doc,.txt,.md,.markdown,.csv,.json,.log'
export type Imported = {
  name: string
  status: string
  active?: 'read' | 'summarize'
  docs?: Doc[]
  related?: Doc[]
  duplicate?: boolean
  warnings?: string[]
  error?: string
  summary?: boolean
}
type Session = {
  workspace: string
  signal: AbortSignal
  canSend: () => boolean
  autoUpdate: boolean
  report: (items: Imported[], added?: Doc[]) => void
}

function encode(file: File) {
  if (file.size > 25 * 1024 * 1024) throw Error('파일당 25 MB까지 가져올 수 있습니다.')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('파일을 열 수 없습니다. 읽기 권한을 확인하세요.'))
    reader.readAsDataURL(file)
  })
}

function parts(text: string) {
  const ranges = []
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + 60000)
    if (end < text.length) {
      const line = text.lastIndexOf('\n', end - 1)
      if (line >= start + 54000) end = line + 1
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    }
    ranges.push({ start, end })
    start = end
  }
  return ranges
}

export function requests(item: Imported) {
  if (!item.docs?.[1] || item.duplicate || item.summary) return 0
  const count = parts(item.docs[0].body).length
  return count <= 5 ? count : 0
}

// Use the same review and revision checks as the AI panel, restricted to the
// text just imported. Never use search or include other workspace documents.
async function summarize(
  { workspace, signal, canSend }: Session,
  [raw, wiki]: Doc[],
  progress: (status: string) => void,
) {
  const ranges = parts(raw.body)
  const notes: string[] = []
  const tags = new Set(wiki.tags)
  for (const [index, range] of ranges.entries()) {
    const sequence = ranges.length === 1 ? '' : index + 1 + '/' + ranges.length
    progress('Codex 요약 중 ' + sequence)
    const payload = {
      workspace,
      ids: [raw.id],
      skill: 'wiki-ingest',
      range,
      question:
        (sequence ? '긴 자료의 ' + sequence + ' 구간입니다. ' : '') +
        '이 자료의 핵심 내용을 3~6개 항목으로 간결하게 정리해 줘. 주요 수치, 결정, 담당자, 일정은 근거가 있는 경우에만 포함하고 시트명이나 쪽 번호가 있으면 함께 표시해 줘. 각 근거는 [1]로 인용하고 제목은 본문에 반복하지 마.',
    }
    const { reviewId, sources } = await api<{ reviewId: string; sources: Source[] }>(
      'context',
      payload,
      signal,
    )
    const source = sources[0]
    if (
      !reviewId ||
      sources.length !== 1 ||
      source.id !== raw.id ||
      source.title !== raw.title ||
      source.bodyHash !== raw.bodyHash ||
      source.rev !== raw.rev ||
      source.offset !== range.start ||
      source.excerpt !== raw.body.slice(range.start, range.end)
    )
      throw Error('원본이 변경되어 전송을 중단했습니다.')
    if (!canSend()) throw Error('자동 요약을 꺼서 전송을 중단했습니다.')
    const { result } = await api<{ result: Result }>('run', { ...payload, reviewId }, signal)
    result.tags.forEach((tag) => tags.add(tag))
    const linked = citeMarkdown(result.body, (n) =>
      n === 1 ? '[[1]](#source-' + raw.id + ')' : undefined,
    )
    notes.push((sequence ? '### ' + sequence + ' 구간\n\n' : '') + linked)
  }
  const summary = '## Codex 요약\n\n' + notes.join('\n\n') + '\n\n---\n\n'
  const body = summary + wiki.body
  const next = {
    ...wiki,
    tags: [...tags].slice(0, 15),
    body:
      new TextEncoder().encode(body).length <= 1048576
        ? body
        : summary + '전체 내용은 연결된 원본 자료에서 확인하세요.',
    evidence: [{ id: raw.id, rev: raw.rev, bodyHash: raw.bodyHash }],
  }
  const [saved] = await api<Doc[]>('change', { workspace, docs: [next] }, signal)
  return [raw, saved]
}

export async function importBatch(session: Session, files: File[], previous: Imported[]) {
  const { workspace, signal, report, canSend } = session
  const items: Imported[] = files.length
    ? files.map((file) => ({ name: file.name.normalize(), status: '대기 중' }))
    : [...previous]
  function update(i: number, changes: Partial<Imported>) {
    items[i] = { ...items[i], active: undefined, ...changes }
    report([...items], changes.docs && [...changes.docs, ...(changes.related || [])])
  }
  // Save all local results before starting any remote calls.
  for (const [i, file] of files.entries()) {
    if (signal.aborted) break
    update(i, { status: '내용 읽는 중', active: 'read' })
    try {
      // Files in this drop are peers. Only update pages that already existed
      // before it started, so one selection cannot depend on picker order.
      const skip = items.flatMap((item) => (!item.duplicate && item.docs?.[1] ? [item.docs[1].id] : []))
      const options = { workspace, autoUpdate: session.autoUpdate, skip }
      if (!office.test(file.name)) {
        const [raw, ...related] = await api<Doc[]>(
          'change',
          { ...options, docs: await readFiles([file]) },
          signal,
        )
        update(i, { docs: [raw], related, status: '텍스트 원본 저장' })
        continue
      }
      const result = await api<{
        docs: Doc[]
        related?: Doc[]
        warnings: string[]
        duplicate: boolean
      }>('import', { ...options, name: items[i].name, data: await encode(file) }, signal)
      if (!result.duplicate && parts(result.docs[0].body).length > 5)
        result.warnings.push(
          '긴 문서여서 이 PC에서만 정리했습니다. Codex 요약은 최대 5개 구간까지 가능합니다.',
        )
      update(i, { ...result, status: result.duplicate ? '기존 위키 유지' : '위키 생성 완료' })
    } catch (e) {
      if (!signal.aborted) update(i, { error: err(e), status: '가져오기 실패' })
    }
  }
  if (!signal.aborted && canSend() && items.some(requests)) {
    const login = await api<{ connected: boolean }>('status', {}, signal).catch(() => null)
    for (const [i, item] of items.entries()) {
      if (signal.aborted || !canSend()) break
      if (!requests(item) || !item.docs) continue
      try {
        if (!login?.connected) throw Error('Codex 로그인을 확인하고 다시 시도하세요.')
        const docs = await summarize(session, item.docs, (status) =>
          update(i, { status, active: 'summarize', error: undefined }),
        )
        update(i, { docs, status: 'Codex 요약 완료', summary: true, error: undefined })
      } catch (e) {
        if (!signal.aborted) update(i, { status: '위키 저장 · 요약 실패', error: err(e) })
      }
    }
  }
  if (signal.aborted) {
    items.forEach((item, i) => {
      if (!item.docs && !item.error) update(i, { status: '가져오기 중지' })
      if (item.active === 'summarize') update(i, { status: '위키 저장 · 요약 중지' })
    })
  }
  return items
}
