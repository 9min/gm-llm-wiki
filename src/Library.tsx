import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ChevronRight,
  CheckSquare2,
  FileText,
  Files,
  FileInput,
  Filter,
  LayoutGrid,
  List,
  Plus,
  Search,
  Star,
  Upload,
  PenLine,
  X,
  Sparkles,
  Archive,
  Network,
  ArrowUpDown,
} from 'lucide-react'
import { PaperArt } from './Art'
import { type Doc, type Draft, type Page, matches } from './core'
import { shortDate, snippet, templates, template } from './catalog'

export function Drop({
  choose,
  paste,
  small = false,
}: {
  choose: () => void
  paste?: () => void
  small?: boolean
}) {
  return (
    <section className={'drop ' + (small ? 'mini' : '')}>
      <div>
        <h2>{small ? '자료 추가' : '첫 자료를 위키로 만들어 보세요'}</h2>
        <p>파일을 끌어 놓거나 텍스트를 붙여넣으세요.</p>
        <div className="row">
          <button className="primary" onClick={choose}>
            <Upload />
            파일 선택
          </button>
          {paste && (
            <button className="outline" onClick={paste}>
              <PenLine />
              텍스트 입력
            </button>
          )}
        </div>
        {!small && <small>MD · TXT · CSV · JSON · LOG &nbsp; / &nbsp; 파일당 1 MB</small>}
      </div>
      <PaperArt />
    </section>
  )
}

export function Templates({ edit }: { edit: (d: Draft) => void }) {
  const [all, setAll] = useState(false)
  return (
    <section className="templates">
      <div className="line">
        <h2>템플릿으로 시작</h2>
        <button className="link" onClick={() => setAll(!all)}>
          {all ? '접기' : '전체 보기'}
          <ChevronRight />
        </button>
      </div>
      <div className="sheet-grid">
        {templates.slice(0, all ? 6 : 3).map(({ name, icon: I, tip }, i) => (
          <button key={name} onClick={() => edit(template(i))}>
            <span className={'tint c' + (i % 5)}>
              <I />
            </span>
            <strong>{name}</strong>
            <small>{tip}</small>
            <ArrowRight />
          </button>
        ))}
      </div>
    </section>
  )
}
export function Example({ show, label }: { show: () => void; label: string }) {
  return (
    <button className="example" onClick={show}>
      <span>
        <Network />
      </span>
      <div>
        <b>{label}</b>
        <small>온보딩 예제로 출처와 문서 연결 살펴보기</small>
      </div>
      <ChevronRight />
    </button>
  )
}
export function DocIcon({ d }: { d: Doc }) {
  return <span className={'docicon ' + d.kind}>{d.kind === 'raw' ? <FileInput /> : <FileText />}</span>
}
export function Library({
  docs,
  page,
  open,
  toggle,
  edit,
  go,
  choose,
  paste,
  ask,
  example,
  exampleLabel,
  selectedTag,
  resetTag,
  setTag,
  children,
}: {
  docs: Doc[]
  page: Page
  open: (d: Doc) => void
  toggle: (d: Doc) => void
  edit: (d?: Draft) => void
  go: (p: Page) => void
  choose: () => void
  paste: () => void
  ask: (ids: string[]) => void
  example: () => void
  exampleLabel: string
  selectedTag: string
  resetTag: () => void
  setTag: (tag: string) => void
  children: ReactNode
}) {
  const [q, setQ] = useState(''),
    [sort, setSort] = useState('updated'),
    [cards, setCards] = useState(false)
  const [pick, setPick] = useState(false),
    [ids, setIds] = useState<string[]>([])
  const [tab, setTab] = useState('all')
  const home = page === 'home',
    trash = page === 'trash'
  const live = docs.filter((d) => !d.trashed),
    pages = live.filter((d) => d.kind === 'wiki'),
    raw = live.filter((d) => d.kind === 'raw')
  const empty = home && !live.length
  const base = trash
    ? docs.filter((d) => d.trashed)
    : page === 'stars'
      ? live.filter((d) => d.starred)
      : page === 'raw'
        ? raw
        : page === 'wiki'
          ? pages
          : live
  const filtered = base.filter(
    (d) =>
      matches(d, q) &&
      (!selectedTag || d.tags.includes(selectedTag)) &&
      (!home || tab === 'all' || d.kind === tab),
  )
  filtered.sort((a, b) =>
    sort === 'name'
      ? a.title.localeCompare(b.title, 'ko')
      : sort === 'created'
        ? b.created.localeCompare(a.created)
        : b.updated.localeCompare(a.updated),
  )
  const tags = [...new Set(base.flatMap((d) => d.tags))].sort()
  const shown = home ? filtered.slice(0, 8) : filtered
  function select(id: string) {
    setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  }
  return (
    <div className="library pad">
      <div className="line heading">
        {children}
        {!home && page !== 'trash' && (
          <button className="outline" onClick={() => (page === 'raw' ? choose() : edit())}>
            <Plus />
            {page === 'raw' ? '자료 추가' : '새 문서'}
          </button>
        )}
      </div>
      {home && <Drop choose={choose} paste={paste} small={!empty} />}
      {empty ? (
        <>
          <Templates edit={edit} />
          <Example show={example} label={exampleLabel} />
        </>
      ) : (
        <>
          <div className="line list-top">
            {home ? (
              <div className="tabs">
                {[
                  ['all', '최근 활동'],
                  ['wiki', '위키 문서'],
                  ['raw', '원본 자료'],
                ].map(([v, t]) => (
                  <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>
                    {t}
                  </button>
                ))}
              </div>
            ) : (
              <label className="searchbox">
                <Search />
                <input
                  aria-label="목록에서 검색"
                  placeholder="제목, 내용, 태그 검색"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                {q && (
                  <button className="icon" onClick={() => setQ('')} aria-label="검색어 지우기">
                    <X />
                  </button>
                )}
              </label>
            )}
            <div className="row options">
              {!home && !!tags.length && (
                <label className={'pickfield ' + (selectedTag ? 'highlight' : '')}>
                  <Filter />
                  {selectedTag || '태그'}
                  <select
                    aria-label="태그 필터"
                    value={selectedTag}
                    onChange={(e) => (e.target.value ? setTag(e.target.value) : resetTag())}
                  >
                    <option value="">전체 태그</option>
                    {tags.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="pickfield">
                <ArrowUpDown />
                {sort === 'name' ? '제목순' : sort === 'updated' ? '수정일순' : '작성일순'}
                <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="updated">수정일순</option>
                  <option value="created">작성일순</option>
                  <option value="name">제목순</option>
                </select>
              </label>
              <button
                className="icon"
                aria-label={cards ? '목록 보기' : '카드 보기'}
                title={cards ? '목록 보기' : '카드 보기'}
                onClick={() => setCards(!cards)}
              >
                {cards ? <List /> : <LayoutGrid />}
              </button>
              {!trash && !!base.length && (
                <button
                  className={'icon ' + (pick ? 'highlight' : '')}
                  aria-label="여러 문서 선택"
                  aria-pressed={pick}
                  title="여러 문서 선택"
                  onClick={() => {
                    setPick(!pick)
                    setIds([])
                  }}
                >
                  <CheckSquare2 />
                </button>
              )}
            </div>
          </div>
          {pick && (
            <div className="line bulk">
              <span>{ids.length} / 12개 선택</span>
              <div className="row">
                <button
                  className="link"
                  onClick={() => {
                    setPick(false)
                    setIds([])
                  }}
                >
                  취소
                </button>
                <button className="primary" disabled={!ids.length} onClick={() => ask(ids)}>
                  <Sparkles />
                  AI에 첨부
                </button>
              </div>
            </div>
          )}
          {!!shown.length ? (
            <div className={'docs ' + (cards ? 'cards' : '')}>
              {shown.map((d) => (
                <div key={d.id} className={'doc ' + (ids.includes(d.id) ? 'checked' : '')}>
                  {pick && (
                    <input
                      type="checkbox"
                      aria-label={d.title + ' 선택'}
                      checked={ids.includes(d.id)}
                      disabled={ids.length >= 12 && !ids.includes(d.id)}
                      onChange={() => select(d.id)}
                    />
                  )}
                  <button
                    className="docmain"
                    disabled={pick && ids.length >= 12 && !ids.includes(d.id)}
                    onClick={() => (pick ? select(d.id) : open(d))}
                  >
                    <DocIcon d={d} />
                    <span className="summary">
                      <strong>{d.title}</strong>
                      <small>{snippet(d, q) || '빈 문서'}</small>
                    </span>
                    {d.tags[0] && <span className="tag">{d.tags[0]}</span>}
                    <small className="docdate">{shortDate(d.updated)}</small>
                  </button>
                  {!trash && !pick && (
                    <button
                      title={d.starred ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                      className={'icon favorite ' + (d.starred ? 'gold' : '')}
                      aria-label={d.starred ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                      onClick={() => toggle(d)}
                    >
                      <Star fill={d.starred ? 'currentColor' : 'none'} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">
              {trash ? <Archive /> : page === 'stars' ? <Star /> : <Files />}
              <h3>
                {q || selectedTag
                  ? '일치하는 문서가 없습니다'
                  : trash
                    ? '휴지통이 비어 있습니다'
                    : page === 'stars'
                      ? '별표를 누른 문서가 여기에 표시됩니다'
                      : '아직 문서가 없습니다'}
              </h3>
              {q || selectedTag ? (
                <button
                  className="outline"
                  onClick={() => {
                    setQ('')
                    resetTag()
                  }}
                >
                  필터 초기화
                </button>
              ) : (
                !trash &&
                page !== 'stars' && (
                  <button
                    className="outline"
                    onClick={() => (page === 'raw' || tab === 'raw' ? choose() : edit())}
                  >
                    {page === 'raw' || tab === 'raw' ? '파일 선택' : '문서 작성'}
                  </button>
                )
              )}
            </div>
          )}
          {home && (
            <>
              <div className="line footerlink">
                <button className="link" onClick={() => go(tab === 'raw' ? 'raw' : 'wiki')}>
                  {tab === 'raw' ? '모든 원본 자료' : '모든 위키 문서'} <ArrowRight />
                </button>
              </div>
              <Templates edit={edit} />
            </>
          )}
        </>
      )}
    </div>
  )
}
