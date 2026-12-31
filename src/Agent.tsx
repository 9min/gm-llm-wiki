import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUp,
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
import { diffLines } from 'diff'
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
import { Prose } from './Editor'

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
  pending: (v: boolean) => void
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
  const [id, setId] = useState(job.skill)
  const skill = skills.find((s) => s.id === id) || skills[0],
    draft = skill.mode === 'draft'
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
  const [picking, setPicking] = useState(false),
    [menu, setMenu] = useState(false),
    [diff, setDiff] = useState(false)
  const [source, setSource] = useState(0)
  const cancel = useRef<AbortController | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const current = docs.find((d) => d.id === target),
    used = preview?.find((s) => s.n === source),
    cited = docs.find((d) => d.id === used?.id)
  const selected = ids.map((k) => docs.find((d) => d.id === k)).filter((d): d is Doc => !!d)
  const contextDocs = preview?.map((s) => docs.find((d) => d.id === s.id && d.rev === s.rev)) || []
  const stale = preview && contextDocs.some((d) => !d)
  const [explicit, setExplicit] = useState(!!job.ids.length || !!job.question)
  const welcome = !explicit && id === 'wiki-query' && !ids.length
  const didStart = useRef(false)
  useEffect(() => () => cancel.current?.abort(), [])
  useEffect(() => {
    if (result || picking || preview || source) scroll.current?.scrollTo(0, 0)
  }, [result, picking, preview, source])
  useEffect(() => {
    if (!didStart.current && job.ids.length && id === 'wiki-ingest') input.current?.focus()
    didStart.current = true
  }, [])
  function reset() {
    setPreview(null)
    setError('')
    setSource(0)
    setResult(null)
    setDiff(false)
    setMenu(false)
    setPicking(false)
    setFilter('')
    pending(false)
  }
  function choose(s: Skill, clean = false) {
    if (result && !confirm('저장하지 않은 AI 답변을 지우고 시작할까요?')) return
    reset()
    setExplicit(!clean)
    setId(s.id)
    setQuestion(s.id === 'wiki-query' ? (clean || id !== 'wiki-query' ? '' : question) : s.placeholder)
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
      if (!preview) {
        const { sources } = await api<{ sources: Source[] }>('context', payload, c.signal)
        if (sources.some((s) => docs.find((d) => d.id === s.id)?.rev !== s.rev))
          throw Error('다른 창에서 수정된 자료가 있습니다. 새로고침 후 다시 시도하세요.')
        if (!c.signal.aborted) setPreview(sources)
      } else {
        const { result } = await api<{ result: Result }>('run', { ...payload, preview }, c.signal)
        if (!c.signal.aborted) {
          setResult(result)
          pending(true)
        }
      }
    } catch (e) {
      if (!c.signal.aborted) {
        setError(err(e))
        setPreview(null)
      }
    } finally {
      setBusy(false)
    }
  }
  function apply() {
    if (!result || !preview || stale) return
    const body = result.body.replace(/\[(\d+)\](?!\()/g, (full, n) => {
      const ref = preview[Number(n) - 1]
      return ref && ref.id !== target
        ? full.replace('[', '[[').replace(']', ']](#source-' + ref.id + ')')
        : full
    })
    edit({
      ...blank(),
      ...current,
      ...result,
      body,
      title: current?.title || result.title,
      tags: [...new Set([...(current?.tags || []), ...result.tags])].slice(0, 15),
      refs: [...new Set([...(current?.refs || []), ...preview.map((s) => s.id)])].filter(
        (i) => i !== target,
      ),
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
        <h2>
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
      <div className="agent-body" ref={scroll}>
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
            <button className="link" onClick={() => setSource(0)}>
              ← {result ? '답변' : '자료 확인'}으로
            </button>
            <h3 className="source-title">
              [{used.n}] {used.title}
            </h3>
            {cited && cited.rev === used.rev ? (
              <>
                <button className="link" onClick={() => open(cited)}>
                  문서 열기 <ArrowUpRight />
                </button>
                <pre className="raw">{cited.body.slice(0, used.length)}</pre>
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
                  <div className="diff">
                    {diffLines(current.body, result.body).map((part, i) => (
                      <div key={i} className={part.added ? 'add' : part.removed ? 'del' : ''}>
                        {part.added ? '+ ' : part.removed ? '− ' : ''}
                        {part.value}
                      </div>
                    ))}
                  </div>
                ) : (
                  <Prose body={result.body} cite={setSource} total={preview.length} />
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
              <h3>보낼 자료를 확인하세요</h3>
            )}
            <div className="sources">
              <small>
                {result ? '참고 문서' : '전송 범위'} · {preview.length}개
              </small>
              {preview.map((s) => (
                <button key={s.id} onClick={() => setSource(s.n)}>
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
                  <p className="hint">{skill.description}</p>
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
            요청 중단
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
                <ArrowUp />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
