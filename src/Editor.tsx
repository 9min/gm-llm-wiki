import { useRef, useState } from 'react'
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

export function Prose({
  body,
  cite,
  total = 0,
  onSource,
}: {
  body: string
  cite?: (n: number) => void
  total?: number
  onSource?: (id: string) => void
}) {
  const content = cite
    ? body.replace(/\[(\d+)\](?!\()/g, (whole, n) =>
        Number(n) > 0 && Number(n) <= total ? '[' + n + '](#cite-' + n + ')' : whole,
      )
    : body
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
            ) : onSource && href?.startsWith('#source-') ? (
              <button className="citation" onClick={() => onSource(href.slice(8))}>
                {children}
              </button>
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
}: {
  doc: Doc
  docs: Doc[]
  back: () => void
  open: (d: Doc) => void
  edit: () => void
  save: (d: Doc) => void
  run: () => void
}) {
  const [limit, setLimit] = useState(80000)
  const links = doc.refs
    .map((id) => docs.find((d) => d.id === id && !d.trashed))
    .filter((d): d is Doc => !!d)
  const backLinks = docs.filter((d) => !d.trashed && d.refs.includes(doc.id))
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
      {doc.kind === 'raw' ? (
        <pre className="raw">{doc.body.slice(0, limit)}</pre>
      ) : (
        <Prose
          body={doc.body.slice(0, limit)}
          onSource={(id) => {
            const d = links.find((d) => d.id === id)
            if (d) open(d)
          }}
        />
      )}
      {doc.body.length > limit && (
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
  draft,
  docs,
  onSave,
  back,
  dirty,
}: {
  draft: Draft
  docs: Doc[]
  onSave: (d: Draft) => void
  back: () => void
  dirty: () => void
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
  function submit() {
    onSave({
      ...draft,
      title: title.trim(),
      body,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      refs,
    })
  }
  return (
    <div
      className="editor pad"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 's') {
          e.preventDefault()
          if (title.trim()) submit()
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
          <button className="primary" disabled={!title.trim()} onClick={submit}>
            <Check /> 저장
          </button>
        </div>
      </div>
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
        <small>{body.length.toLocaleString()}자</small>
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
          .slice(0, 60)
          .map((d) => (
            <label className="option" key={d.id}>
              <input
                type="checkbox"
                checked={refs.includes(d.id)}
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
