import { useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  MessageCircleQuestion,
  Sparkles,
  X,
} from 'lucide-react'
import type { Doc } from './core'
import { requests, type Imported } from './imports'

export function AutoSummary({ active, change }: { active: boolean; change: (value: boolean) => void }) {
  return (
    <div className="auto-summary">
      <label className="row">
        <input type="checkbox" checked={active} onChange={(e) => change(e.target.checked)} />새 파일을
        Codex로 자동 요약
      </label>
      <small>
        이 브라우저의 현재 워크스페이스에 적용됩니다. 켜면 PDF·Excel·Word의 파일명과 추출한 본문이
        Codex로 전송되고 요약이 저장됩니다. 파일당 최대 5번 요청하며 계정 사용량에 포함됩니다.
      </small>
    </div>
  )
}

export function ImportResults({
  items,
  workspace,
  busy,
  stop,
  close,
  open,
  summarize,
  ask,
  automatic,
}: {
  items: Imported[]
  workspace: string
  busy: boolean
  stop: () => void
  close: () => void
  open: (doc: Doc) => void
  summarize: () => void
  ask?: (ids: string[]) => void
  automatic: boolean
}) {
  const list = useRef<HTMLUListElement>(null)
  const total = items.reduce((n, item) => n + requests(item), 0)
  const created = items.filter((item) => item.docs?.[1] && !item.duplicate).length
  const current = items.findIndex((item) => item.active)
  useEffect(() => {
    if (busy && current >= 0) list.current?.children[current]?.scrollIntoView({ block: 'nearest' })
  }, [busy, current])
  const heading = busy
    ? items[current]?.active === 'summarize'
      ? 'Codex로 요약하는 중'
      : '파일을 정리하는 중'
    : created > 0
      ? '위키 문서 ' + created + '개를 만들었습니다'
      : '가져오기 결과'
  const first = items[0]?.docs?.at(-1)
  // The two representations of an imported file share a single original.
  // Skip failed imports and repeated drops; never silently truncate an explicit selection.
  const originals = new Map<string, Doc>()
  const related = new Map<string, Doc>()
  for (const item of items) {
    const doc = item.docs?.[0]
    if (doc?.kind === 'raw') originals.set(doc.id, doc)
    for (const page of item.related || []) related.set(page.id, page)
  }
  const canAsk =
    originals.size <= 12 && [...originals.values()].reduce((n, d) => n + d.body.length, 0) <= 60000
  return (
    <section className="dialog file-results">
      <div className="line">
        <h2 aria-live="polite">{heading}</h2>
        {!busy && (
          <button className="icon" aria-label="닫기" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <p>
        {workspace} · 파일 {items.length}개{busy && automatic && ' · Codex 자동 요약 켜짐'}
      </p>
      <ul ref={list}>
        {items.map(({ name, status, docs, warnings, error }, i) => {
          const Icon = /\.xls/i.test(name) ? FileSpreadsheet : FileText
          const target = docs?.at(-1)
          return (
            <li key={i}>
              <Icon />
              <div>
                <b>{name}</b>
                <small>{status}</small>
                {warnings?.map((warning) => (
                  <small key={warning}>{warning}</small>
                ))}
                {error && <small className="error">{error}</small>}
              </div>
              {busy && current === i ? (
                <LoaderCircle className="reading-file" aria-label="진행 중" />
              ) : !busy && target && items.length > 1 ? (
                <button className="link" onClick={() => open(target)} aria-label={name + ' 열기'}>
                  열기
                  <ArrowUpRight />
                </button>
              ) : error ? (
                <CircleAlert className="error" />
              ) : (
                target && <Check className="saved-file" />
              )}
            </li>
          )
        })}
      </ul>
      <small>원본 자료에는 파일에서 읽은 텍스트가 저장됩니다. 원본 파일은 따로 보관하세요.</small>
      {!busy && related.size > 0 && (
        <details className="linked-pages" open={related.size <= 3}>
          <summary>기존 문서 {related.size}개에 자동 반영</summary>
          {[...related.values()].map((d) => (
            <button key={d.id} className="link" onClick={() => open(d)}>
              {d.title}
              <ArrowUpRight />
            </button>
          ))}
        </details>
      )}
      {!busy && ask && originals.size > 0 && (
        <div className="import-question">
          {canAsk ? (
            <>
              <button className="outline" onClick={() => ask([...originals.keys()])}>
                <MessageCircleQuestion />
                원본 {originals.size}개로 질문
              </button>
              <small>
                AI 도우미에 원본을 첨부합니다. 질문을 작성하고 전송할 자료를 확인한 뒤 ‘Codex 실행’을
                누르세요.
              </small>
            </>
          ) : (
            <small>
              AI 도우미에서 질문에 필요한 자료를 직접 선택하세요. 한 번에 최대 12개, 합계 60,000자까지
              첨부할 수 있습니다.
            </small>
          )}
        </div>
      )}
      {!busy && total > 0 && (
        <div className="summary-offer">
          <button className="link" onClick={summarize}>
            <Sparkles />
            Codex 요약 추가
          </button>
          <small>
            새 파일의 이름과 추출한 본문을 Codex로 보내 요약을 저장합니다. 이번 요청 {total}건은 계정
            사용량에 포함됩니다. {!automatic && '자동 요약은 설정 및 백업에서 켤 수 있습니다.'}
          </small>
        </div>
      )}
      <div className="row end">
        {busy ? (
          <button className="outline" onClick={stop}>
            중지
          </button>
        ) : (
          <>
            {items.length === 1 && first ? (
              <>
                <button className="quiet" onClick={close}>
                  닫기
                </button>
                <button className="primary" onClick={() => open(first)}>
                  문서 열기
                </button>
              </>
            ) : (
              <button className="primary" onClick={close}>
                확인
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
