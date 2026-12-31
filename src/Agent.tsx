import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, FileText, LoaderCircle, Sparkles, X } from 'lucide-react'
import {
  api,
  blank,
  err,
  type Draft,
  type Job,
  type Result,
  type Skill,
  type Source,
  type Wiki,
} from './core'
import { Prose } from './Editor'

export function Agent({
  wiki,
  skill,
  job,
  connected,
  edit,
  settings,
  bring,
  dirty,
}: {
  wiki: Wiki
  skill: Skill
  job: Job
  connected: boolean | null
  edit: (d: Draft) => void
  settings: () => void
  bring: () => void
  dirty: () => void
}) {
  const draft = skill.mode === 'draft'
  const docs = wiki.docs.filter((d) => !d.trashed)
  const [question, setQuestion] = useState(
    job.question ?? (skill.id === 'wiki-query' ? '' : skill.placeholder),
  )
  const [ids, setIds] = useState(job.ids),
    [target, setTarget] = useState(job.target || '')
  const [filter, setFilter] = useState(''),
    [preview, setPreview] = useState<Source[] | null>(null)
  const [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const cancel = useRef<AbortController | null>(null)
  useEffect(() => () => cancel.current?.abort(), [])
  const payload = { workspace: wiki.id, skill: skill.id, question, ids, target }
  function reset() {
    setPreview(null)
    setResult(null)
    setError('')
  }
  async function run() {
    setError('')
    setBusy(true)
    const c = (cancel.current = new AbortController())
    try {
      if (!preview) {
        const { sources } = await api<{ sources: Source[] }>('context', payload, c.signal)
        if (sources.some((s) => docs.find((d) => d.id === s.id)?.rev !== s.rev))
          throw Error('다른 창에서 수정된 자료가 있습니다. 새로고침 후 다시 시도하세요.')
        setPreview(sources)
      } else {
        const data = await api<{ result: Result }>('run', { ...payload, preview }, c.signal)
        setResult(data.result)
        dirty()
      }
    } catch (e) {
      if (!c.signal.aborted) setError(err(e))
      setPreview(null)
    } finally {
      setBusy(false)
    }
  }
  const current = docs.find((d) => d.id === target)
  return (
    <section className="narrow agent">
      <div className="kicker">
        <Sparkles /> Wiki Skills
      </div>
      <h1>{skill.name}</h1>
      <p className="desc">{skill.description}</p>
      {!docs.length ? (
        <div className="empty">
          <FileText />
          <h3>참고할 문서가 없습니다</h3>
          <button className="primary" onClick={bring}>
            자료 가져오기
          </button>
        </div>
      ) : (
        <>
          {!result && (
            <fieldset disabled={busy}>
              <label className="field">
                {skill.id === 'wiki-query' ? '질문' : '요청 사항'}
                <textarea
                  autoFocus
                  maxLength={4000}
                  placeholder={skill.placeholder}
                  value={question}
                  onChange={(e) => {
                    setQuestion(e.target.value)
                    reset()
                  }}
                />
              </label>
              <details open={draft || ids.length > 0 || undefined}>
                <summary>
                  참고 문서 ·{' '}
                  {ids.length ? ids.length + '개 선택됨' : draft ? '선택 필요' : '자동 검색'}
                </summary>
                <input
                  placeholder="제목으로 찾기"
                  aria-label="참고 문서 필터"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                <div className="choices">
                  {docs
                    .filter(
                      (d) => d.id !== target && d.title.toLowerCase().includes(filter.toLowerCase()),
                    )
                    .map((d) => (
                      <label key={d.id} className="option">
                        <input
                          type="checkbox"
                          disabled={ids.length >= 12 && !ids.includes(d.id)}
                          checked={ids.includes(d.id)}
                          onChange={(e) => {
                            setIds(e.target.checked ? [...ids, d.id] : ids.filter((i) => i !== d.id))
                            reset()
                          }}
                        />
                        <span>{d.title}</span>
                        <small>{d.kind === 'wiki' ? '문서' : '원본'}</small>
                      </label>
                    ))}
                </div>
                <p className="hint">직접 선택은 최대 12개, 합계 60,000자까지 가능합니다.</p>
              </details>
              {draft && (
                <label className="field">
                  저장 방식
                  <select
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value)
                      reset()
                    }}
                  >
                    <option value="">새 문서로 작성</option>
                    {docs
                      .filter((d) => d.kind === 'wiki' && !ids.includes(d.id))
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          기존 문서 보완 · {d.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </fieldset>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {result && (
            <div className="reply">
              <div className="line">
                <h2>{result.title}</h2>
                <span className="tag">Codex</span>
              </div>
              {current && (
                <details>
                  <summary>수정 전 · {current.title}</summary>
                  <Prose body={current.body} />
                </details>
              )}
              <Prose body={result.body} />
            </div>
          )}
          {preview && (
            <section className="review">
              <h3>
                {result ? '참고한 문서' : 'Codex로 보낼 자료'} · {preview.length}개
              </h3>
              {preview.map((s) => (
                <details key={s.id}>
                  <summary>
                    [{s.n}] {s.title}{' '}
                    <small>
                      {s.length.toLocaleString()}자 {s.truncated ? '· 일부 발췌' : ''}
                    </small>
                  </summary>
                  <pre className="raw">{docs.find((d) => d.id === s.id)?.body.slice(0, s.length)}</pre>
                </details>
              ))}
              {!result && (
                <p className="hint">
                  실행하면 위 자료와 요청을 Codex에 전송합니다. 계정 사용량이 적용되며 결과는 저장 전에
                  검토할 수 있습니다.
                </p>
              )}
            </section>
          )}
          {connected === false && !result && (
            <p className="hint">
              Codex 로그인이 필요합니다.{' '}
              <button className="link" onClick={settings}>
                연결 방법 보기
              </button>
            </p>
          )}
          <div className="row end">
            {result ? (
              <>
                <button
                  className="outline"
                  onClick={() => {
                    if (confirm('현재 답변을 닫고 요청을 수정할까요?')) reset()
                  }}
                >
                  요청 수정
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    edit({
                      ...blank(),
                      ...current,
                      ...result,
                      title: current?.title || result.title,
                      tags: [...new Set([...(current?.tags || []), ...result.tags])],
                      refs: [
                        ...new Set([...(current?.refs || []), ...(preview || []).map((s) => s.id)]),
                      ].filter((i) => i !== target),
                    })
                  }
                >
                  <Check /> {current ? '수정안 검토' : '문서로 편집'}
                </button>
              </>
            ) : busy ? (
              <>
                <span className="status">
                  <LoaderCircle className="spin" />
                  {preview ? 'Codex가 작성 중입니다' : '문서를 찾고 있습니다'}
                </span>
                <button className="outline" onClick={() => cancel.current?.abort()}>
                  <X />
                  취소
                </button>
              </>
            ) : (
              <button
                className="primary"
                disabled={!question.trim() || (draft && !ids.length) || (!!preview && !connected)}
                onClick={run}
              >
                {preview ? 'Codex 실행' : '참고 자료 확인'}
                <ArrowRight />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
