import { useId, useMemo, useState, useEffect, useRef } from 'react'
import {
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  Search,
  Plus,
  FileInput,
  CircleHelp,
  Network,
  Settings2,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react'
import type { Doc, Page } from './core'
import { searchFor } from './search'
import { SearchText } from './SearchText'
import { DocIcon } from './Library'

export function Palette({
  docs,
  close,
  open,
  go,
  create,
  bring,
  guide,
  ask,
}: {
  docs: Doc[]
  close: () => void
  open: (d: Doc) => void
  go: (p: Page) => void
  create: () => void
  bring: () => void
  guide: () => void
  ask: (q: string) => void
}) {
  const [q, setQ] = useState(''),
    [index, setIndex] = useState(0)
  const items = useRef<HTMLDivElement>(null)
  const listId = useId()
  const actions: [string, LucideIcon, () => void][] = [
    ['새 문서', Plus, create],
    ['자료 가져오기', FileInput, bring],
    ['지식 그래프', Network, () => go('graph')],
    ['즐겨찾기', Star, () => go('stars')],
    ['설정 및 백업', Settings2, () => go('settings')],
    ['사용법 가이드', CircleHelp, guide],
  ]
  const query = q.trim()
  const { count, found, terms } = useMemo(() => {
    const search = searchFor(query)
    const hits = docs.filter((d) => !d.trashed && search.matches(d))
    if (query) hits.sort((a, b) => search.rank(b) - search.rank(a))
    return {
      count: hits.length,
      found: hits.slice(0, query ? 50 : 5).map((doc) => ({ doc, excerpt: search.excerpt(doc) })),
      terms: search.terms,
    }
  }, [docs, query])
  const entries = found.map(({ doc, excerpt }) => ({
    name: doc.title,
    icon: FileInput,
    doc,
    excerpt,
    run: () => open(doc),
  }))
  const commands = actions.filter(([t]) => t.includes(query))
  commands.push([query ? '위키에 “' + query + '” 질문하기' : '위키에 질문', Sparkles, () => ask(query)])
  const rows = [
    ...entries,
    ...commands.map(([name, icon, run]) => ({ name, icon, run, doc: null, excerpt: '' })),
  ]
  const active = Math.min(index, rows.length - 1)
  function select(i: number) {
    close()
    rows[i]?.run()
  }
  useEffect(() => {
    items.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active, query])
  return (
    <section className="palette">
      <div className="palette-search">
        <Search />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={listId + '-' + active}
          aria-label="문서 검색"
          placeholder="문서, 태그, 실행할 작업을 검색하세요"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length)
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              select(active)
            }
          }}
        />
        <button onClick={close} aria-label="검색 닫기" aria-keyshortcuts="Escape">
          <kbd>Esc</kbd>
        </button>
      </div>
      <div className="matches" ref={items} id={listId} role="listbox" aria-label="검색 결과">
        {!!entries.length && <small aria-hidden="true">{query ? '문서와 원본' : '최근 자료'}</small>}
        {rows.map(({ name, icon: I, doc, excerpt }, i) => (
          <div key={doc?.id || name} role="presentation">
            {i === entries.length && (
              <small aria-hidden="true">
                {query && !entries.length ? '문서 검색 결과 없음 · 바로 실행' : '바로 실행'}
              </small>
            )}
            <button
              id={listId + '-' + i}
              role="option"
              tabIndex={-1}
              aria-selected={active === i}
              onMouseMove={() => setIndex(i)}
              onClick={() => select(i)}
            >
              {doc ? <DocIcon d={doc} /> : <I />}
              <span>
                <b>
                  <SearchText text={name} terms={terms} />
                </b>
                {doc && (
                  <small>
                    <SearchText text={excerpt} terms={terms} />
                  </small>
                )}
              </span>
              {active === i && <CornerDownLeft />}
            </button>
          </div>
        ))}
      </div>
      <div className="palette-help">
        <ArrowUp />
        <ArrowDown /> 이동 <CornerDownLeft /> 열기
        <span role="status">
          {query &&
            '문서 ' + count + '개' + (count > found.length ? ' 중 ' + found.length + '개 표시' : '')}
        </span>
      </div>
    </section>
  )
}
