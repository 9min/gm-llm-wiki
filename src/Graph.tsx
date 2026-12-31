import { useEffect, useMemo, useRef, useState } from 'react'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from 'd3-force'
import { ArrowUpRight, GitFork, Maximize, Minus, Network, Plus, Search, X } from 'lucide-react'
import type { Doc } from './core'
import { snippet } from './catalog'
import { Example } from './Library'

type Point = SimulationNodeDatum & { d: Doc; r: number; x: number; y: number }
const allLinks = (docs: Doc[]) => {
  const neighbors = new Map<string, Set<string>>()
  docs.forEach((d) => neighbors.set(d.id, new Set()))
  docs.forEach((d) =>
    d.refs.forEach((id) => {
      if (neighbors.has(id)) {
        neighbors.get(d.id)!.add(id)
        neighbors.get(id)!.add(d.id)
      }
    }),
  )
  return neighbors
}
const defaultView = { x: 0, y: 0, k: 1 }
export function Graph({
  docs,
  open,
  example,
  label,
}: {
  docs: Doc[]
  open: (d: Doc) => void
  example: () => void
  label: string
}) {
  const edges = useMemo(() => allLinks(docs), [docs])
  const [current, setCurrent] = useState(''),
    [view, setView] = useState(defaultView)
  const [q, setQ] = useState(''),
    [filter, setFilter] = useState('all')
  const start = useRef<{ x: number; y: number } | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState([640, 470])
  useEffect(() => {
    const el = frame.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]))
    ro.observe(el)
    return () => ro.disconnect()
  }, [docs.length])
  const [width, height] = size
  const candidates = useMemo(
    () =>
      docs.filter(
        (d) =>
          filter === 'all' || (filter === 'isolated' ? edges.get(d.id)!.size === 0 : filter === d.kind),
      ),
    [docs, filter, edges],
  )
  const matches = candidates.filter((d) => d.title.toLowerCase().includes(q.trim().toLowerCase()))
  const focus = docs.find((d) => d.id === current)
  const { nodes, links } = useMemo(() => {
    const pool =
      candidates.length <= 180
        ? candidates
        : [...candidates]
            .sort((a, b) => {
              const priority = (d: Doc) =>
                d.id === current
                  ? 3
                  : edges.get(current)?.has(d.id)
                    ? 2
                    : q && d.title.includes(q)
                      ? 1
                      : 0
              return priority(b) - priority(a)
            })
            .slice(0, 180)
    const pts = pool.map(
      (d, i): Point => ({
        d,
        r: Math.min(19, 8 + edges.get(d.id)!.size * 1.8),
        x: Math.sin(i * 2.4) * Math.sqrt(i) * 70,
        y: Math.cos(i * 2.4) * Math.sqrt(i) * 70,
      }),
    )
    const map = new Map(pts.map((p) => [p.d.id, p]))
    const lines = pts.flatMap((p) =>
      [...edges.get(p.d.id)!].flatMap((id) =>
        map.has(id) && id > p.d.id ? [{ source: p, target: map.get(id)! }] : [],
      ),
    )
    const sim = forceSimulation<Point>(pts)
      .force('link', forceLink<Point, (typeof lines)[number]>(lines).distance(119).strength(0.42))
      .force('charge', forceManyBody().strength(-870))
      .force('collision', forceCollide(52))
      .force('cx', forceX(0).strength(0.072))
      .force('cy', forceY(0).strength(0.115))
      .force('center', forceCenter(0, 0))
      .stop()
    sim.tick(160)
    const scale = Math.min(
      1.45,
      (width - (width < 460 ? 85 : 140)) / Math.max(1, 2 * Math.max(...pts.map((n) => Math.abs(n.x)))),
      (height - 132) / Math.max(1, 2 * Math.max(...pts.map((n) => Math.abs(n.y)))),
    )
    pts.forEach((n) => {
      n.x *= scale
      n.y = n.y * scale - 28
    })
    return { nodes: pts, links: lines }
  }, [
    width,
    height,
    candidates,
    edges,
    candidates.length > 180 ? current : '',
    candidates.length > 180 ? q : '',
  ])
  const chosen = focus && edges.get(focus.id)
  function zoom(f: number) {
    setView((v) => {
      const k = Math.max(0.45, Math.min(4, v.k * f))
      return { k, x: (v.x * k) / v.k, y: (v.y * k) / v.k }
    })
  }
  function select(id: string) {
    setCurrent(id)
    setQ('')
  }
  return (
    <div className="graph pad">
      <div className="line heading">
        <h1>지식 그래프</h1>
        <small>
          문서 {docs.length}개 · 연결 {[...edges.values()].reduce((s, e) => s + e.size, 0) / 2}개
        </small>
      </div>
      {!!docs.length && (
        <div className="graph-tools">
          <div className="graph-find">
            <label className="searchbox">
              <Search />
              <input
                placeholder="그래프에서 찾기"
                aria-label="그래프에서 찾기"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches[0]) {
                    setView(defaultView)
                    select(matches[0].id)
                  }
                  if (e.key === 'Escape') setQ('')
                }}
              />
              {q && (
                <button className="icon" aria-label="닫기" onClick={() => setQ('')}>
                  <X />
                </button>
              )}
            </label>
            {q && (
              <div className="popover">
                {matches.length ? (
                  matches.slice(0, 10).map((d) => (
                    <button
                      key={d.id}
                      onClick={() => {
                        setView(defaultView)
                        select(d.id)
                      }}
                    >
                      {d.title}
                    </button>
                  ))
                ) : (
                  <p>검색 결과가 없습니다.</p>
                )}
              </div>
            )}
          </div>
          <select
            aria-label="그래프 필터"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setView(defaultView)
              select('')
            }}
          >
            <option value="all">전체 보기</option>
            <option value="wiki">위키 문서</option>
            <option value="raw">원본 자료</option>
            <option value="isolated">연결 없는 문서</option>
          </select>
        </div>
      )}
      <div className="plot" ref={frame}>
        {!!nodes.length ? (
          <>
            <svg
              width="100%"
              height="100%"
              aria-label="문서 연결 그래프"
              onPointerDown={(e) => {
                if (e.target !== e.currentTarget) return
                e.currentTarget.setPointerCapture(e.pointerId)
                start.current = { x: e.clientX - view.x, y: e.clientY - view.y }
              }}
              onPointerMove={(e) => {
                if (start.current)
                  setView({ ...view, x: e.clientX - start.current.x, y: e.clientY - start.current.y })
              }}
              onLostPointerCapture={() => {
                start.current = null
              }}
              onPointerUp={() => {
                start.current = null
              }}
            >
              <g
                transform={
                  'translate(' +
                  (width / 2 + view.x) +
                  ' ' +
                  (height / 2 + view.y) +
                  ') scale(' +
                  view.k +
                  ')'
                }
              >
                {links.map(({ source: a, target: b }) => (
                  <line
                    key={a.d.id + b.d.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    className={current === a.d.id || current === b.d.id ? 'edge active' : 'edge'}
                  />
                ))}
                {nodes.map(({ d, x, y, r }) => {
                  const on = d.id === current,
                    faint = (q && !matches.includes(d)) || (chosen && !on && !chosen.has(d.id))
                  const radius = r * Math.min(1, Math.sqrt(15 / nodes.length))
                  const label =
                    on || nodes.length < 17 || chosen?.has(d.id) || !!(q && matches.includes(d))
                  const limit = width < 460 ? 6 : 11
                  return (
                    <g
                      key={d.id}
                      transform={'translate(' + x + ' ' + y + ')'}
                      className={'point node-' + d.kind + (on ? ' on' : '') + (faint ? ' faint' : '')}
                      role="button"
                      tabIndex={0}
                      aria-label={d.title}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          select(d.id)
                        }
                      }}
                      onClick={() => select(d.id)}
                    >
                      <title>{d.title}</title>
                      <circle r={radius + 6} className="halo" />
                      <circle r={radius} />
                      {label && (
                        <text y={radius + 18} textAnchor="middle">
                          {d.title.length > limit ? d.title.slice(0, limit) + '…' : d.title}
                        </text>
                      )}
                    </g>
                  )
                })}
              </g>
            </svg>
            <div className="legend">
              <i />
              위키 문서
              <i />
              원본 자료
            </div>
            <div className="zoom">
              <button className="icon" aria-label="확대" onClick={() => zoom(1.25)}>
                <Plus />
              </button>
              <button className="icon" aria-label="축소" onClick={() => zoom(0.8)}>
                <Minus />
              </button>
              <button className="icon" aria-label="화면 맞춤" onClick={() => setView(defaultView)}>
                <Maximize />
              </button>
            </div>
          </>
        ) : (
          <div className="empty">
            <Network />
            <h3>{docs.length ? '조건에 맞는 문서가 없습니다' : '연결된 문서를 한눈에 볼 수 있어요'}</h3>
            {!docs.length && (
              <>
                <p>문서 편집에서 출처를 연결하면 여기에 표시됩니다.</p>
                <Example show={example} label={label} />
              </>
            )}
          </div>
        )}
      </div>
      {focus ? (
        <div className="node-info">
          <div className="line">
            <button className="link" onClick={() => open(focus)}>
              {focus.title}
              <ArrowUpRight />
            </button>
            <button className="icon" aria-label="선택 해제" onClick={() => setCurrent('')}>
              <X />
            </button>
          </div>
          <div className="snippet">{snippet(focus, '')}</div>
          <div className="row">
            <GitFork />
            {chosen?.size}개 연결{' '}
            {docs
              .filter((d) => chosen?.has(d.id))
              .map((d) => (
                <button
                  className="pill"
                  key={d.id}
                  onClick={() => {
                    setFilter('all')
                    select(d.id)
                  }}
                >
                  {d.title}
                </button>
              ))}
          </div>
        </div>
      ) : (
        !!nodes.length && (
          <p className="hint">
            점을 선택하면 연결된 문서를 확인할 수 있습니다. 배경을 드래그하면 이동합니다.
            {candidates.length > 180
              ? ' 한 번에 180개까지 표시합니다. 검색으로 다른 문서를 찾으세요.'
              : ''}
          </p>
        )
      )}
    </div>
  )
}
