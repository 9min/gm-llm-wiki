import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  Archive,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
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
import { Agent, type RequestState } from './Agent'
import { Editor, Reader } from './Editor'
import { recoverDraft, rememberDraft } from './draft'
import { preferences, tab } from './preferences'
import { lessons, useLearning } from './learning'
import { useDrawerFocus } from './useDrawerFocus'
import { Palette } from './Palette'
import { Library, type LibraryView } from './Library'
import { AutoSummary, ImportResults } from './DocumentImport'
import { acceptFiles, importBatch, office, type Imported } from './imports'
import { actions, sampleName } from './catalog'
import {
  api,
  blank,
  download,
  err,
  readFiles,
  RequestError,
  type Draft,
  type Doc,
  type Init,
  type Job,
  type Page,
  type Wiki,
} from './core'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'

const Graph = lazy(() => import('./Graph').then(({ Graph }) => ({ default: Graph })))
const Guide = lazy(() => import('./Guide').then(({ Guide }) => ({ default: Guide })))
const Tutorial = lazy(() => import('./Tutorial').then(({ Tutorial }) => ({ default: Tutorial })))
const ScreenTour = lazy(() =>
  import('./ScreenTour').then(({ ScreenTour }) => ({ default: ScreenTour })),
)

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
const autoKey = (id: string) => prefix + 'autoSummary.' + id
const updateKey = (id: string) => prefix + 'autoUpdate.' + id
const modalTitles = {
  create: '새 워크스페이스',
  rename: '워크스페이스 이름 변경',
  example: '예제 위키 만들기',
  search: '빠른 검색',
  import: '자료 가져오기',
  files: '자료 가져오기',
  guide: '사용법 가이드',
  tutorial: '첫 위키 튜토리얼',
  lessonGuide: '사용법 가이드',
  tour: '화면 둘러보기',
}
type Modal = keyof typeof modalTitles | null
function App() {
  const learning = useLearning()
  const listViews = useRef(new Map<Page, LibraryView>())
  const [resumed, setResumed] = useState(false)
  const [mobile, setMobile] = useState(narrow)
  const [initial, setInitial] = useState<Init>({ workspaces: [], skills: [] })
  const [wiki, setWiki] = useState<Wiki | null>(null),
    [page, setPage] = useState<Page>('home')
  const [job, setJob] = useState<Job>({ skill: 'wiki-query', ids: [] }),
    [agentKey, setAgentKey] = useState(0)
  const [ai, setAi] = useState(() => !narrow() && preferences.read(prefix + 'ai') !== 'hide')
  const [dark, setDark] = useState(() => preferences.read(prefix + 'theme') === 'dark')
  const [docId, setDocId] = useState(''),
    [draft, setDraft] = useState<Draft>(blank())
  const [connected, setConnected] = useState<boolean | null>(null),
    [failure, setFailure] = useState('')
  const [tag, setTag] = useState(''),
    [menu, setMenu] = useState(false),
    [drawer, setDrawer] = useState(false),
    [small, setSmall] = useState(() => preferences.read(prefix + 'nav') === 'mini')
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
    requestState = useRef<RequestState>('idle'),
    last = useRef<Page>('home'),
    file = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null)
  const toastTimer = useRef<number>(0),
    lock = useRef(false),
    switcher = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLElement>(null),
    dialog = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [automatic, setAutomatic] = useState(false)
  const [autoUpdate, setAutoUpdate] = useState(true)
  const [imports, setImports] = useState<Imported[]>([])
  const importing = useRef<AbortController | null>(null)
  const overlay = mobile && wiki ? (drawer ? 'side' : ai ? 'agent' : null) : null
  useDrawerFocus(overlay)
  const pending = useCallback((state: RequestState) => {
    requestState.current = state
    reviewing.current = -1
  }, [])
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
      (!(dirty.current || (switchSpace && requestState.current !== 'idle')) ||
        confirm('저장하지 않은 편집 내용이나 AI 요청을 버리고 이동할까요?'))
    )
  }
  function allowPrompt() {
    return requestState.current === 'idle' || confirm('진행 중인 요청이나 답변을 닫고 새로 시작할까요?')
  }
  function show(p: Page) {
    if (wiki && page === 'edit') rememberDraft(wiki.id)
    if (modal === 'files') setImports([])
    setResumed(false)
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
    if (!narrow()) preferences.write(prefix + 'ai', v ? 'show' : 'hide')
  }
  function openModal(m: Modal) {
    setMenu(false)
    setDrawer(false)
    setModal(m)
  }
  function guide() {
    if (!lock.current) openModal(modal === 'tutorial' ? 'lessonGuide' : 'guide')
  }
  function tour() {
    if (lock.current) return
    setToast('')
    if (narrow()) setAi(false)
    openModal('tour')
  }
  function tutorial() {
    if (lock.current) return
    if (learning.step === lessons.length) learning.jump(0)
    openModal('tutorial')
  }
  function closeModal() {
    if (lock.current) return
    if (modal === 'lessonGuide') return openModal('tutorial')
    if (modal === 'import' && (paste || pTitle) && !confirm('작성 중인 자료를 지울까요?')) return
    setModal(null)
    setPaste('')
    setPTitle('')
    setImports([])
  }
  async function load(chosen?: string, landing: Page = 'home') {
    const data = await api<Init>('init')
    if (!wiki) setInitial(data)
    const activeId =
      chosen ||
      tab.read(prefix + 'active') ||
      preferences.read(prefix + 'active') ||
      preferences.read('folio.active')
    if (chosen && !data.workspaces.some((x) => x.id === chosen))
      throw Error('해당 워크스페이스가 없습니다. 새로고침해 주세요.')
    const selected = data.workspaces.find((x) => x.id === activeId) || data.workspaces[0]
    if (!selected) throw Error('워크스페이스를 찾을 수 없습니다.')
    if (selected.error) throw Error(selected.error)
    const next = await api<Wiki>('read', { workspace: selected.id })
    tab.write(prefix + 'active', next.id)
    preferences.write(prefix + 'active', next.id)
    listViews.current.clear()
    setInitial(data)
    setWiki(next)
    setAutomatic(preferences.read(autoKey(next.id)) === 'on')
    setAutoUpdate(preferences.read(updateKey(next.id)) !== 'off')
    setFailure('')
    setTag('')
    const saved = next.id !== wiki?.id ? recoverDraft(next.id) : undefined
    setDraft(saved || blank())
    setDocId(saved?.id || '')
    setBackup('current')
    setJob({ skill: 'wiki-query', ids: [] })
    setAgentKey((k) => k + 1)
    requestState.current = 'idle'
    reviewing.current = -1
    last.current = 'home'
    show(saved ? 'edit' : landing)
    if (saved) {
      setResumed(true)
      dirty.current = true
    }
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
      setMobile(mq.matches)
      setAi(!mq.matches && preferences.read(prefix + 'ai') !== 'hide')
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
    if (modal) {
      dialog.current?.showModal()
      dialog.current?.scrollTo(0, 0)
    } else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (wiki && (e.key === null || e.key === autoKey(wiki.id)))
        setAutomatic(preferences.read(autoKey(wiki.id)) === 'on')
      if (wiki && (e.key === null || e.key === updateKey(wiki.id)))
        setAutoUpdate(preferences.read(updateKey(wiki.id)) !== 'off')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [wiki?.id])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing) return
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
      if (
        e.key === '?' &&
        (!modal || modal === 'tutorial') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest('input,textarea,select'))
        )
      ) {
        e.preventDefault()
        guide()
      }
    }
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty.current || requestState.current !== 'idle' || paste || pTitle || lock.current) {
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
  function recover(id?: string, create = false) {
    action(async () => {
      try {
        const next = create ? await api<Wiki>('create', { name }) : undefined
        await load(next?.id || id)
      } catch (e) {
        setFailure(err(e))
      }
    })
  }
  if (!wiki)
    return (
      <div className={'app loading' + (dark ? ' dark' : '')}>
        <section>
          <h2 className="row">
            <img src="/gm-llm-wiki.svg" alt="" />
            {failure ? '위키를 열지 못했습니다' : '위키를 열고 있습니다…'}
          </h2>
          {failure && (
            <>
              <p className="error" role="alert">
                {failure}
              </p>
              <button className="outline" disabled={saving} onClick={() => recover()}>
                다시 시도
              </button>
              {!!initial.workspaces.length && (
                <>
                  <h3>다른 워크스페이스 열기</h3>
                  <div className="row">
                    {initial.workspaces
                      .filter((s) => !s.error)
                      .map((s) => (
                        <button
                          key={s.id}
                          disabled={saving}
                          className="outline"
                          onClick={() => recover(s.id)}
                        >
                          <FolderOpen />
                          {s.name}
                        </button>
                      ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      recover(undefined, true)
                    }}
                  >
                    <p>
                      새 위키를 만든 뒤 설정에서 백업을 복원할 수 있습니다. 기존 파일은 그대로
                      유지됩니다.
                    </p>
                    <div className="row">
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={48}
                        aria-label="워크스페이스 이름"
                        placeholder="워크스페이스 이름"
                      />
                      <button className="primary" disabled={!name.trim() || saving}>
                        <Plus />새 워크스페이스
                      </button>
                    </div>
                  </form>
                </>
              )}
            </>
          )}
        </section>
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
  const morae = initial.workspaces.find((s) => s.name === '예제 · 모래픽 출시 점검')
  const exampleLabel = sample ? '예제 위키 열기' : '예제 위키 만들기'
  function tryExample() {
    if (sample) {
      if (allowed(true)) action(() => load(sample.id, 'graph'))
    } else openModal('example')
  }
  async function save(items: Draft[], applyUpdates = autoUpdate) {
    const changed = await api<Doc[]>('change', {
      ...workspace,
      docs: items,
      autoUpdate: applyUpdates,
    }).catch(async (error) => {
      if (error instanceof RequestError && error.status === 409)
        setWiki(await api<Wiki>('read', workspace))
      throw error
    })
    const saved = new Map(changed.map((d) => [d.id, d]))
    setWiki({ ...w, docs: [...saved.values(), ...w.docs.filter((d) => !saved.has(d.id))] })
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
  function run(skill: string, ids: string[] = [], question?: string, target?: string) {
    if (!allowPrompt()) return false
    requestState.current = 'idle'
    reviewing.current = -1
    setJob({ skill, ids, question, target })
    setAgentKey((v) => v + 1)
    setPanel(true)
    return true
  }
  function askAbout(page: Doc) {
    if (page.kind === 'raw') return run('wiki-ingest', [page.id])
    const latest = page.updates?.[0]
    const source = latest && active.find((d) => d.id === latest.source)
    const ids = [page.id]
    if (source && page.body.length + source.body.length <= 60000) ids.push(source.id)
    return run('wiki-query', ids)
  }
  function ingest(docs: Draft[] | Promise<Draft[]>) {
    action(async () => {
      const inputs = await docs
      const changed = await save(inputs)
      const originals = [...new Map(changed.slice(0, inputs.length).map((d) => [d.id, d])).values()]
      const related = changed.length - inputs.length
      setPaste('')
      setPTitle('')
      setModal(null)
      setDrawer(false)
      if (page !== 'edit') {
        setTag('')
        setDocId(originals[0].id)
        last.current = 'raw'
        show(originals.length === 1 ? 'read' : 'raw')
      }
      if (originals.length <= 12 && requestState.current === 'idle')
        run(
          'wiki-ingest',
          originals.map((d) => d.id),
        )
      notify(
        related
          ? '기존 문서 ' + related + '개에 자동 반영했습니다.'
          : '원본 ' + originals.length + '개를 보관했습니다.',
      )
    })
  }
  function takeFiles(files: File[]) {
    if (lock.current || !wiki) return
    if (files.length > 30) return notify('한 번에 30개까지 가져올 수 있습니다.')
    if ((paste || pTitle) && !confirm('작성하던 텍스트를 닫고 선택한 파일을 가져올까요?')) return
    if (!files.some((f) => office.test(f.name))) return ingest(readFiles(files))
    setPaste('')
    setPTitle('')
    startImport(files)
  }
  function startImport(files: File[]) {
    action(async () => {
      const controller = new AbortController()
      importing.current = controller
      openModal('files')
      try {
        const items = await importBatch(
          {
            workspace: sid,
            signal: controller.signal,
            autoUpdate,
            // An empty file list is an explicit one-time request from the results.
            canSend: () => !files.length || (automatic && preferences.read(autoKey(sid)) === 'on'),
            report(items, added) {
              setImports(items)
              if (added)
                setWiki((previous) =>
                  previous && previous.id === sid
                    ? {
                        ...previous,
                        docs: [
                          ...added,
                          ...previous.docs.filter((d) => !added.some((item) => item.id === d.id)),
                        ],
                      }
                    : previous,
                )
            },
          },
          files,
          imports,
        )
        // A cancelled fetch may have reached the manifest commit before the
        // browser saw the response. Reconcile the listing without losing edits.
        if (controller.signal.aborted || items.some((item) => item.error))
          setWiki(await api<Wiki>('read', workspace))
      } finally {
        importing.current = null
      }
    })
  }
  const summarySetting = (
    <AutoSummary
      active={automatic}
      change={(enabled) => {
        if (preferences.write(autoKey(sid), enabled ? 'on' : undefined)) setAutomatic(enabled)
        else {
          setAutomatic(false)
          notify('브라우저 저장소에 접근할 수 없어 자동 요약을 껐습니다.')
        }
      }}
    />
  )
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
        data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()))
      } catch {
        throw Error('백업 파일을 읽을 수 없습니다. UTF-8 형식의 JSON 파일을 선택하세요.')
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
    preferences.write(prefix + 'theme', dark ? 'light' : 'dark')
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
    content = (
      <Suspense
        fallback={
          <p role="status" className="pad">
            지식 그래프를 여는 중…
          </p>
        }
      >
        <Graph docs={active} open={open} example={tryExample} label={exampleLabel} />
      </Suspense>
    )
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
          {initial.workspaces
            .filter((s) => s.error)
            .map((s) => (
              <p className="error" key={s.id}>
                {s.name} · {s.error} 전체 백업을 만들기 전에 해당 폴더를 확인하세요.
              </p>
            ))}
        </section>
        <section>
          <h2>문서 자동 정리</h2>
          <p>PDF·Excel·Word 파일을 놓으면 이 PC에서 위키를 만들고 추출한 원본을 연결합니다.</p>
          <div className="auto-summary">
            <label className="row">
              <input
                type="checkbox"
                checked={autoUpdate}
                onChange={(e) => {
                  const enabled = e.target.checked
                  if (preferences.write(updateKey(sid), enabled ? undefined : 'off'))
                    setAutoUpdate(enabled)
                  else notify('브라우저 설정을 저장하지 못했습니다.')
                }}
              />
              새 자료를 관련 문서에 자동 반영
            </label>
            <small>
              이 브라우저의 현재 위키에서 제목, 태그, 본문과 작업 번호를 비교합니다. 관련 문서 최대
              5개에 발췌와 출처를 추가하며, 해당 문서에서 되돌릴 수 있습니다. 이 과정에는 Codex를
              사용하지 않습니다.
            </small>
          </div>
          {summarySetting}
        </section>
        <section>
          <h2>Codex 연결</h2>
          {initial.warnings?.map((warning) => (
            <p key={warning} className="error">
              {warning}
            </p>
          ))}
          <p>
            {connected === null
              ? '확인 중…'
              : connected
                ? '로그인되어 있습니다.'
                : '터미널에서 프로젝트 폴더를 열고 npm run login 을 실행하세요.'}{' '}
            AI 도우미는 실행 전 보낼 자료를 보여 줍니다. 자동 요약을 켠 파일은 별도 확인 없이
            전송됩니다.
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
        workspace={w.id}
        resumed={resumed}
        saving={saving}
        hasEdits={() => dirty.current}
        draft={draft}
        docs={w.docs}
        dirty={() => {
          dirty.current = true
        }}
        back={() => go(draft.id && docId === draft.id ? 'read' : last.current)}
        onSave={(d) =>
          action(async () => {
            let saved: Doc
            let related = 0
            try {
              // Saving an edit conflict as a separate copy must leave the other tab's revision alone.
              const result = await save([d], autoUpdate && !draft.id && reviewing.current !== agentKey)
              saved = result[0]
              related = result.length - 1
            } catch (e) {
              if (!(e instanceof RequestError && e.status === 409)) throw e
              return
            }
            setDocId(saved.id)
            show('read')
            if (reviewing.current === agentKey) {
              requestState.current = 'idle'
              setJob({ skill: 'wiki-query', ids: [] })
              setAgentKey((v) => v + 1)
            }
            notify(
              related
                ? '저장하고 기존 문서 ' + related + '개에 자동 반영했습니다.'
                : '문서를 저장했습니다.',
            )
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
        run={() => askAbout(doc)}
        merge={
          skills.some((s) => s.id === 'wiki-ingest')
            ? (source) =>
                run(
                  'wiki-ingest',
                  [source],
                  '새 자료를 기존 본문에 통합해 줘. 날짜와 근거를 대조해 변경된 내용과 아직 유효한 내용을 구분하고 기존 출처와 직접 적은 메모는 유지해 줘. 통합한 자료의 자동 발췌는 중복해서 적지 마.',
                  doc.id,
                )
            : undefined
        }
        undo={(source) =>
          action(async () => {
            const item = { ...doc, removeUpdate: source }
            await save([item])
            notify('자동 반영을 되돌렸습니다. 원본은 남아 있습니다.')
          })
        }
        save={(d) =>
          action(async () => {
            await save([d])
            if (d.trashed !== doc.trashed) {
              setTag('')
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
        intro={
          learning.welcome
            ? {
                step: learning.step,
                start: tutorial,
                tour,
                hide: () => {
                  learning.hide()
                  notify('왼쪽 메뉴의 사용법 가이드에서 언제든 연습할 수 있습니다.')
                },
              }
            : undefined
        }
        views={listViews.current}
        page={page}
        docs={w.docs}
        open={open}
        toggle={toggle}
        edit={editor}
        go={go}
        choose={choose}
        automatic={automatic}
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
        accept={acceptFiles}
        onChange={(e) => {
          if (e.target.files?.length) takeFiles([...e.target.files])
          e.target.value = ''
        }}
      />
      <button
        className="scrim"
        tabIndex={-1}
        aria-label="패널 닫기"
        onClick={() => {
          setDrawer(false)
          if (narrow()) setAi(false)
        }}
      />
      <aside
        className="side"
        aria-label="탐색"
        role={overlay === 'side' ? 'dialog' : undefined}
        aria-modal={overlay === 'side' || undefined}
      >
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
                preferences.write(prefix + 'nav', 'mini')
              }
            }}
          >
            <PanelLeft />
          </button>
        </div>
        <div className="switcher" ref={switcher}>
          <button
            className="space"
            data-tour="space"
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
                  title={s.error}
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
        <button className="find" data-tour="search" onClick={() => openModal('search')}>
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
          <button
            className="navitem help-trigger"
            aria-label="사용법 가이드"
            aria-keyshortcuts="?"
            onClick={guide}
          >
            <CircleHelp />
            사용법 가이드<kbd aria-hidden="true">?</kbd>
          </button>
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
      <div className="main" inert={mobile && (ai || drawer)}>
        <header>
          <button
            className="icon menubutton"
            data-tour="space"
            aria-label="메뉴 열기"
            onClick={() => {
              setSmall(false)
              preferences.write(prefix + 'nav', 'show')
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
            <button
              className="icon compact-help"
              onClick={guide}
              aria-label="사용법 가이드"
              title="사용법 가이드"
            >
              <CircleHelp />
            </button>
            <button
              className="icon topsearch"
              data-tour="search"
              aria-label="검색"
              onClick={() => openModal('search')}
            >
              <Search />
            </button>
            <button className="outline" data-tour="import" aria-label="자료 가져오기" onClick={bring}>
              <Upload />
              <span>가져오기</span>
            </button>
            <button
              className="primary"
              data-tour="create"
              aria-label="새 문서"
              onClick={() => editor()}
            >
              <Plus />새 문서
            </button>
            <button
              className="icon topai"
              data-tour="ai"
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
      <aside
        className="agent"
        aria-label="AI 도우미"
        role={overlay === 'agent' ? 'dialog' : undefined}
        aria-modal={overlay === 'agent' || undefined}
      >
        <PanelHandle />
        {skills.length ? (
          <Agent
            key={agentKey}
            wiki={w}
            skills={skills}
            job={job}
            connected={connected}
            currentDoc={page === 'read' ? doc : undefined}
            pending={pending}
            open={open}
            close={() => setPanel(false)}
            edit={(d) => editor(d, true)}
            settings={() => go('settings')}
            bring={bring}
            notify={notify}
          />
        ) : (
          <>
            <div className="ai-head line">
              <h2 data-tour="ai">
                <Sparkles /> AI 도우미
              </h2>
              <button className="icon" aria-label="AI 패널 닫기" onClick={() => setPanel(false)}>
                <X />
              </button>
            </div>
            <div className="agent-body">
              <h3>사용할 수 있는 스킬이 없습니다</h3>
              <p className="hint">문서 편집과 백업은 계속 사용할 수 있습니다.</p>
              <button className="link" onClick={() => go('settings')}>
                설정에서 문제 확인하기
              </button>
            </div>
          </>
        )}
      </aside>
      {drag && !modal && (
        <div className="drag">
          <Upload /> {w.name}에 파일 놓기{automatic && ' · PDF·Excel·Word는 Codex로 자동 요약'}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label={modal ? modalTitles[modal] : undefined}
        onCancel={(e) => {
          e.preventDefault()
          closeModal()
        }}
        onClick={(e) => {
          if (e.target === dialog.current && modal !== 'tutorial') closeModal()
        }}
      >
        {modal === 'guide' || modal === 'tutorial' || modal === 'lessonGuide' || modal === 'tour' ? (
          <Suspense
            fallback={
              <p className="pad" role="status">
                사용법을 여는 중…
              </p>
            }
          >
            {modal === 'tour' ? (
              <ScreenTour step={learning.step} start={tutorial} close={closeModal} />
            ) : modal === 'tutorial' || modal === 'lessonGuide' ? (
              <Tutorial
                step={learning.step}
                jump={learning.jump}
                guide={guide}
                help={
                  modal === 'lessonGuide' && (
                    <Guide inTutorial step={learning.step} close={closeModal} />
                  )
                }
                close={closeModal}
                bring={bring}
                exampleLabel={exampleLabel}
                example={tryExample}
              />
            ) : (
              <Guide
                page={page}
                raw={page === 'read' ? doc?.kind === 'raw' : !!raw.length}
                hasWiki={!!pages.length}
                step={learning.step}
                start={tutorial}
                tour={tour}
                close={closeModal}
                actions={{
                  example: [exampleLabel, tryExample],
                  morae: [
                    morae ? '모래픽 예제 위키 열기' : '모래픽 예제 위키 만들기',
                    () => {
                      if (!allowed(true)) return
                      if (morae) return action(() => load(morae.id))
                      if (confirm('모래픽 예제 위키를 별도 워크스페이스에 만들까요?')) {
                        action(async () => {
                          const { default: data } = await import('../examples/morae-wiki.json')
                          const [created] = await api<{ id: string }[]>('restore', { data })
                          await load(created.id)
                        })
                      }
                    },
                  ],
                  import: ['자료 가져오기', bring],
                  new:
                    page === 'edit'
                      ? ['편집 화면으로 돌아가기', closeModal]
                      : ['새 문서 작성', () => editor()],
                  search: ['빠른 검색 열기', () => openModal('search')],
                  agent: [
                    'AI 도우미 열기',
                    () => {
                      closeModal()
                      setPanel(true)
                    },
                  ],
                  settings: ['설정 및 백업 열기', () => go('settings')],
                  workspace: [
                    '워크스페이스 목록 열기',
                    () => {
                      closeModal()
                      if (narrow()) {
                        setAi(false)
                        setDrawer(true)
                      } else setSmall(false)
                      setMenu(true)
                      requestAnimationFrame(() => switcher.current?.querySelector('button')?.focus())
                    },
                  ],
                }}
              />
            )}
          </Suspense>
        ) : modal === 'search' ? (
          <Palette
            docs={w.docs}
            close={closeModal}
            open={open}
            go={go}
            create={() => editor()}
            bring={bring}
            guide={guide}
            ask={(q) => run('wiki-query', [], q)}
          />
        ) : modal === 'files' ? (
          <ImportResults
            items={imports}
            workspace={w.name}
            busy={saving}
            automatic={automatic}
            stop={() => importing.current?.abort()}
            close={closeModal}
            open={open}
            summarize={() => startImport([])}
            ask={
              skills.some((s) => s.id === 'wiki-query')
                ? (ids) => {
                    if (run('wiki-query', ids)) closeModal()
                  }
                : undefined
            }
          />
        ) : modal === 'import' ? (
          <form
            className={'dialog paste ' + (drag ? 'over' : '')}
            inert={saving}
            onSubmit={(e) => {
              e.preventDefault()
              ingest([
                {
                  ...blank(),
                  kind: 'raw',
                  body: paste,
                  title:
                    pTitle.trim() ||
                    paste
                      .trim()
                      .split(/[\r\n]/)[0]
                      .replace(/\s+/g, ' ')
                      .slice(0, 80)
                      .replace(/[\uD800-\uDBFF]$/, ''),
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
              <small>
                PDF · Excel · Word 25 MB까지 자동 정리
                <br />
                MD · TXT · CSV · JSON · LOG 1 MB까지
              </small>
            </button>
            {summarySetting}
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
                autoFocus={matchMedia('(pointer: fine)').matches}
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
                      const { example } = await import('./example')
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
