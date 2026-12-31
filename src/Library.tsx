import { useMemo, useRef, useState, type ReactNode } from 'react'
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
  Route,
} from 'lucide-react'
import { PaperArt } from './Art'
import type { Doc, Draft, Page } from './core'
import { searchFor } from './search'
import { SearchText } from './SearchText'
import { shortDate, templates, template } from './catalog'
import { lessons, tutorialLabel } from './learning'

type Introduction = { step: number; start: () => void; tour: () => void; hide: () => void }

function Introduction({ step, start, hide, tour }: Introduction) {
  return (
    <section className="intro" aria-label="처음 사용 안내">
      <Route aria-hidden="true" />
      <div>
        <b>{step ? '하던 연습을 이어가세요' : '처음이라면 예제로 시작해 보세요'}</b>
        <small>
          {step
            ? step + 1 + '단계 · ' + lessons[step]
            : '회의 메모를 위키로 만드는 6단계 실습 · 로그인 없이 가능'}
        </small>
      </div>
      <div className="row">
        <button className="outline" onClick={start}>
          {tutorialLabel(step)} <ArrowRight />
        </button>
        <button className="link" onClick={tour}>
          화면 둘러보기
        </button>
      </div>
      <button className="icon" onClick={hide} aria-label="시작 안내 숨기기" title="시작 안내 숨기기">
        <X />
      </button>
    </section>
  )
}

export function Drop({
  choose,
  paste,
  automatic,
  small = false,
}: {
  choose: () => void
  paste?: () => void
  automatic: boolean
  small?: boolean
}) {
  return (
    <section className={'drop ' + (small ? 'mini' : '')}>
      <div>
        <h2>{small ? '자료 추가' : '첫 자료를 위키로 만들어 보세요'}</h2>
        <p>PDF·Excel·Word를 끌어 놓으면 위키로 정리합니다.</p>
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
        <div className="drop-detail">
          <button className="link" onClick={paste}>
            {automatic ? <Sparkles /> : <FileInput />}
            {automatic ? 'Codex 자동 요약 켜짐' : '이 PC에서만 정리'}
            <ChevronRight />
          </button>
          {!small && <small>문서 25 MB · 텍스트 1 MB</small>}
        </div>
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
export type LibraryView = { q: string; sort: string; cards: boolean; tab: string }
export function Library({
  intro,
  views,
  docs,
  page,
  open,
  toggle,
  edit,
  go,
  choose,
  automatic,
  paste,
  ask,
  example,
  exampleLabel,
  selectedTag,
  resetTag,
  setTag,
  children,
}: {
  intro?: Introduction
  views: Map<Page, LibraryView>
  docs: Doc[]
  page: Page
  open: (d: Doc) => void
  toggle: (d: Doc) => void
  edit: (d?: Draft) => void
  go: (p: Page) => void
  choose: () => void
  automatic: boolean
  paste: () => void
  ask: (ids: string[]) => void
  example: () => void
  exampleLabel: string
  selectedTag: string
  resetTag: () => void
  setTag: (tag: string) => void
  children: ReactNode
}) {
  const [view, setView] = useState<LibraryView>(
    () => views.get(page) ?? { q: '', sort: 'updated', cards: false, tab: 'all' },
  )
  const { q, sort, cards, tab } = view
  const field = useRef<HTMLInputElement>(null)
  function update(changes: Partial<LibraryView>) {
    const next = { ...view, ...changes }
    views.set(page, next)
    setView(next)
  }
  const [pick, setPick] = useState(false),
    [ids, setIds] = useState<string[]>([])
  const home = page === 'home',
    trash = page === 'trash'
  const base = useMemo(
    () =>
      docs.filter((d) => {
        if (page === 'trash') return d.trashed
        if (d.trashed) return false
        if (page === 'stars') return d.starred
        return page === 'home' || d.kind === page
      }),
    [docs, page],
  )
  const empty = home && !base.length
  const tags = useMemo(() => [...new Set(base.flatMap((d) => d.tags))].sort(), [base])
  const tag = !home && tags.includes(selectedTag) ? selectedTag : ''
  const search = useMemo(() => searchFor(q), [q])
  const shown = useMemo(() => {
    const found = base.filter(
      (d) =>
        (!tag || d.tags.includes(tag)) &&
        (!home || tab === 'all' || d.kind === tab) &&
        search.matches(d),
    )
    if (sort === 'name') {
      const collator = new Intl.Collator('ko', { numeric: true })
      found.sort((a, b) => collator.compare(a.title, b.title))
    } else {
      const key = sort === 'created' ? 'created' : 'updated'
      found.sort((a, b) => b[key].localeCompare(a[key]))
    }
    return (home ? found.slice(0, 8) : found).map((d) => ({ d, excerpt: search.excerpt(d) }))
  }, [base, tag, home, tab, search, sort])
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
      {home && intro && <Introduction {...intro} />}
      {home && <Drop choose={choose} paste={paste} automatic={automatic} small={!empty} />}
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
                  <button key={v} aria-pressed={tab === v} onClick={() => update({ tab: v })}>
                    {t}
                  </button>
                ))}
              </div>
            ) : (
              <label className="searchbox">
                <Search />
                <input
                  ref={field}
                  aria-label="목록에서 검색"
                  placeholder="제목, 내용, 태그 검색"
                  value={q}
                  onChange={(e) => update({ q: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && !e.nativeEvent.isComposing) update({ q: '' })
                  }}
                />
                {q && (
                  <button
                    className="icon"
                    onClick={() => {
                      update({ q: '' })
                      field.current?.focus()
                    }}
                    aria-label="검색어 지우기"
                  >
                    <X />
                  </button>
                )}
              </label>
            )}
            <div className="row options">
              {!home && !!tags.length && (
                <label className={'pickfield ' + (tag ? 'highlight' : '')}>
                  <Filter />
                  {tag || '태그'}
                  <select
                    aria-label="태그 필터"
                    value={tag}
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
                <select
                  aria-label="정렬"
                  value={sort}
                  onChange={(e) => update({ sort: e.target.value })}
                >
                  <option value="updated">수정일순</option>
                  <option value="created">작성일순</option>
                  <option value="name">제목순</option>
                </select>
              </label>
              <button
                className="icon"
                aria-label={cards ? '목록 보기' : '카드 보기'}
                title={cards ? '목록 보기' : '카드 보기'}
                onClick={() => update({ cards: !cards })}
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
              {shown.map(({ d, excerpt }) => (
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
                      <strong>
                        <SearchText text={d.title} terms={search.terms} />
                      </strong>
                      <small>
                        <SearchText text={excerpt || '빈 문서'} terms={search.terms} />
                      </small>
                    </span>
                    {d.updates?.length ? (
                      <span className="tag update-count">자동 반영 {d.updates.length}</span>
                    ) : (
                      d.tags[0] && <span className="tag">{d.tags[0]}</span>
                    )}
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
                {q || tag
                  ? '일치하는 문서가 없습니다'
                  : trash
                    ? '휴지통이 비어 있습니다'
                    : page === 'stars'
                      ? '별표를 누른 문서가 여기에 표시됩니다'
                      : '아직 문서가 없습니다'}
              </h3>
              {q || tag ? (
                <button
                  className="outline"
                  onClick={() => {
                    update({ q: '' })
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
