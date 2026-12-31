import { useState } from 'react'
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
} from 'lucide-react'
import { date, download, type Doc, type Draft } from './core'

export function Prose({ body }: { body: string }) {
  return (
    <div className="prose">
      <Markdown
        remarkPlugins={[gfm]}
        skipHtml
        components={{
          img: ({ alt }) => <i>{alt || '외부 이미지'}</i>,
          a: ({ href, children }) =>
            /^https?:\/\//i.test(href || '') ? (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {body}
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
  const links = doc.refs
    .map((id) => docs.find((d) => d.id === id && !d.trashed))
    .filter((d): d is Doc => !!d)
    .concat(docs.filter((d) => !d.trashed && !doc.refs.includes(d.id) && d.refs.includes(doc.id)))
  return (
    <article className="narrow">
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
      {doc.kind === 'raw' ? <pre className="raw">{doc.body}</pre> : <Prose body={doc.body} />}
      {!!links.length && (
        <div className="refs">
          <h3>연결된 문서</h3>
          {links.map((d) => (
            <button key={d.id} onClick={() => open(d)} className="quiet">
              <Link2 />
              {d.title}
            </button>
          ))}
        </div>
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
  const [preview, setPreview] = useState(false),
    [refs, setRefs] = useState(draft.refs)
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
      className="narrow editor"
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
          <button className="quiet" onClick={() => setPreview(!preview)}>
            {preview ? '편집으로' : '미리보기'}
          </button>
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
      {preview ? (
        <Prose body={body} />
      ) : (
        <textarea
          className="writing"
          aria-label="문서 본문"
          placeholder="Markdown으로 자유롭게 작성하세요."
          value={body}
          onChange={(e) => {
            dirty()
            setBody(e.target.value)
          }}
        />
      )}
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
