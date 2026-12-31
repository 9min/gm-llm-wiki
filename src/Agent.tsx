import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clipboard,
  FilePlus2,
  Files,
  LoaderCircle,
  MessageSquarePlus,
  PanelRightClose,
  Plus,
  Search,
  Sparkles,
  X,
  FileText,
  RotateCcw,
  Link2,
  ArrowUpRight,
} from 'lucide-react'
import { citeMarkdown } from './citations'
import {
  api,
  blank,
  err,
  matches,
  type Draft,
  type Doc,
  type Job,
  type Result,
  type Skill,
  type Source,
  type Wiki,
} from './core'
import { skillMeta } from './catalog'
import { Changes, Prose } from './Editor'

type Review = { reviewId: string; sources: Source[] }
export type RequestState = 'idle' | 'prompt' | 'busy' | 'answer'

type Props = {
  wiki: Wiki
  skills: Skill[]
  job: Job
  connected: boolean | null
  edit: (d: Draft) => void
  open: (d: Doc) => void
  settings: () => void
  bring: () => void
  close: () => void
  pending: (v: RequestState) => void
  currentDoc?: Doc
  notify: (s: string) => void
}

export function Agent({
  wiki,
  skills,
  job,
  connected,
  edit,
  open,
  settings,
  bring,
  close,
  pending,
  currentDoc,
  notify,
}: Props) {
  const [id, setId] = useState(skills.some((s) => s.id === job.skill) ? job.skill : skills[0].id)
  const skill = skills.find((s) => s.id === id) || skills[0],
    draft = skill.mode === 'draft'
  const docs = wiki.docs.filter((d) => !d.trashed)
  const [question, setQuestion] = useState(
    job.question ?? (skill.id === 'wiki-query' ? '' : skill.placeholder),
  )
  const [ids, setIds] = useState(job.ids),
    [target, setTarget] = useState(job.target || '')
  const [filter, setFilter] = useState(''),
    [review, setReview] = useState<Review | null>(null)
  const preview = review?.sources
  const [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false),
    [menu, setMenu] = useState(false),
    [diff, setDiff] = useState(false)
  const [source, setSource] = useState(0)
  const custom = question.trim() && question !== (skill.id === 'wiki-query' ? '' : skill.placeholder)
  const requestState: RequestState = busy
    ? 'busy'
    : result
      ? 'answer'
      : custom || review
        ? 'prompt'
        : 'idle'
  useEffect(() => pending(requestState), [pending, requestState])
  const cancel = useRef<AbortController | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const current = docs.find((d) => d.id === target),
    used = preview?.find((s) => s.n === source),
    cited = docs.find((d) => d.id === used?.id)
  const selected = ids.map((k) => docs.find((d) => d.id === k)).filter((d): d is Doc => !!d)
  const contextDocs =
    preview?.map((s) =>
      docs.find((d) => d.id === s.id && d.rev === s.rev && d.bodyHash === s.bodyHash),
    ) || []
  const stale = preview && contextDocs.some((d) => !d)
  useEffect(() => {
    if (busy || review) return
    if (selected.length !== ids.length || (target && !current)) {
      setIds(selected.map((d) => d.id))
      if (!current) setTarget('')
      setError('휴지통에 있는 문서를 제외했습니다. 참고 자료와 저장 방식을 확인하세요.')
    }
  }, [wiki, busy, review, ids, target])
  const [explicit, setExplicit] = useState(!!job.ids.length || !!job.question)
  const welcome = !explicit && id === 'wiki-query' && !ids.length
  const didStart = useRef(false)
  const returnPoint = useRef<{ top: number; link: number } | null>(null)
  const sourceLinks = '.reply .citation, .sources button'
  function inspectSource(n: number) {
    const panel = scroll.current
    if (panel)
      returnPoint.current = {
        top: panel.scrollTop,
        link: Array.from(panel.querySelectorAll(sourceLinks)).indexOf(document.activeElement!),
      }
    setSource(n)
  }
  useEffect(() => () => cancel.current?.abort(), [])
  useLayoutEffect(() => {
    const panel = scroll.current
    if (!panel) return
    if (source) {
      panel.scrollTo(0, 0)
      panel.querySelector<HTMLButtonElement>('.source-back')?.focus({ preventScroll: true })
    } else if (returnPoint.current && preview) {
      const { top, link } = returnPoint.current
      panel.scrollTo(0, top)
      panel.querySelectorAll<HTMLButtonElement>(sourceLinks)[link]?.focus({ preventScroll: true })
      returnPoint.current = null
    } else {
      returnPoint.current = null
      if (result || picking || preview) panel.scrollTo(0, 0)
    }
  }, [result, picking, preview, source])
  useEffect(() => {
    if (
      !didStart.current &&
      job.ids.length &&
      (id === 'wiki-ingest' || (id === 'wiki-query' && matchMedia('(pointer: fine)').matches))
    )
      input.current?.focus()
    didStart.current = true
  }, [])
  function reset() {
    setReview(null)
    setError('')
    setSource(0)
    setResult(null)
    setDiff(false)
    setMenu(false)
    setPicking(false)
    setFilter('')
  }
  function choose(s: Skill, clean = false) {
    if (busy) return
    if (result && !confirm('저장하지 않은 AI 답변을 지우고 시작할까요?')) return
    if (clean && !result && custom && !confirm('작성한 요청을 지우고 새로 시작할까요?')) return
    reset()
    setExplicit(!clean)
    setId(s.id)
    setQuestion(!clean && custom ? question : s.id === 'wiki-query' ? '' : s.placeholder)
    setTarget('')
    if (clean) setIds([])
    if (!clean && !ids.length && currentDoc && !currentDoc.trashed) setIds([currentDoc.id])
    setTimeout(() => input.current?.focus(), 10)
  }
  function toggle(k: string) {
    setIds(ids.includes(k) ? ids.filter((i) => i !== k) : [...ids, k])
    setError('')
  }
  async function run() {
    if (busy) return
    if (!docs.length) {
      setError('먼저 원본을 추가하거나 문서를 저장하세요.')
      return
    }
    if (draft && !ids.length) {
      setPicking(true)
      setError('정리할 자료를 선택하세요.')
      return
    }
    if (!question.trim()) return
    setError('')
    setBusy(true)
    setMenu(false)
    const c = (cancel.current = new AbortController())
    const payload = { workspace: wiki.id, skill: skill.id, question, ids, target }
    try {
      if (!review) {
        const next = await api<Review>('context', payload, c.signal)
        if (!next.reviewId) throw Error('앱을 다시 실행하고 새로고침하세요.')
        if (
          next.sources.some((s) => {
            const d = docs.find((d) => d.id === s.id)
            const start = s.offset ?? 0
            return (
              !d ||
              d.rev !== s.rev ||
              d.bodyHash !== s.bodyHash ||
              d.body.slice(start, start + s.length) !== s.excerpt
            )
          })
        )
          throw Error('다른 창에서 수정된 자료가 있습니다. 새로고침 후 다시 시도하세요.')
        if (!c.signal.aborted) setReview(next)
      } else {
        const { result } = await api<{ result: Result }>(
          'run',
          { ...payload, reviewId: review.reviewId },
          c.signal,
        )
        if (!c.signal.aborted) {
          setResult(result)
          setSource(0)
        }
      }
    } catch (e) {
      if (!c.signal.aborted) {
        setError(err(e))
        setReview(null)
        setSource(0)
      }
    } finally {
      setBusy(false)
    }
  }
  function apply() {
    if (!result || !preview || stale) return
    const refs = [...new Set([...(current?.refs || []), ...preview.map((s) => s.id)])].filter(
      (i) => i !== target,
    )
    const body = citeMarkdown(result.body, (n) => {
      const ref = preview[n - 1]
      if (!ref) return
      // The pre-edit version is visible during review but is not a linked source after saving.
      if (ref.id === target) return '(수정 전 본문)'
      return '[[' + (refs.indexOf(ref.id) + 1) + ']](#source-' + ref.id + ')'
    })
    edit({
      ...blank(),
      ...current,
      ...result,
      body,
      title: current?.title || result.title,
      evidence: preview
        .filter((s) => s.id !== target)
        .map(({ id, rev, bodyHash }) => ({ id, rev, bodyHash })),
      tags: [...new Set([...(current?.tags || []), ...result.tags])].slice(0, 15),
      refs,
    })
  }
  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.body)
      notify('답변을 복사했습니다.')
    } catch {
      notify('브라우저의 복사 권한을 확인하세요.')
    }
  }
  const Icon = skillMeta(skill.id).icon
  const askButton = draft && !ids.length ? '참고 문서 선택' : '참고 자료 확인'
  const currentAttached =
    currentDoc && !currentDoc.trashed && !ids.includes(currentDoc.id) && currentDoc.id !== target
  const choices = skills.map((s, i) => {
    const { icon: I, tip } = skillMeta(s.id)
    return (
      <button key={s.id} className={'choice c' + (i % 5)} onClick={() => choose(s)}>
        <span className="tint">
          <I />
        </span>
        <span>
          <b>{s.name}</b>
          <small>{tip || s.description}</small>
        </span>
        <ChevronRight />
      </button>
    )
  })
  return (
    <>
      <div className="ai-head line">
        <h2 data-tour="ai">
          <Sparkles />
          AI 도우미
        </h2>
        <div className="row">
          <button
            className="icon"
            aria-label="새 요청"
            title="새 요청"
            disabled={busy}
            onClick={() => choose(skills.find((s) => s.id === 'wiki-query') || skills[0], true)}
          >
            <MessageSquarePlus />
          </button>
          <button className="icon" aria-label="AI 패널 닫기" title="AI 패널 닫기" onClick={close}>
            <PanelRightClose />
          </button>
        </div>
      </div>
      <div className="agent-body" ref={scroll} aria-busy={busy} inert={busy && !preview}>
        {picking ? (
          <section>
            <div className="line">
              <h3>참고 문서 선택</h3>
              <button className="icon" aria-label="선택 완료" onClick={() => setPicking(false)}>
                <Check />
              </button>
            </div>
            <label className="searchbox">
              <Search />
              <input
                autoFocus
                placeholder="자료 검색"
                aria-label="참고 문서 검색"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
            <div className="line">
              <small>{ids.length} / 12개 선택</small>
              <button className="link" onClick={() => setIds([])}>
                선택 해제
              </button>
            </div>
            {!ids.length && !draft && (
              <div className="hint">직접 선택한 자료가 없으면 현재 위키에서 자동 검색합니다.</div>
            )}
            {docs
              .filter((d) => d.id !== target && matches(d, filter))
              .map((d) => (
                <label key={d.id} className="option">
                  <input
                    type="checkbox"
                    checked={ids.includes(d.id)}
                    disabled={ids.length >= 12 && !ids.includes(d.id)}
                    onChange={() => toggle(d.id)}
                  />
                  <span>{d.title}</span>
                  <small>{d.kind === 'wiki' ? '문서' : '원본'}</small>
                </label>
              ))}
            {!docs.length && (
              <button className="outline" onClick={bring}>
                <Plus />
                자료 추가
              </button>
            )}
          </section>
        ) : used ? (
          <section>
            <button className="link source-back" onClick={() => setSource(0)}>
              ← {result ? '답변' : '자료 확인'}으로
            </button>
            <h3 className="source-title">
              [{used.n}] {used.title}
            </h3>
            {cited && cited.rev === used.rev && cited.bodyHash === used.bodyHash ? (
              <>
                <button className="link" onClick={() => open(cited)}>
                  문서 열기 <ArrowUpRight />
                </button>
                {used.truncated && (
                  <p className="hint">
                    발췌 범위 · {((used.offset ?? 0) + 1).toLocaleString()}~
                    {((used.offset ?? 0) + used.length).toLocaleString()}자
                  </p>
                )}
                <pre className="raw">{used.excerpt}</pre>
              </>
            ) : (
              <p>자료가 변경되었습니다. 다시 확인해 주세요.</p>
            )}
          </section>
        ) : preview ? (
          <section>
            <div className="bubble">{question}</div>
            {result ? (
              <div className="reply">
                <h3>{result.title}</h3>
                {current && (
                  <button className="outline" onClick={() => setDiff(!diff)}>
                    {diff ? '본문 보기' : '원문과 변경점 비교'}
                  </button>
                )}
                {current && diff ? (
                  <Changes before={current.body} after={result.body} />
                ) : (
                  <Prose body={result.body} cite={inspectSource} total={preview.length} />
                )}
                <button className="link" onClick={copy}>
                  <Clipboard />
                  복사
                </button>
              </div>
            ) : busy ? (
              <p className="status">
                <LoaderCircle className="spin" /> Codex가 작성 중입니다
              </p>
            ) : (
              <div className="line">
                <h3>보낼 자료를 확인하세요</h3>
                {!stale && (
                  <button
                    className="link"
                    onClick={() => {
                      setIds(preview.filter((s) => s.id !== target).map((s) => s.id))
                      reset()
                      setExplicit(true)
                      setPicking(true)
                    }}
                  >
                    자료 선택 변경
                  </button>
                )}
              </div>
            )}
            <div className="sources">
              <small>
                {result ? '참고 문서' : '전송 범위'} · {preview.length}개
              </small>
              {preview.map((s) => (
                <button key={s.id} onClick={() => inspectSource(s.n)}>
                  <span>{s.n}</span>
                  <b>{s.title}</b>
                  <small>
                    {s.truncated ? '일부 · ' : ''}
                    {s.length.toLocaleString()}자
                  </small>
                  <ChevronRight />
                </button>
              ))}
            </div>
            {stale && <p className="error">참고 자료가 변경되어 다시 확인해야 합니다.</p>}
            {!result && !busy && (
              <p className="hint">
                실행하면 요청과 위 자료가 Codex에 전송되고 계정 사용량이 적용됩니다. 답변은 직접 저장할
                수 있습니다.
              </p>
            )}
          </section>
        ) : (
          <>
            <div className="scopebar">
              <button className="scope" onClick={() => setPicking(true)}>
                <Files />
                <span>
                  {ids.length
                    ? '참고 자료 ' + ids.length + '개'
                    : draft
                      ? '정리할 자료 선택'
                      : '현재 위키에서 자동 검색'}
                </span>
                <ChevronDown />
              </button>
              {selected.map((d) => (
                <div className="chosen" key={d.id}>
                  <FileText />
                  <span>{d.title}</span>
                  <button
                    className="icon"
                    aria-label={d.title + ' 첨부 해제'}
                    onClick={() => toggle(d.id)}
                  >
                    <X />
                  </button>
                </div>
              ))}
              {currentAttached && ids.length < 12 && (
                <button className="link" onClick={() => toggle(currentDoc.id)}>
                  <Plus />
                  열린 문서 첨부
                </button>
              )}
            </div>
            {welcome && !menu ? (
              <>
                <div className="skill-title">위키 스킬</div>
                <div className="skill-menu">{choices}</div>
              </>
            ) : (
              <>
                <div className="skill-title">사용할 스킬</div>
                <button
                  className="scope skill-name"
                  aria-expanded={menu}
                  onClick={() => setMenu(!menu)}
                >
                  <Icon />
                  {skill.name}
                  <ChevronDown />
                </button>
                {menu ? (
                  <div className="skill-menu">{choices}</div>
                ) : (
                  <p className="hint">
                    {id === 'wiki-query' && ids.length
                      ? '선택한 자료 ' + ids.length + '개만 참고합니다.'
                      : skill.description}
                  </p>
                )}
                {draft && (
                  <label className="field">
                    저장 방식
                    <select value={target} onChange={(e) => setTarget(e.target.value)}>
                      <option value="">새 문서로 작성</option>
                      {docs
                        .filter((d) => d.kind === 'wiki' && !ids.includes(d.id))
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            보완 · {d.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {id === 'wiki-query' && ids.length > 0 && !question && !menu && (
                  <div className="ask-examples">
                    <div className="skill-title">질문 예시</div>
                    {[
                      '무엇이 결정됐고 아직 미정인 것은 뭐야?',
                      '남은 작업과 담당자, 기한을 표로 정리해 줘.',
                      '자료 사이에 서로 다른 내용이 있어?',
                    ].map((text) => (
                      <button
                        key={text}
                        onClick={() => {
                          setQuestion(text)
                          setError('')
                          input.current?.focus()
                        }}
                      >
                        {text}
                        <ArrowUpRight />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            {!docs.length && !welcome && (
              <div className="notice">
                위키에 자료를 추가한 뒤 스킬을 실행할 수 있습니다.
                <button className="link" onClick={bring}>
                  <Plus />
                  자료 추가
                </button>
              </div>
            )}
          </>
        )}
      </div>
      <div className="agent-foot">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {connected === false && (
          <button className="link" onClick={settings}>
            Codex 로그인 방법 보기 <ArrowUpRight />
          </button>
        )}
        {picking ? (
          <button
            className="primary full"
            onClick={() => {
              setError('')
              setPicking(false)
              setFilter('')
            }}
          >
            <Check /> 선택 완료
          </button>
        ) : busy ? (
          <button className="outline full" onClick={() => cancel.current?.abort()}>
            <X />
            {preview ? '요청 중단' : '자료 검색 중단'}
          </button>
        ) : preview ? (
          <div className="row">
            <button
              className="outline"
              onClick={() => {
                if (!result || confirm('답변을 닫고 요청을 수정할까요?')) reset()
              }}
            >
              <RotateCcw />
              요청 수정
            </button>
            {result ? (
              <button className="primary" disabled={!!stale} onClick={apply}>
                <FilePlus2 />
                {current ? '수정안 검토' : '문서로 편집'}
              </button>
            ) : (
              <button className="primary" disabled={!connected || !!stale} onClick={run}>
                Codex 실행
                <ArrowRight />
              </button>
            )}
          </div>
        ) : (
          <div className="composer">
            <textarea
              ref={input}
              maxLength={4000}
              aria-label="AI 요청"
              placeholder={skill.placeholder}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value)
                setError('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  run()
                }
              }}
            />
            <div className="line">
              <div className="row">
                <button
                  className="icon"
                  title="참고 문서 선택"
                  aria-label="참고 문서 선택"
                  onClick={() => setPicking(true)}
                >
                  <Link2 />
                </button>
                <button className="link" onClick={settings} title="Codex 연결 상태">
                  <i className={connected ? 'online' : 'offline'} />
                  Codex
                </button>
              </div>
              <button
                className="primary send"
                title={askButton}
                aria-label={askButton}
                onClick={run}
                disabled={!question.trim()}
              >
                {askButton}
                <ArrowRight />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
