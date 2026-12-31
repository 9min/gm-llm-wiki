import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive,
  ArrowDownToLine,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  Compass,
  FileText,
  FolderClosed,
  Home,
  Import,
  Layers3,
  Menu,
  MessageCircleQuestion,
  NotebookPen,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserRound,
  X,
  ScanSearch,
  PenLine,
  Files,
  type LucideIcon,
} from 'lucide-react'
import { Landscape, Papers } from './Art'
import { Agent } from './Agent'
import { Editor, Reader } from './Editor'
import {
  api,
  blank,
  date,
  download,
  err,
  matches,
  readFiles,
  type Draft,
  type Doc,
  type Init,
  type Job,
  type Page,
  type Wiki,
} from './core'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'

const skillIcons: Record<string, LucideIcon> = {
  'wiki-ingest': Layers3,
  'wiki-query': MessageCircleQuestion,
  'wiki-meeting': ClipboardList,
  'wiki-lint': ScanSearch,
  'wiki-onboarding': Compass,
}
const skills = ['wiki-ingest', 'wiki-query', 'wiki-meeting', 'wiki-lint', 'wiki-onboarding']
const title: Record<Page, string> = {
  home: '홈',
  wiki: '모든 문서',
  raw: '원본 보관함',
  stars: '즐겨찾기',
  trash: '휴지통',
  settings: '설정 및 백업',
  read: '문서 읽기',
  edit: '문서 편집',
  skill: '위키 스킬',
  search: '검색',
  import: '자료 가져오기',
}
const nav: [Page, LucideIcon][] = [
  ['home', Home],
  ['wiki', BookOpen],
  ['raw', Archive],
  ['stars', Star],
]
const today = () =>
  new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
const templates = [
  {
    icon: NotebookPen,
    title: '오늘의 기록',
    tags: ['일지'],
    body: '## 오늘 한 일\n\n- \n\n## 새롭게 알게 된 것\n\n- \n\n## 내일 할 일\n\n- [ ] ',
  },
  {
    icon: ClipboardList,
    title: '회의록',
    tags: ['회의'],
    body: '## 참석자와 안건\n\n- \n\n## 결정한 내용과 이유\n\n- \n\n## 후속 업무\n\n- [ ] 담당자 · 기한 · 할 일',
  },
  {
    icon: Compass,
    title: '학습 노트',
    tags: ['공부'],
    body: '## 핵심 개념\n\n\n## 예시\n\n\n## 더 알아볼 질문\n\n- \n\n## 출처\n\n',
  },
]
function App() {
  const [initial, setInitial] = useState<Init>({ workspaces: [], skills: [] })
  const [wiki, setWiki] = useState<Wiki | null>(null),
    [page, setPage] = useState<Page>('home')
  const [job, setJob] = useState<Job>({ skill: 'wiki-query', ids: [] })
  const [docId, setDocId] = useState(''),
    [draft, setDraft] = useState<Draft>(blank())
  const [connected, setConnected] = useState<boolean | null>(null),
    [failure, setFailure] = useState('')
  const [query, setQuery] = useState(''),
    [ask, setAsk] = useState('')
  const [menu, setMenu] = useState(false),
    [drawer, setDrawer] = useState(false),
    [small, setSmall] = useState(false)
  const [modal, setModal] = useState<'create' | 'rename' | null>(null),
    [name, setName] = useState('')
  const [drag, setDrag] = useState(false),
    [paste, setPaste] = useState(''),
    [pTitle, setPTitle] = useState('')
  const [toast, setToast] = useState(''),
    [stamp, setStamp] = useState(0)
  const [backup, setBackup] = useState('current')
  const dirty = useRef(false),
    last = useRef<Page>('home'),
    file = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null)
  const toastTimer = useRef<number>(0),
    lock = useRef(false),
    switcher = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  function notify(s: string) {
    setToast(s)
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 4300)
  }
  async function action(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setSaving(true)
    try {
      await fn()
    } catch (e) {
      notify(err(e))
    } finally {
      lock.current = false
      setSaving(false)
    }
  }
  function allowed() {
    return (
      !lock.current && (!dirty.current || confirm('저장하지 않은 내용이 있습니다. 이 화면을 나갈까요?'))
    )
  }
  function show(p: Page) {
    dirty.current = false
    setStamp((s) => s + 1)
    setPage(p)
    setDrawer(false)
    setMenu(false)
    if (p !== 'search' || page !== 'read') setQuery('')
    if (p !== 'import') {
      setPaste('')
      setPTitle('')
    }
    window.scrollTo(0, 0)
  }
  function go(p: Page) {
    if (allowed()) show(p)
  }
  async function load(chosen?: string) {
    const data = await api<Init>('init')
    const activeId =
      chosen || localStorage.getItem('gm-llm-wiki.active') || localStorage.getItem('folio.active')
    const selected = data.workspaces.find((w) => w.id === activeId) || data.workspaces[0]
    const next = await api<Wiki>('read', { workspace: selected.id })
    localStorage.setItem('gm-llm-wiki.active', next.id)
    setInitial(data)
    setWiki(next)
    setFailure('')
    setAsk('')
    setJob({ skill: 'wiki-query', ids: [] })
    setDraft(blank())
    setDocId('')
    setBackup('current')
    last.current = 'home'
    show('home')
  }
  function checkLogin() {
    setConnected(null)
    api<{ connected: boolean }>('status')
      .then((d) => setConnected(d.connected))
      .catch(() => setConnected(false))
  }
  useEffect(() => {
    load().catch((e) => setFailure(err(e)))
    checkLogin()
    const close = (e: PointerEvent) => {
      if (!switcher.current?.contains(e.target as Node)) setMenu(false)
    }
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('beforeunload', leave)
    }
  }, [])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenu(false)
        setDrawer(false)
        setModal(null)
        setToast('')
        setDrag(false)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !modal) {
        e.preventDefault()
        go('search')
      }
    }
    const over = (e: DragEvent) => {
      e.preventDefault()
      if (!modal && e.dataTransfer?.types.includes('Files')) setDrag(true)
    }
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDrag(false)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      setDrag(false)
      if (!modal && e.dataTransfer?.files.length) takeFiles([...e.dataTransfer.files])
    }
    window.addEventListener('keydown', key)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  })
  if (!wiki)
    return (
      <div className="loading">
        <img src="/gm-llm-wiki.svg" alt="" />
        {failure || '위키를 열고 있습니다…'}
        {failure && (
          <button className="outline" onClick={() => location.reload()}>
            다시 시도
          </button>
        )}
      </div>
    )
  const w = wiki,
    active = w.docs.filter((d) => !d.trashed),
    pages = active.filter((d) => d.kind === 'wiki'),
    raw = active.filter((d) => d.kind === 'raw')
  const doc = w.docs.find((d) => d.id === docId)
  const skill = initial.skills.find((s) => s.id === job.skill)!
  const sorted = [...initial.skills].sort((a, b) => skills.indexOf(a.id) - skills.indexOf(b.id))
  const visible =
    page === 'trash'
      ? w.docs.filter((d) => d.trashed)
      : page === 'stars'
        ? active.filter((d) => d.starred)
        : page === 'raw'
          ? raw
          : page === 'search'
            ? active
            : pages
  const filtered = visible.filter((d) => matches(d, query))
  const sid = w.id
  const workspace = { workspace: sid }
  async function save(items: Draft[]) {
    const changed = await api<Doc[]>('change', { ...workspace, docs: items })
    setWiki({ ...w, docs: [...changed, ...w.docs.filter((d) => !changed.some((i) => i.id === d.id))] })
    return changed
  }
  function toggle(d: Doc) {
    action(async () => {
      await save([{ ...d, starred: !d.starred }])
    })
  }
  function open(d: Doc) {
    if (!allowed()) return
    if (page !== 'read' && page !== 'edit') last.current = page === 'search' ? 'search' : page
    setDocId(d.id)
    setPage('read')
    setDrawer(false)
    setMenu(false)
    dirty.current = false
    window.scrollTo(0, 0)
  }
  function editor(next: Draft = blank(), fromAgent = false) {
    if (!fromAgent && !allowed()) return
    setDraft(next)
    if (page !== 'read') last.current = ['skill', 'edit', 'import'].includes(page) ? 'wiki' : page
    show('edit')
    dirty.current = fromAgent
  }
  function run(id: string, ids: string[] = [], question?: string) {
    if (!allowed()) return
    setJob({ skill: id, ids, question })
    setAsk('')
    show('skill')
  }
  function ingest(docs: Draft[] | Promise<Draft[]>) {
    action(async () => {
      const originals = await save(await docs)
      dirty.current = false
      if (originals.length <= 12) {
        setJob({ skill: 'wiki-ingest', ids: originals.map((d) => d.id) })
        show('skill')
      } else show('raw')
      notify('원본 ' + originals.length + '개를 보관했습니다.')
    })
  }
  function takeFiles(files: File[]) {
    if (!allowed()) return
    ingest(readFiles(files))
  }
  function nameSpace(kind: 'create' | 'rename') {
    if (lock.current) return
    setMenu(false)
    setDrawer(false)
    setName(kind === 'rename' ? w.name : '')
    setModal(kind)
  }
  function submitSpace() {
    if (!allowed()) return
    action(async () => {
      const space = await api<Wiki>(modal!, { name, ...workspace })
      setModal(null)
      await load(space.id)
      notify(modal === 'rename' ? '이름을 변경했습니다.' : '새 워크스페이스를 만들었습니다.')
    })
  }
  function restoreFile(f: File) {
    action(async () => {
      if (f.size > 64 * 1024 * 1024) throw Error('64 MB를 넘는 백업은 npm run restore로 복원하세요.')
      let data
      try {
        data = JSON.parse(await f.text())
      } catch {
        throw Error('gm-llm-wiki 백업 파일을 선택하세요.')
      }
      if (!Array.isArray(data?.workspaces) || !['gm-llm-wiki', 'folio-wiki'].includes(data.format))
        throw Error('gm-llm-wiki 백업 파일을 선택하세요.')
      if (
        !confirm(
          '워크스페이스 ' +
            data.workspaces.length +
            '개를 새로 복원할까요? 기존 문서는 그대로 유지됩니다.',
        )
      )
        return
      const added = await api<{ id: string }[]>('restore', { data })
      await load(added[0].id)
      notify(added.length + '개 위키를 복원했습니다.')
    })
  }
  function exportFile() {
    action(async () => {
      const content = await api('backup', backup === 'current' ? workspace : {})
      download(
        'gm-llm-wiki-' + (backup === 'current' ? w.name : '전체') + '-' + Date.now() + '.json',
        JSON.stringify(content),
      )
      notify('백업을 다운로드했습니다. 파일을 안전하게 보관하세요.')
    })
  }
  function navButton(p: Page, I: LucideIcon, count?: number) {
    return (
      <button key={p} className={'navitem ' + (page === p ? 'selected' : '')} onClick={() => go(p)}>
        <I />
        {title[p]}
        {count !== undefined && <small>{count}</small>}
      </button>
    )
  }
  function docsList(ds: Doc[]) {
    return (
      <div className="doclist">
        {ds.map((d) => (
          <div className="docrow" key={d.id}>
            <button className="doclink" onClick={() => open(d)}>
              {d.kind === 'raw' ? <Archive /> : <FileText />}
              <div>
                <strong>{d.title}</strong>
                <span className="snippet">
                  {d.body.replace(/[#*_>`\n-]/g, ' ').slice(0, 120) || '빈 문서'}
                </span>
              </div>
              {d.tags[0] && <span className="tag">{d.tags[0]}</span>}
              <small>{date(d.updated)}</small>
            </button>
            {!d.trashed && (
              <button
                aria-label={d.starred ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                className={'icon ' + (d.starred ? 'gold' : '')}
                onClick={() => toggle(d)}
              >
                <Star fill={d.starred ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        ))}
      </div>
    )
  }
  const inputFiles = (
    <input
      hidden
      multiple
      ref={file}
      type="file"
      accept=".txt,.md,.markdown,.csv,.json,.log"
      onChange={(e) => {
        if (e.target.files?.length) takeFiles([...e.target.files])
        e.target.value = ''
      }}
    />
  )
  const drop = (
    <div className="drop">
      <button className="dropaction" onClick={() => file.current?.click()}>
        <Papers />
        <span>
          <strong>파일을 끌어 놓거나 선택하세요</strong>
          <small>MD, TXT, CSV, JSON, LOG · 파일당 최대 1 MB</small>
        </span>
      </button>
      <div className="row">
        <button className="outline" onClick={() => file.current?.click()}>
          <Upload />
          파일 선택
        </button>
        {page !== 'import' && (
          <button className="outline" onClick={() => go('import')}>
            <PenLine />
            텍스트 입력
          </button>
        )}
      </div>
    </div>
  )
  let content: ReactNode = null
  if (page === 'home')
    content = (
      <>
        <section className="panorama">
          <Landscape />
          <div className="hero">
            <div className="when">{today()}</div>
            <h1>{w.name}</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                run('wiki-query', [], ask.trim())
              }}
              className="ask"
            >
              <Sparkles />
              <input
                aria-label="위키에 질문"
                maxLength={4000}
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
                placeholder="내 위키에 질문해 보세요"
              />
              <button aria-label="질문하기">
                <ArrowUp />
              </button>
            </form>
          </div>
        </section>
        <section className="block">
          <div className="line">
            <h2>자료 가져오기</h2>
          </div>
          {drop}
        </section>
        <section className="block">
          <div className="line">
            <h2>최근 문서</h2>
            <button className="more" onClick={() => go('wiki')}>
              모두 보기 <ChevronRight />
            </button>
          </div>
          {pages.length ? (
            docsList(pages.slice(0, 6))
          ) : (
            <div className="templates">
              <p>첫 문서를 작성하거나 아래 템플릿으로 시작하세요.</p>
              <div className="templatebar">
                {templates.map(({ icon: I, title: t, body, tags }) => (
                  <button
                    key={t}
                    className="template"
                    onClick={() =>
                      editor({
                        ...blank(),
                        title: t === '오늘의 기록' ? today() + ' 기록' : t,
                        body,
                        tags,
                      })
                    }
                  >
                    <I />
                    {t}
                    <ArrowRight />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </>
    )
  else if (page === 'import')
    content = (
      <div className="narrow">
        <h1>자료 가져오기</h1>
        <p className="desc">원본은 보관함에 저장됩니다. 정리할 내용은 저장 후 선택할 수 있습니다.</p>
        {drop}
        <form
          className="paste"
          onSubmit={(e) => {
            e.preventDefault()
            ingest([
              {
                ...blank(),
                kind: 'raw',
                body: paste,
                title: pTitle.trim() || paste.trim().split('\n')[0].slice(0, 80),
              },
            ])
          }}
        >
          <label className="field">
            자료 제목
            <input
              value={pTitle}
              maxLength={200}
              placeholder="비워 두면 첫 줄이 제목이 됩니다"
              onChange={(e) => {
                setPTitle(e.target.value)
                dirty.current = true
              }}
            />
          </label>
          <label className="field">
            텍스트
            <textarea
              autoFocus
              value={paste}
              placeholder="메모, 회의록, 읽은 글 등을 여기에 붙여 넣으세요."
              onChange={(e) => {
                setPaste(e.target.value)
                dirty.current = true
              }}
            />
          </label>
          <div className="row end">
            <button className="primary" disabled={!paste.trim() || saving}>
              원본 저장 후 정리 <ArrowRight />
            </button>
          </div>
        </form>
      </div>
    )
  else if (page === 'settings')
    content = (
      <div className="narrow settings">
        <h1>설정 및 백업</h1>
        <section>
          <h2>워크스페이스</h2>
          <p>
            {w.name} · 문서 {pages.length}개 · 원본 {raw.length}개
          </p>
          <div className="row">
            <button className="outline" onClick={() => nameSpace('rename')}>
              이름 변경
            </button>
            <button className="outline" onClick={() => nameSpace('create')}>
              <Plus />새 워크스페이스
            </button>
          </div>
        </section>
        <section>
          <h2>Codex 연결</h2>
          <p>
            {connected === null
              ? '확인 중…'
              : connected
                ? '로그인되어 있습니다.'
                : '터미널에서 프로젝트 폴더를 열고 npm run login 을 실행하세요.'}{' '}
            자료를 확인하고 실행할 때만 요청과 참고 문서가 Codex로 전송됩니다.
          </p>
          <button className="outline" onClick={checkLogin}>
            로그인 다시 확인
          </button>
        </section>
        <section>
          <h2>백업 내보내기</h2>
          <p>
            화면에 보이지 않는 휴지통, 원본, 문서 연결까지 포함합니다. 백업은 암호화되지 않으니 개인
            저장 공간에 보관하세요.
          </p>
          <div className="row">
            <select aria-label="백업 범위" value={backup} onChange={(e) => setBackup(e.target.value)}>
              <option value="current">현재 워크스페이스</option>
              <option value="all">모든 워크스페이스</option>
            </select>
            <button className="primary" disabled={saving} onClick={exportFile}>
              <ArrowDownToLine />
              백업 다운로드
            </button>
          </div>
        </section>
        <section>
          <h2>다른 PC에서 복원</h2>
          <p>
            새 PC에서 앱을 설치한 후 이곳에서 백업 JSON 파일을 선택하세요. 기존 위키를 유지하고 새
            워크스페이스로 복원합니다.
          </p>
          <button className="outline" onClick={() => restore.current?.click()}>
            <Import />
            백업 파일 선택
          </button>
          <input
            type="file"
            ref={restore}
            hidden
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) restoreFile(f)
              e.target.value = ''
            }}
          />
        </section>
      </div>
    )
  else if (page === 'edit')
    content = (
      <Editor
        key={stamp}
        draft={draft}
        docs={w.docs}
        dirty={() => {
          dirty.current = true
        }}
        back={() => go(draft.id && docId === draft.id ? 'read' : last.current)}
        onSave={(d) =>
          action(async () => {
            const [saved] = await save([d])
            setDocId(saved.id)
            show('read')
            notify('문서를 저장했습니다.')
          })
        }
      />
    )
  else if (page === 'read' && doc)
    content = (
      <Reader
        doc={doc}
        docs={w.docs}
        back={() => go(last.current)}
        open={open}
        edit={() => editor(doc)}
        run={() => run(doc.kind === 'raw' ? 'wiki-ingest' : 'wiki-query', [doc.id])}
        save={(d) =>
          action(async () => {
            await save([d])
            if (d.trashed !== doc.trashed) {
              show(d.trashed ? 'trash' : d.kind)
              notify(d.trashed ? '휴지통으로 옮겼습니다.' : '복원했습니다.')
            }
          })
        }
      />
    )
  else if (page === 'skill')
    content = (
      <Agent
        key={stamp}
        wiki={w}
        job={job}
        connected={connected}
        skill={skill}
        edit={(d) => editor(d, true)}
        dirty={() => {
          dirty.current = true
        }}
        settings={() => go('settings')}
        bring={() => go('import')}
      />
    )
  else
    content = (
      <section className="listing">
        <div className="line">
          <h1>
            {title[page]} <small>{filtered.length}</small>
          </h1>
          {page === 'raw' && (
            <button className="outline" onClick={() => go('import')}>
              <Plus />
              자료 추가
            </button>
          )}
        </div>
        <div className="lookup">
          <Search />
          <input
            autoFocus={page === 'search'}
            aria-label="문서 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={page === 'search' ? '이 위키에서 제목, 태그, 본문 검색' : '목록에서 검색'}
          />
        </div>
        {filtered.length ? (
          docsList(filtered)
        ) : (
          <div className="empty">
            <Files />
            <h3>
              {query
                ? '일치하는 문서가 없습니다'
                : page === 'trash'
                  ? '휴지통이 비어 있습니다'
                  : page === 'stars'
                    ? '별표를 누른 문서가 여기에 표시됩니다'
                    : '아직 문서가 없습니다'}
            </h3>
            {!query && page !== 'trash' && page !== 'stars' && (
              <button className="outline" onClick={() => (page === 'raw' ? go('import') : editor())}>
                {page === 'raw' ? '자료 가져오기' : '첫 문서 작성'}
              </button>
            )}
          </div>
        )}
      </section>
    )
  return (
    <div className={'app' + (drawer ? ' drawer' : '') + (small ? ' compact' : '')}>
      {inputFiles}
      {drawer && <button aria-label="메뉴 닫기" className="scrim" onClick={() => setDrawer(false)} />}
      <aside className="side">
        <div className="brandbar">
          <button className="brand" onClick={() => go('home')}>
            <img src="/gm-llm-wiki.svg" alt="" />
            gm-llm-wiki
          </button>
          <button
            className="icon"
            aria-label="사이드바 닫기"
            onClick={() => {
              setDrawer(false)
              setSmall(true)
            }}
          >
            <PanelLeft />
          </button>
        </div>
        <div className="switcher" ref={switcher}>
          <button
            className="space"
            aria-expanded={menu}
            aria-label="워크스페이스 선택"
            onClick={() => setMenu(!menu)}
          >
            <span className="avatar">
              <UserRound />
            </span>
            <span>{w.name}</span>
            <ChevronsUpDown />
          </button>
          {menu && (
            <div className="spaces">
              <small>워크스페이스</small>
              {initial.workspaces.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    if (s.id === sid) {
                      setMenu(false)
                      setDrawer(false)
                    } else if (allowed()) action(() => load(s.id))
                  }}
                >
                  <FolderClosed />
                  {s.name}
                  {s.id === sid && <Check />}
                </button>
              ))}
              <button onClick={() => nameSpace('create')}>
                <Plus />새 워크스페이스
              </button>
            </div>
          )}
        </div>
        <nav>
          {nav.map(([p, I]) =>
            navButton(p, I, p === 'wiki' ? pages.length : p === 'raw' ? raw.length : undefined),
          )}
        </nav>
        <nav className="skills">
          <div className="slabel">위키 스킬</div>
          {sorted.map((s) => {
            const I = skillIcons[s.id] || Sparkles
            return (
              <button
                className={'navitem ' + (page === 'skill' && skill.id === s.id ? 'selected' : '')}
                key={s.id}
                onClick={() => run(s.id)}
              >
                <I />
                {s.name}
              </button>
            )
          })}
        </nav>
        <nav className="bottom">
          {navButton('trash', Trash2)}
          {navButton('settings', Settings2)}
        </nav>
      </aside>
      <div className="main">
        <header>
          <button
            className="icon menubutton"
            aria-label="메뉴 열기"
            onClick={() => {
              setSmall(false)
              setDrawer(true)
            }}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>{w.name}</span>
            <ChevronRight />
            {page === 'skill' ? skill.name : title[page]}
          </div>
          <div className="row">
            <button className="find" onClick={() => go('search')} aria-label="검색">
              <Search />
              <span>검색</span>
              <kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
            </button>
            <button className="primary" onClick={() => editor()}>
              <Plus />새 문서
            </button>
          </div>
        </header>
        <main>{content}</main>
      </div>
      {drag && (
        <div className="drag">
          <Upload /> {w.name}에 파일 놓기
        </div>
      )}
      {modal && (
        <div className="overlay">
          <form
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="워크스페이스 설정"
            onSubmit={(e) => {
              e.preventDefault()
              submitSpace()
            }}
          >
            <h2>{modal === 'create' ? '새 워크스페이스' : '이름 변경'}</h2>
            <p className="hint">각 위키의 문서, 검색, AI 참고 범위가 분리됩니다.</p>
            <input
              autoFocus
              value={name}
              maxLength={48}
              placeholder="워크스페이스 이름"
              aria-label="워크스페이스 이름"
              onChange={(e) => setName(e.target.value)}
            />
            <div className="row end">
              <button type="button" className="quiet" onClick={() => setModal(null)}>
                취소
              </button>
              <button className="primary" disabled={saving || !name.trim()}>
                {modal === 'create' ? '만들기' : '변경'}
              </button>
            </div>
          </form>
        </div>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
          <button aria-label="알림 닫기" onClick={() => setToast('')}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
