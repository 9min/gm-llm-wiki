import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { citeMarkdown } from './citations'
import { rememberDraft } from './draft'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  Link2,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Heading2,
  Bold,
  Italic,
  List,
  ListChecks,
  Quote,
  Code,
  Columns2,
  Eye,
  PenLine,
} from 'lucide-react'
import { date, download, type Doc, type Draft } from './core'

const Compare = lazy(() => import('./Changes'))
export function Changes(props: { before: string; after: string }) {
  return (
    <Suspense fallback={<p>변경점을 확인하는 중입니다.</p>}>
      <Compare {...props} />
    </Suspense>
  )
}

export function Prose({
  body,
  cite,
  total = 0,
  onSource,
  sources,
}: {
  body: string
  cite?: (n: number) => void
  total?: number
  onSource?: (id: string) => void
  sources?: Doc[]
}) {
  const content = useMemo(
    () =>
      cite
        ? citeMarkdown(body, (n) => (n <= total ? '[' + n + '](#cite-' + n + ')' : undefined))
        : body,
    [body, cite, total],
  )
  return (
    <div className="prose">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: ({ alt }) => <i>{alt || '외부 이미지'}</i>,
          a: ({ href, children }) =>
            cite && href?.startsWith('#cite-') ? (
              <button className="citation" onClick={() => cite(Number(href.slice(6)))}>
                {children}
              </button>
            ) : onSource &&
              href?.startsWith('#source-') &&
              sources?.some((d) => d.id === href.slice(8)) ? (
              <button className="citation" onClick={() => onSource(href.slice(8))}>
                {children}
              </button>
            ) : onSource && href?.startsWith('#source-') ? (
              <span className="hint" title="연결된 출처를 찾을 수 없습니다">
                {children}
              </span>
            ) : /^https?:\/\//i.test(href || '') ? (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
export function Reader({
  doc,
  docs,
  back,
  open,
  edit,
  save,
  run,
  undo,
  merge,
}: {
  doc: Doc
  docs: Doc[]
  back: () => void
  open: (d: Doc) => void
  edit: () => void
  save: (d: Doc) => void
  run: () => void
  undo: (id: string) => void
  merge?: (id: string) => void
}) {
  const [limit, setLimit] = useState(80000)
  const links = doc.refs
    .map((id) => docs.find((d) => d.id === id && !d.trashed))
    .filter((d): d is Doc => !!d)
  const backLinks = docs.filter((d) => !d.trashed && d.refs.includes(doc.id))
  const affected = backLinks.filter((d) =>
    d.updates?.some((u) => u.source === doc.id || u.peer === doc.id),
  )
  let offset = 0
  const sections = doc.updates?.map((entry, i) => {
    const block = doc.body.slice(offset, offset + entry.size)
    offset += entry.size
    const source = links.find((d) => d.id === entry.source)
    if (!source) return null
    return (
      <details key={entry.source} className="auto-entry" open={i === 0}>
        <summary>{source.title}</summary>
        <small>연결 근거 · {entry.reason}</small>
        <Prose body={block.slice(block.indexOf('\n\n') + 2).replace(/\n\n---\n\n$/, '')} />
        <div className="row">
          <button className="link" onClick={() => open(source)}>
            <FileText />
            {source.kind === 'raw' ? '원본 보기' : '출처 보기'}
          </button>
          {!doc.trashed && merge && (
            <button className="link" onClick={() => merge(source.id)}>
              <Sparkles />
              본문에 통합 검토
            </button>
          )}
          {!doc.trashed && (
            <button
              className="quiet"
              onClick={() => {
                if (
                  confirm(
                    '이 문서에서 ‘' +
                      source.title +
                      '’의 자동 발췌와 연결을 제거할까요? 자료와 직접 쓴 본문은 유지됩니다.',
                  )
                )
                  undo(source.id)
              }}
            >
              <RotateCcw />
              반영 취소
            </button>
          )}
        </div>
      </details>
    )
  })
  const body = doc.body.slice(offset)
  return (
    <article className="reader pad">
      <div className="line tools">
        <button className="quiet" onClick={back}>
          <ArrowLeft /> 목록
        </button>
        <div className="row">
          {doc.trashed ? (
            <button className="primary" onClick={() => save({ ...doc, trashed: false })}>
              <RotateCcw /> 복원
            </button>
          ) : (
            <>
              <button
                className={'icon ' + (doc.starred ? 'gold' : '')}
                aria-label="즐겨찾기 변경"
                onClick={() => save({ ...doc, starred: !doc.starred })}
              >
                <Star fill={doc.starred ? 'currentColor' : 'none'} />
              </button>
              <button
                className="icon"
                aria-label="파일 다운로드"
                onClick={() =>
                  download(
                    doc.title + (/\.(md|csv|log|txt|json)$/i.test(doc.title) ? '' : '.md'),
                    doc.body,
                  )
                }
              >
                <Download />
              </button>
              <button
                className="icon"
                aria-label="휴지통으로 이동"
                onClick={() => save({ ...doc, trashed: true })}
              >
                <Trash2 />
              </button>
              <button className="soft" onClick={run}>
                <Sparkles /> {doc.kind === 'raw' ? '자료 정리' : '질문'}
              </button>
              {doc.kind === 'wiki' && (
                <button className="primary" onClick={edit}>
                  <Pencil /> 편집
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <h1>{doc.title}</h1>
      <div className="row meta">
        <FileText size={15} />
        {doc.kind === 'raw' ? '원본' : '문서'} · {date(doc.updated)}
        {doc.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>
      {affected.length > 0 && (
        <details className="linked-pages" open={affected.length <= 3}>
          <summary>기존 문서 {affected.length}개에 자동 반영</summary>
          {affected.map((d) => (
            <button key={d.id} className="link" onClick={() => open(d)}>
              <Link2 />
              {d.title}
            </button>
          ))}
        </details>
      )}
      {!!sections?.length && (
        <section className="auto-updates">
          <div className="line">
            <strong>
              <Link2 />
              자동 반영 · {sections.length}건
            </strong>
            <small>최근에 추가한 자료부터 표시</small>
          </div>
          {sections}
          <small>아래는 기존 본문입니다. 내용이 다르면 원본의 결정 날짜를 확인하세요.</small>
        </section>
      )}
      {doc.kind === 'raw' ? (
        <pre className="raw">{body.slice(0, limit)}</pre>
      ) : (
        <Prose
          body={body.slice(0, limit)}
          sources={links}
          onSource={(id) => {
            const d = links.find((d) => d.id === id)
            if (d) open(d)
          }}
        />
      )}
      {body.length > limit && (
        <button className="outline" onClick={() => setLimit(limit + 80000)}>
          더 읽기
        </button>
      )}
      {(!!links.length || !!backLinks.length) && (
        <section className="refs">
          {[links, backLinks].map(
            (group, i) =>
              group.length > 0 && (
                <div key={i}>
                  <h3>
                    {i ? '이 문서를 참조하는 문서' : '연결 문서 및 출처'} · {group.length}
                  </h3>
                  {group.map((d) => (
                    <button key={d.id} className="quiet" onClick={() => open(d)}>
                      <Link2 />
                      {d.title}
                      <small>{d.kind === 'wiki' ? '문서' : '원본'}</small>
                    </button>
                  ))}
                </div>
              ),
          )}
        </section>
      )}
    </article>
  )
}

export function Editor({
  workspace,
  resumed,
  saving,
  draft,
  docs,
  onSave,
  back,
  dirty,
  hasEdits,
}: {
  workspace: string
  resumed: boolean
  saving: boolean
  draft: Draft
  docs: Doc[]
  onSave: (d: Draft) => void
  back: () => void
  dirty: () => void
  hasEdits: () => boolean
}) {
  const [title, setTitle] = useState(draft.title),
    [body, setBody] = useState(draft.body),
    [tags, setTags] = useState(draft.tags.join(', '))
  const [mode, setMode] = useState<'edit' | 'preview' | 'split'>('edit'),
    [refs, setRefs] = useState(draft.refs)
  const text = useRef<HTMLTextAreaElement>(null)
  const formats = [
    ['제목', Heading2, '## ', ''],
    ['굵게', Bold, '**', '**'],
    ['기울임', Italic, '*', '*'],
    ['목록', List, '- ', ''],
    ['체크리스트', ListChecks, '- [ ] ', ''],
    ['인용', Quote, '> ', ''],
    ['코드', Code, '`', '`'],
  ] as const
  function format(before: string, after: string) {
    const field = text.current
    if (!field) return
    let a = field.selectionStart,
      b = field.selectionEnd
    if (!after) a = body.lastIndexOf('\n', a - 1) + 1
    const next = body.slice(0, a) + before + body.slice(a, b) + after + body.slice(b)
    setBody(next)
    dirty()
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(a + before.length, b + before.length)
    })
  }
  const [find, setFind] = useState('')
  const possible = docs.filter((d) => !d.trashed && d.id !== draft.id)
  const latest = docs.find((d) => d.id === draft.id)
  const conflict = !!draft.id && (latest?.rev !== draft.rev || latest?.bodyHash !== draft.bodyHash)
  const [evidence, setEvidence] = useState(draft.evidence || [])
  const changedSources = evidence.filter(
    (s) =>
      !docs.some((d) => d.id === s.id && d.rev === s.rev && d.bodyHash === s.bodyHash && !d.trashed),
  )
  const needsReview = changedSources.length > 0
  const conflictNote = useRef<HTMLElement>(null)
  const reviewNote = useRef<HTMLElement>(null)
  const [sync, setSync] = useState<'idle' | 'pending' | 'ready' | 'failed'>(resumed ? 'ready' : 'idle')
  useEffect(() => {
    if (needsReview) reviewNote.current?.scrollIntoView({ block: 'nearest' })
    else if (conflict) conflictNote.current?.scrollIntoView({ block: 'nearest' })
  }, [conflict, needsReview])
  function acceptSources() {
    dirty()
    setEvidence(
      evidence.flatMap((s) => {
        const d = possible.find((d) => d.id === s.id)
        return d ? [{ id: d.id, rev: d.rev, bodyHash: d.bodyHash }] : []
      }),
    )
    setRefs(
      refs.filter(
        (id) => !changedSources.some((s) => s.id === id) || possible.some((d) => d.id === id),
      ),
    )
  }
  function snapshot(): Draft {
    return {
      ...draft,
      evidence,
      title,
      body,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      refs,
    }
  }
  useEffect(() => {
    if (!hasEdits()) return
    setSync('pending')
    const store = () => {
      if (hasEdits()) setSync(rememberDraft(workspace, snapshot()) ? 'ready' : 'failed')
    }
    const hide = () => {
      if (document.visibilityState === 'hidden') store()
    }
    const timer = setTimeout(store, 350)
    window.addEventListener('pagehide', store)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', store)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [title, body, tags, refs, workspace, evidence])
  function submit(copy = false) {
    if (saving || needsReview || !title.trim() || (conflict && !copy)) return
    const item = snapshot()
    item.title = title.trim()
    if (copy) {
      delete item.id
      delete item.rev
      delete item.bodyHash
      item.title = item.title.slice(0, 193).replace(/[\uD800-\uDBFF]$/, '') + ' (사본)'
      item.refs = item.refs.filter((id) => docs.some((d) => d.id === id))
    }
    onSave(item)
  }
  return (
    <div
      className="editor pad"
      aria-busy={saving}
      inert={saving}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          if (needsReview) reviewNote.current?.scrollIntoView({ block: 'nearest' })
          else if (conflict) conflictNote.current?.scrollIntoView({ block: 'nearest' })
          else submit()
        }
      }}
    >
      <div className="line">
        <button className="quiet" onClick={back}>
          <ArrowLeft /> 취소
        </button>
        <div className="row">
          <div className="seg">
            <button aria-pressed={mode === 'edit'} onClick={() => setMode('edit')}>
              <PenLine />
              편집
            </button>
            <button aria-pressed={mode === 'split'} onClick={() => setMode('split')}>
              <Columns2 />
              분할
            </button>
            <button aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>
              <Eye />
              미리보기
            </button>
          </div>
          <button
            className="primary"
            disabled={!title.trim() || saving || conflict || needsReview}
            onClick={() => submit()}
          >
            <Check /> {saving ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
      {needsReview && (
        <section className="conflict" ref={reviewNote} role="alert">
          <h3>AI가 참고한 자료가 변경되었습니다</h3>
          <p>
            초안은 이전 자료를 바탕으로 작성됐습니다. 최신 내용을 확인하고 필요한 부분을 수정하세요.
            휴지통에 있는 자료는 연결에서 제외됩니다.
          </p>
          {changedSources.map((s) => {
            const source = docs.find((d) => d.id === s.id)
            return source && !source.trashed ? (
              <details key={s.id}>
                <summary>{source.title} · 최신 내용</summary>
                <pre className="raw">{source.body}</pre>
              </details>
            ) : (
              <p key={s.id} className="removed">
                {source?.title || '삭제된 자료'} · 연결 불가
              </p>
            )
          })}
          <button className="outline" onClick={acceptSources}>
            변경 확인 후 계속 편집
          </button>
        </section>
      )}
      {conflict && (
        <section className="conflict" ref={conflictNote} role="alert">
          <h3>다른 창에서 문서가 변경되었습니다</h3>
          <p>기존 문서에 덮어쓰지 않았습니다. 이 창에서 수정한 내용은 사본으로 저장할 수 있습니다.</p>
          {latest && (
            <details>
              <summary>최신 문서와 내 편집본 비교</summary>
              <p>
                최신 문서 · {latest.title} · {date(latest.updated)} {latest.trashed && '· 휴지통'}
              </p>
              <Changes before={latest.body} after={body} />
            </details>
          )}
          <button
            className="primary"
            disabled={!title.trim() || saving || needsReview}
            onClick={() => submit(true)}
          >
            {saving ? '저장 중…' : '내 편집본을 사본으로 저장'}
          </button>
        </section>
      )}
      {resumed && (
        <p className="resumed" role="status">
          이 탭에서 작성하던 초안을 복구했습니다. 위키에 반영하려면 저장하세요.
        </p>
      )}
      <input
        autoFocus
        maxLength={200}
        aria-label="문서 제목"
        className="titleinput"
        placeholder="문서 제목"
        value={title}
        onChange={(e) => {
          dirty()
          setTitle(e.target.value)
        }}
      />
      <input
        aria-label="태그"
        placeholder="태그를 쉼표로 구분해 입력하세요"
        value={tags}
        onChange={(e) => {
          dirty()
          setTags(e.target.value)
        }}
      />
      <div className="line formatbar">
        <div className="row">
          {formats.map(([label, Icon, before, after]) => (
            <button
              key={label}
              className="icon"
              aria-label={label}
              title={label}
              disabled={mode === 'preview'}
              onClick={() => format(before, after)}
            >
              <Icon />
            </button>
          ))}
        </div>
        <small className={sync === 'failed' ? 'error' : ''}>
          {sync === 'ready' ? '이 탭에 임시 저장됨 · ' : sync === 'failed' ? '임시 저장 실패 · ' : ''}
          {body.length.toLocaleString()}자
        </small>
      </div>
      <div className={'writing ' + mode}>
        {mode !== 'preview' && (
          <textarea
            ref={text}
            aria-label="문서 본문"
            placeholder="Markdown으로 자유롭게 작성하세요."
            value={body}
            onChange={(e) => {
              dirty()
              setBody(e.target.value)
            }}
          />
        )}
        {mode !== 'edit' && <Prose body={body} />}
      </div>
      <details>
        <summary>연결 문서 및 출처 {refs.length}개</summary>
        <input
          aria-label="연결 문서 검색"
          placeholder="문서 이름으로 찾기"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
        {possible
          .filter((d) => d.title.toLowerCase().includes(find.toLowerCase()))
          .sort((a, b) => Number(refs.includes(b.id)) - Number(refs.includes(a.id)))
          .slice(0, 100)
          .map((d) => (
            <label className="option" key={d.id}>
              <input
                type="checkbox"
                checked={refs.includes(d.id)}
                disabled={!refs.includes(d.id) && refs.length >= 100}
                onChange={(e) => {
                  dirty()
                  setRefs(e.target.checked ? [...refs, d.id] : refs.filter((i) => i !== d.id))
                }}
              />
              {d.title}
            </label>
          ))}
        {!possible.length && <p className="hint">다른 문서를 작성하면 연결할 수 있습니다.</p>}
      </details>
    </div>
  )
}
