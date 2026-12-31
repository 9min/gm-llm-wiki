import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  ChevronsUpDown,
  FolderClosed,
  FolderOpen,
  Home,
  Import,
  Moon,
  Network,
  PanelLeft,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import { PanelHandle } from './PanelHandle'
import { Agent } from './Agent'
import { Editor, Reader } from './Editor'
import { Graph } from './Graph'
import { Palette } from './Palette'
import { Library } from './Library'
import { actions, example, sampleName } from './catalog'
import {
  api,
  blank,
  download,
  err,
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

const title: Record<Page, string> = {
  home: '홈',
  wiki: '위키 문서',
  raw: '원본 자료',
  stars: '즐겨찾기',
  graph: '지식 그래프',
  trash: '휴지통',
  settings: '설정 및 백업',
  read: '문서 읽기',
  edit: '문서 편집',
}
const nav: [Page, LucideIcon][] = [
  ['home', Home],
  ['wiki', BookOpen],
  ['raw', Archive],
  ['graph', Network],
  ['stars', Star],
]
const prefix = 'gm-llm-wiki.'
const narrow = () => matchMedia('(max-width: 1050px)').matches
type Modal = 'create' | 'rename' | 'search' | 'import' | 'example' | null
function App() {
  const [initial, setInitial] = useState<Init>({ workspaces: [], skills: [] })
  const [wiki, setWiki] = useState<Wiki | null>(null),
    [page, setPage] = useState<Page>('home')
  const [job, setJob] = useState<Job>({ skill: 'wiki-query', ids: [] }),
    [agentKey, setAgentKey] = useState(0)
  const [ai, setAi] = useState(!narrow() && localStorage.getItem(prefix + 'ai') !== 'hide')
  const [dark, setDark] = useState(localStorage.getItem(prefix + 'theme') === 'dark')
  const [docId, setDocId] = useState(''),
    [draft, setDraft] = useState<Draft>(blank())
  const [connected, setConnected] = useState<boolean | null>(null),
    [failure, setFailure] = useState('')
  const [tag, setTag] = useState(''),
    [menu, setMenu] = useState(false),
    [drawer, setDrawer] = useState(false),
    [small, setSmall] = useState(localStorage.getItem(prefix + 'nav') === 'mini')
  const [modal, setModal] = useState<Modal>(null),
    [name, setName] = useState('')
  const [drag, setDrag] = useState(false),
    [paste, setPaste] = useState(''),
    [pTitle, setPTitle] = useState('')
  const [toast, setToast] = useState(''),
    [stamp, setStamp] = useState(0),
    [backup, setBackup] = useState('current')
  const reviewing = useRef(-1),
    dirty = useRef(false),
    answer = useRef(false),
    last = useRef<Page>('home'),
    file = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null)
  const toastTimer = useRef<number>(0),
    lock = useRef(false),
    switcher = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLElement>(null),
    dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  function notify(s: string) {
    setToast(s)
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3800)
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
  function allowed(switchSpace = false) {
    return (
      !lock.current &&
      (!(dirty.current || (switchSpace && answer.current)) ||
        confirm('저장하지 않은 내용이 있습니다. 이 화면을 나갈까요?'))
    )
  }
  function allowPrompt() {
    return !answer.current || confirm('저장하지 않은 답변을 닫고 새 요청을 시작할까요?')
  }
  function show(p: Page) {
    dirty.current = false
    setStamp((v) => v + 1)
    setPage(p)
    setDrawer(false)
    setMenu(false)
    setModal(null)
    if (narrow()) setAi(false)
    main.current?.scrollTo(0, 0)
  }
  function go(p: Page) {
    if (allowed()) {
      setTag('')
      show(p)
    }
  }
  function setPanel(v: boolean) {
    setAi(v)
    setDrawer(false)
    if (!narrow()) localStorage.setItem(prefix + 'ai', v ? 'show' : 'hide')
  }
  function openModal(m: Modal) {
    setMenu(false)
    setDrawer(false)
    setModal(m)
  }
  function closeModal() {
    if (modal === 'import' && (paste || pTitle) && !confirm('작성 중인 자료를 지울까요?')) return
    setModal(null)
    setPaste('')
    setPTitle('')
  }
  async function load(chosen?: string, landing: Page = 'home') {
    const data = await api<Init>('init')
    const activeId =
      chosen || localStorage.getItem(prefix + 'active') || localStorage.getItem('folio.active')
    const selected = data.workspaces.find((x) => x.id === activeId) || data.workspaces[0]
    const next = await api<Wiki>('read', { workspace: selected.id })
    localStorage.setItem(prefix + 'active', next.id)
    setInitial(data)
    setWiki(next)
    setFailure('')
    setTag('')
    setDraft(blank())
    setDocId('')
    setBackup('current')
    setJob({ skill: 'wiki-query', ids: [] })
    setAgentKey((k) => k + 1)
    answer.current = false
    last.current = 'home'
    show(landing)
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
    const mq = matchMedia('(max-width: 1050px)')
    const resize = () => {
      setAi(!mq.matches && localStorage.getItem(prefix + 'ai') !== 'hide')
      setDrawer(false)
    }
    window.addEventListener('pointerdown', close)
    mq.addEventListener('change', resize)
    return () => {
      window.removeEventListener('pointerdown', close)
      mq.removeEventListener('change', resize)
    }
  }, [])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !modal) {
        setMenu(false)
        setDrawer(false)
        if (narrow()) setAi(false)
        setToast('')
        setDrag(false)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !modal) {
        e.preventDefault()
        openModal('search')
      }
    }
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty.current || answer.current || paste || pTitle) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        if (!modal || modal === 'import') setDrag(true)
      }
    }
    const exit = (e: DragEvent) => {
      if (!e.relatedTarget) setDrag(false)
    }
    const drop = (e: DragEvent) => {
      e.preventDefault()
      setDrag(false)
      if ((!modal || modal === 'import') && e.dataTransfer?.files.length)
        takeFiles([...e.dataTransfer.files])
    }
    window.addEventListener('keydown', key)
    window.addEventListener('beforeunload', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', exit)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', exit)
      window.removeEventListener('drop', drop)
    }
  })
  const active = useMemo(() => wiki?.docs.filter((d) => !d.trashed) || [], [wiki])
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
    pages = active.filter((d) => d.kind === 'wiki'),
    raw = active.filter((d) => d.kind === 'raw')
  const doc = w.docs.find((d) => d.id === docId),
    fav = active.filter((d) => d.starred)
  const sid = w.id,
    workspace = { workspace: sid }
  const skills = [...initial.skills].sort(
    (a, b) => actions.findIndex((s) => s.id === a.id) - actions.findIndex((s) => s.id === b.id),
  )
  const sample = initial.workspaces.find((s) => s.name === sampleName)
  const exampleLabel = sample ? '예제 위키 열기' : '예제 위키 만들기'
  function tryExample() {
    if (sample) {
      if (allowed(true)) action(() => load(sample.id, 'graph'))
    } else openModal('example')
  }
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
    if (page !== 'read' && page !== 'edit') last.current = page
    setDocId(d.id)
    show('read')
  }
  function editor(next: Draft = blank(), fromAgent = false) {
    if (!allowed()) return
    setDraft(next)
    if (page !== 'read') last.current = page === 'edit' ? 'wiki' : page
    show('edit')
    dirty.current = fromAgent
    reviewing.current = fromAgent ? agentKey : -1
  }
  function run(skill: string, ids: string[] = [], question?: string) {
    if (!allowPrompt()) return
    answer.current = false
    setJob({ skill, ids, question })
    setAgentKey((v) => v + 1)
    setPanel(true)
  }
  function ingest(docs: Draft[] | Promise<Draft[]>) {
    action(async () => {
      const originals = await save(await docs)
      setPaste('')
      setPTitle('')
      setModal(null)
      setDrawer(false)
      if (page !== 'edit') {
        setDocId(originals[0].id)
        last.current = 'raw'
        show(originals.length === 1 ? 'read' : 'raw')
      }
      if (originals.length <= 12 && !answer.current)
        run(
          'wiki-ingest',
          originals.map((d) => d.id),
        )
      notify('원본 ' + originals.length + '개를 보관했습니다.')
    })
  }
  function takeFiles(files: File[]) {
    if (lock.current || !wiki) return
    if ((paste || pTitle) && !confirm('작성하던 텍스트를 닫고 선택한 파일을 가져올까요?')) return
    ingest(readFiles(files))
  }
  function nameSpace(kind: 'create' | 'rename') {
    if (lock.current) return
    setName(kind === 'rename' ? w.name : '')
    openModal(kind)
  }
  function submitSpace() {
    if (!allowed(true)) return
    action(async () => {
      const space = await api<Wiki>(modal!, { name, ...workspace })
      await load(space.id)
      notify(modal === 'rename' ? '이름을 변경했습니다.' : '새 워크스페이스를 만들었습니다.')
    })
  }
  function restoreFile(f: File) {
    if (!allowed(true)) return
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
  const choose = () => file.current?.click(),
    bring = () => openModal('import')
  const listTags = [...new Set(pages.flatMap((d) => d.tags))]
  const setTheme = () => {
    localStorage.setItem(prefix + 'theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }
  const toastView = toast && (
    <div role="status" className="toast">
      {toast}
      <button aria-label="알림 닫기" onClick={() => setToast('')}>
        <X />
      </button>
    </div>
  )
  let content: ReactNode
  if (page === 'graph')
    content = <Graph docs={active} open={open} example={tryExample} label={exampleLabel} />
  else if (page === 'settings')
    content = (
      <div className="pad settings">
        <h1>설정 및 백업</h1>
        <section>
          <h2>화면 설정</h2>
          <p>이 브라우저에서 사용할 화면 테마를 선택하세요.</p>
          <button className="outline" onClick={setTheme}>
            {dark ? <Sun /> : <Moon />}
            {dark ? '라이트 모드' : '다크 모드'}
          </button>
        </section>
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
            if (reviewing.current === agentKey) {
              answer.current = false
              setJob({ skill: 'wiki-query', ids: [] })
              setAgentKey((v) => v + 1)
            }
            notify('문서를 저장했습니다.')
          })
        }
      />
    )
  else if (page === 'read' && doc)
    content = (
      <Reader
        key={doc.id}
        doc={doc}
        docs={w.docs}
        back={() => show(last.current)}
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
  else
    content = (
      <Library
        key={w.id + page}
        page={page}
        docs={w.docs}
        open={open}
        toggle={toggle}
        edit={editor}
        go={go}
        choose={choose}
        paste={bring}
        ask={(ids) => run('wiki-query', ids)}
        example={tryExample}
        exampleLabel={exampleLabel}
        selectedTag={tag}
        setTag={setTag}
        resetTag={() => setTag('')}
      >
        <div>
          <h1>{page === 'home' ? w.name : title[page]}</h1>
          {page === 'home' && (
            <div className="subhead">
              <BookOpen />
              문서 {pages.length}개 <i /> <Archive />
              원본 {raw.length}개
            </div>
          )}
        </div>
      </Library>
    )
  return (
    <div
      className={
        'app' +
        (drawer ? ' drawer' : '') +
        (small ? ' compact' : '') +
        (ai ? ' ai-open' : '') +
        (dark ? ' dark' : '')
      }
    >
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
      <button
        className="scrim"
        aria-label="패널 닫기"
        onClick={() => {
          setDrawer(false)
          if (narrow()) setAi(false)
        }}
      />
      <aside className="side">
        <div className="brandbar">
          <button className="brand" onClick={() => go('home')}>
            <img src="/gm-llm-wiki.svg" alt="" />
            gm-llm-wiki
          </button>
          <button
            className="icon"
            title="사이드바 닫기"
            aria-label="사이드바 닫기"
            onClick={() => {
              setDrawer(false)
              if (!narrow()) {
                setSmall(true)
                localStorage.setItem(prefix + 'nav', 'mini')
              }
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
              <FolderOpen />
            </span>
            <span>{w.name}</span>
            <ChevronsUpDown />
          </button>
          {menu && (
            <div className="spaces popover">
              <small>워크스페이스</small>
              {initial.workspaces.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    if (s.id === sid) {
                      setMenu(false)
                      setDrawer(false)
                    } else if (allowed(true)) action(() => load(s.id))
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
        <button className="find" onClick={() => openModal('search')}>
          <Search />
          검색<kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>
        <nav>
          {nav.map(([p, I]) =>
            navButton(p, I, p === 'wiki' ? pages.length : p === 'raw' ? raw.length : undefined),
          )}
        </nav>
        <div className="sidelist">
          {!!fav.length && (
            <>
              <div className="slabel">즐겨찾는 문서</div>
              {fav.slice(0, 6).map((d) => (
                <button
                  key={d.id}
                  className={'navitem ' + (docId === d.id && page === 'read' ? 'selected' : '')}
                  onClick={() => open(d)}
                >
                  <Star className="gold" />
                  <span>{d.title}</span>
                </button>
              ))}
            </>
          )}
          {!!listTags.length && (
            <>
              <div className="slabel">태그</div>
              {listTags.slice(0, 12).map((t, i) => (
                <button
                  key={t}
                  className={'navitem ' + (tag === t && page === 'wiki' ? 'selected' : '')}
                  onClick={() => {
                    if (allowed()) {
                      setTag(t)
                      show('wiki')
                    }
                  }}
                >
                  <span className={'dot c' + (i % 5)} />
                  <span>{t}</span>
                </button>
              ))}
            </>
          )}
          {!fav.length && !listTags.length && (
            <>
              <div className="slabel">바로 가기</div>
              <button className="navitem" onClick={bring}>
                <Upload />
                자료 가져오기
              </button>
              <button className="navitem" onClick={tryExample}>
                <Network />
                {exampleLabel}
              </button>
            </>
          )}
        </div>
        <nav className="bottom">
          {navButton('trash', Trash2)}
          <div className="line">
            {navButton('settings', Settings2)}
            <button
              className="icon"
              title={dark ? '라이트 모드' : '다크 모드'}
              aria-label={dark ? '라이트 모드' : '다크 모드'}
              onClick={setTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </nav>
      </aside>
      <div className="main">
        <header>
          <button
            className="icon menubutton"
            aria-label="메뉴 열기"
            onClick={() => {
              setSmall(false)
              localStorage.setItem(prefix + 'nav', 'show')
              if (narrow()) {
                setDrawer(true)
                setAi(false)
              }
            }}
          >
            <PanelLeft />
          </button>
          <div className="crumb">
            <button onClick={() => go('home')}>{w.name}</button>
            <ChevronRight />
            <span>{page === 'read' ? doc?.title : title[page]}</span>
          </div>
          <div className="row">
            <button className="icon topsearch" aria-label="검색" onClick={() => openModal('search')}>
              <Search />
            </button>
            <button className="outline" aria-label="자료 가져오기" onClick={bring}>
              <Upload />
              <span>가져오기</span>
            </button>
            <button className="primary" aria-label="새 문서" onClick={() => editor()}>
              <Plus />새 문서
            </button>
            <button
              className="icon topai"
              aria-label="AI 도우미 열기"
              title="AI 도우미 열기"
              onClick={() => setPanel(true)}
            >
              <Sparkles />
            </button>
          </div>
        </header>
        <main ref={main}>{content}</main>
      </div>
      <aside className="agent" aria-label="AI 도우미">
        <PanelHandle />
        <Agent
          key={agentKey}
          wiki={w}
          skills={skills}
          job={job}
          connected={connected}
          currentDoc={page === 'read' ? doc : undefined}
          pending={(v) => {
            answer.current = v
            if (v) reviewing.current = -1
          }}
          open={open}
          close={() => setPanel(false)}
          edit={(d) => editor(d, true)}
          settings={() => go('settings')}
          bring={bring}
          notify={notify}
        />
      </aside>
      {drag && !modal && (
        <div className="drag">
          <Upload /> {w.name}에 파일 놓기
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label={
          modal === 'search' ? '빠른 검색' : modal === 'import' ? '자료 가져오기' : '워크스페이스 설정'
        }
        onCancel={(e) => {
          e.preventDefault()
          closeModal()
        }}
        onClick={(e) => {
          if (e.target === dialog.current) closeModal()
        }}
      >
        {modal === 'search' ? (
          <Palette
            docs={w.docs}
            close={closeModal}
            open={open}
            go={go}
            create={() => editor()}
            bring={bring}
            ask={(q) => run('wiki-query', [], q)}
          />
        ) : modal === 'import' ? (
          <form
            className={'dialog paste ' + (drag ? 'over' : '')}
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
            <div className="line">
              <h2>자료 가져오기</h2>
              <button type="button" className="icon" aria-label="닫기" onClick={closeModal}>
                <X />
              </button>
            </div>
            <button type="button" className="importdrop" onClick={choose}>
              <Upload />
              <b>파일 선택 또는 여기에 끌어 놓기</b>
              <small>MD · TXT · CSV · JSON · LOG / 파일당 1 MB</small>
            </button>
            <label className="field">
              자료 제목
              <input
                value={pTitle}
                maxLength={200}
                placeholder="비워 두면 첫 줄이 제목이 됩니다"
                onChange={(e) => setPTitle(e.target.value)}
              />
            </label>
            <label className="field">
              텍스트
              <textarea
                autoFocus
                value={paste}
                placeholder="메모나 회의록을 여기에 붙여 넣으세요."
                onChange={(e) => setPaste(e.target.value)}
              />
            </label>
            <div className="row end">
              <button className="primary" disabled={!paste.trim() || saving}>
                원본 저장 후 정리 <ArrowRight />
              </button>
            </div>
          </form>
        ) : modal === 'example' ? (
          <section className="dialog">
            <h2>예제 위키 만들기</h2>
            <p>
              별도 워크스페이스에 가상의 결제팀 문서 5개와 원본 3개를 만듭니다. 문서를 편집하고 연결
              그래프를 살펴볼 수 있습니다.
            </p>
            <div className="row end">
              <button className="quiet" onClick={closeModal}>
                취소
              </button>
              <button
                className="primary"
                disabled={saving}
                onClick={() => {
                  if (allowed(true))
                    action(async () => {
                      const [s] = await api<{ id: string }[]>('restore', { data: example() })
                      await load(s.id, 'graph')
                    })
                }}
              >
                만들기
              </button>
            </div>
          </section>
        ) : modal ? (
          <form
            className="dialog"
            onSubmit={(e) => {
              e.preventDefault()
              submitSpace()
            }}
          >
            <h2>{modal === 'create' ? '새 워크스페이스' : '이름 변경'}</h2>
            <p>문서, 검색, AI 참고 범위가 위키별로 분리됩니다.</p>
            <input
              autoFocus
              value={name}
              maxLength={48}
              placeholder="워크스페이스 이름"
              aria-label="워크스페이스 이름"
              onChange={(e) => setName(e.target.value)}
            />
            <div className="row end">
              <button type="button" className="quiet" onClick={closeModal}>
                취소
              </button>
              <button className="primary" disabled={!name.trim() || saving}>
                {modal === 'create' ? '만들기' : '변경'}
              </button>
            </div>
          </form>
        ) : null}
        {modal && toastView}
      </dialog>
      {!modal && toastView}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
