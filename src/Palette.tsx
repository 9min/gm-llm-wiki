import { useState, useEffect, useRef } from 'react'
import {
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  Search,
  Plus,
  FileInput,
  Network,
  Settings2,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react'
import { type Doc, type Page, matches } from './core'
import { snippet } from './catalog'
import { DocIcon } from './Library'

export function Palette({
  docs,
  close,
  open,
  go,
  create,
  bring,
  ask,
}: {
  docs: Doc[]
  close: () => void
  open: (d: Doc) => void
  go: (p: Page) => void
  create: () => void
  bring: () => void
  ask: (q: string) => void
}) {
  const [q, setQ] = useState(''),
    [index, setIndex] = useState(0)
  const items = useRef<HTMLDivElement>(null)
  const actions: [string, LucideIcon, () => void][] = [
    ['새 문서', Plus, create],
    ['자료 가져오기', FileInput, bring],
    ['지식 그래프', Network, () => go('graph')],
    ['즐겨찾기', Star, () => go('stars')],
    ['설정 및 백업', Settings2, () => go('settings')],
  ]
  const found = docs
    .filter((d) => !d.trashed && matches(d, q))
    .sort(
      (a, b) =>
        Number(b.title.toLowerCase().includes(q.toLowerCase())) -
        Number(a.title.toLowerCase().includes(q.toLowerCase())),
    )
    .slice(0, q ? 50 : 5)
  const entries = found.map((doc) => ({ name: doc.title, icon: FileInput, doc, run: () => open(doc) }))
  const commands = actions.filter(([t]) => t.includes(q.trim()))
  commands.push([q ? '위키에 “' + q + '” 질문하기' : '위키에 질문', Sparkles, () => ask(q)])
  const rows = [...entries, ...commands.map(([name, icon, run]) => ({ name, icon, run, doc: null }))]
  function select(i: number) {
    close()
    rows[i]?.run()
  }
  useEffect(() => {
    items.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <section
      className="palette"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length)
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          select(index)
        }
      }}
    >
      <div className="palette-search">
        <Search />
        <input
          autoFocus
          aria-label="문서 검색"
          placeholder="문서, 태그, 실행할 작업을 검색하세요"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
          }}
        />
        <button onClick={close}>
          <kbd>Esc</kbd>
        </button>
      </div>
      <div className="matches" ref={items} role="listbox" aria-label="검색 결과">
        {!!entries.length && <small>{q ? '문서와 원본' : '최근 자료'}</small>}
        {rows.map(({ name, icon: I, doc }, i) => (
          <div key={doc?.id || name}>
            {i === entries.length && (
              <small>{q && !entries.length ? '문서 검색 결과 없음 · 바로 실행' : '바로 실행'}</small>
            )}
            <button
              role="option"
              aria-selected={index === i}
              onMouseMove={() => setIndex(i)}
              onClick={() => select(i)}
            >
              {doc ? <DocIcon d={doc} /> : <I />}
              <span>
                <b>{name}</b>
                {doc && <small>{snippet(doc, q)}</small>}
              </span>
              {index === i && <CornerDownLeft />}
            </button>
          </div>
        ))}
      </div>
      <div className="palette-help">
        <ArrowUp />
        <ArrowDown /> 이동 <CornerDownLeft /> 열기
      </div>
    </section>
  )
}
