import { useEffect, useRef, useState } from 'react'
import { preferences } from './preferences'

const storageKey = 'gm-llm-wiki.panel-width'
export function PanelHandle() {
  const [width, setWidth] = useState(Number(preferences.read(storageKey)) || 0)
  const ref = useRef<HTMLDivElement>(null)
  const [actual, setActual] = useState(320)
  useEffect(() => {
    const panel = ref.current!.parentElement!
    const observer = new ResizeObserver(() => setActual(panel.offsetWidth))
    observer.observe(panel)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const el = ref.current!.parentElement!
    if (width) el.style.setProperty('--preferred-width', width + 'px')
    else el.style.removeProperty('--preferred-width')
    preferences.write(storageKey, String(width))
  }, [width])
  function change(next: number) {
    setWidth(Math.max(299, Math.min(Math.round(next), 560)))
  }
  return (
    <div
      className="handle"
      ref={ref}
      role="separator"
      tabIndex={0}
      aria-label="AI 패널 너비"
      aria-orientation="vertical"
      aria-valuenow={actual}
      aria-valuemin={299}
      aria-valuemax={560}
      title="드래그로 너비 조절 · 두 번 클릭으로 초기화"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        e.preventDefault()
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) change(window.innerWidth - e.clientX)
      }}
      onDoubleClick={() => setWidth(0)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          change(actual + (e.key === 'ArrowLeft' ? 24 : -24))
        }
        if (e.key === 'Home') setWidth(0)
      }}
    />
  )
}
