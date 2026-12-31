import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Route, X } from 'lucide-react'
import { focusOnOpen, tutorialLabel } from './learning'
import './tour.css'

// The active controls stay mounted under the dialog. Point at the visible
// desktop or compact version without clicking it or switching workspaces.
const stops = [
  [
    'space',
    '워크스페이스 선택',
    '여기서 현재 위키를 확인하거나 다른 위키로 바꿉니다. 개인 자료와 업무 자료를 나눠 보관하세요.',
  ],
  [
    'import',
    '자료 가져오기',
    'PDF·Excel·Word 파일을 선택하거나 메모를 붙여넣을 수 있습니다. 홈에 파일을 바로 끌어 놓아도 됩니다.',
  ],
  [
    'create',
    '새 문서 작성',
    '새 문서를 열어 업무 일지나 회의 내용을 기록할 수 있습니다. 제목과 본문을 적고 저장하면 위키 문서에 추가됩니다.',
  ],
  [
    'search',
    '검색과 빠른 실행',
    '제목, 태그, 본문에 있는 단어로 문서를 찾으세요. ⌘/Ctrl + K를 눌러도 열립니다.',
  ],
  [
    'ai',
    'AI 도우미',
    '자료를 요약하거나 내 위키에 질문할 수 있습니다. 실제 요청 전에는 참고 자료를 확인하세요.',
  ],
]

type Props = { step: number; start: () => void; close: () => void }

export function ScreenTour({ step, start, close }: Props) {
  const [index, setIndex] = useState(0)
  const ring = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLElement>(null)
  const [target, title, text] = stops[index]
  useLayoutEffect(() => {
    const side = document.querySelector<HTMLElement>('.side')!
    const original = side.scrollTop
    side.scrollTop = 0
    return () => {
      side.scrollTop = original
    }
  }, [])
  useLayoutEffect(() => {
    const panel = card.current!
    const outline = ring.current!
    const root = panel.closest('dialog')!
    const controls = Array.from(document.querySelectorAll<HTMLElement>('[data-tour="' + target + '"]'))
    function position() {
      const control = controls.find((el) => el.getClientRects().length)
      const rect = control?.getBoundingClientRect()
      const width = root.clientWidth
      const height = root.clientHeight
      const x = rect ? rect.left + rect.width / 2 : width / 2
      const y = rect ? rect.bottom + 20 : 20
      outline.hidden = !rect
      if (rect)
        Object.assign(outline.style, {
          left: rect.left - 4 + 'px',
          top: rect.top - 4 + 'px',
          width: rect.width + 8 + 'px',
          height: rect.height + 8 + 'px',
        })
      const left = Math.max(12, Math.min(x - panel.offsetWidth / 2, width - panel.offsetWidth - 12))
      Object.assign(panel.style, {
        left: left + 'px',
        top: y + 'px',
        maxHeight: Math.max(105, height - y - 12) + 'px',
      })
      panel.style.setProperty('--tip', Math.max(18, Math.min(panel.offsetWidth - 18, x - left)) + 'px')
      panel.classList.toggle('tour-menu', control?.classList.contains('menubutton') ?? false)
    }
    position()
    const observer = new ResizeObserver(position)
    for (const element of [root, ...controls]) observer.observe(element)
    panel.querySelector('.tour-copy')?.scrollTo(0, 0)
    focusOnOpen(panel.querySelector('h2'))
    return () => observer.disconnect()
  }, [target])
  const last = index === stops.length - 1
  const advance = () => (last ? close() : setIndex(index + 1))
  return (
    <>
      <button
        ref={ring}
        className="tour-ring"
        tabIndex={-1}
        aria-label={last ? '강조된 위치에서 둘러보기 마치기' : '다음 위치 보기'}
        title={last ? '둘러보기 마치기' : '다음 위치 보기'}
        onClick={advance}
      />
      <section
        className="tour-card"
        ref={card}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' && !last) setIndex(index + 1)
          if (e.key === 'ArrowLeft' && index) setIndex(index - 1)
        }}
      >
        <div className="tour-copy">
          <div className="line">
            <strong>
              화면 둘러보기 · {index + 1} / {stops.length}
            </strong>
            <button className="icon" aria-label="둘러보기 닫기" onClick={close}>
              <X />
            </button>
          </div>
          <h2 tabIndex={-1} aria-describedby="tour-instruction">
            {title}
          </h2>
          <p id="tour-instruction">
            {target === 'space' && <span>왼쪽 위 메뉴 안에 있습니다. </span>}
            {text}
          </p>
          <div className="line">
            <button disabled={!index} className="quiet" onClick={() => setIndex(index - 1)}>
              <ArrowLeft />
              이전
            </button>
            <button className={last ? 'quiet' : 'primary'} onClick={advance}>
              {last ? (
                <>
                  둘러보기 마치기
                  <Check />
                </>
              ) : (
                <>
                  다음
                  <ArrowRight />
                </>
              )}
            </button>
          </div>
          {last && (
            <button className="primary tour-start" onClick={start}>
              <Route /> {tutorialLabel(step)} <ArrowRight />
            </button>
          )}
        </div>
      </section>
    </>
  )
}
