import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckCheck,
  FolderOpen,
  FilePlus2,
  FileText,
  GripVertical,
  Layers,
  Link2,
  RotateCcw,
  Route,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react'
import { Prose } from './Editor'
import { readFiles } from './core'
import { focusOnOpen, lessons } from './learning'
import './guide.css'

const fileName = '주간 회의.txt'
const time = '금요일 오후 3시'
const memo =
  time +
  '에 테스트 서버를 배포한다. 지수는 목요일까지 결제 취소 기능을 점검한다. 운영 배포일은 미정이다.'
const title = '테스트 서버 배포 계획'
const draft =
  '- **' + time + '** 테스트 배포 [1]\n- 지수는 목요일까지 결제 취소 점검\n- 운영 배포일 미정'
const dragType = 'application/x-gm-wiki-lesson'

const instructions = [
  ['예제 파일을 가져오세요', '아래 회의 메모를 점선 안에 놓거나 ‘예제 파일 가져오기’를 누르세요.'],
  [
    '정리할 내용을 확인하세요',
    '‘자료 정리’는 원본으로 위키 초안을 만드는 AI 스킬입니다. 예시 요청을 읽고 ‘참고 자료 확인’을 누르세요.',
  ],
  [
    '어떤 자료를 보낼까요?',
    '실제로 실행하면 원문이 Codex에 전송되고 계정 사용량에 포함됩니다. 여기서는 예시 답변을 봅니다.',
  ],
  ['원본과 초안을 비교하세요', '첫 문장 옆의 숫자 1을 눌러 배포 시각이 원본과 같은지 확인하세요.'],
  [
    '위키 문서로 저장하세요',
    '제목을 바꿔 보세요. **로 감싼 글은 굵게, [1]은 출처 버튼으로 표시됩니다.',
  ],
  [
    '문서에서 원본을 찾아보세요',
    '아래 ‘주간 회의.txt’를 누르세요. 본문에 인용 번호가 있으면 그 번호로도 원본을 열 수 있습니다.',
  ],
]

type Props = {
  step: number
  jump: (step: number) => void
  guide: () => void
  help: ReactNode
  close: () => void
  bring: () => void
  exampleLabel: string
  example: () => void
}
export function Tutorial({ step, jump, close, guide, help, bring, exampleLabel, example }: Props) {
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState(memo)
  const [showSource, setShowSource] = useState(false)
  const [name, setName] = useState(title)
  const [body, setBody] = useState(draft)
  const heading = useRef<HTMLHeadingElement>(null)
  const excerpt = useRef<HTMLDivElement>(null)
  const done = step === lessons.length
  const valid = !!(name.trim() && body.trim())
  const readingHelp = !!help
  const next = () => jump(step + 1)
  function restart() {
    setError('')
    setName(title)
    setBody(draft)
    setShowSource(false)
    jump(0)
  }
  useLayoutEffect(() => {
    focusOnOpen(heading.current)
    heading.current?.closest('dialog')?.scrollTo(0, 0)
  }, [step, readingHelp])
  useLayoutEffect(() => {
    if (showSource && step === 3 && !readingHelp) {
      excerpt.current?.focus({ preventScroll: true })
      excerpt.current?.parentElement?.scrollIntoView({ block: 'nearest' })
    }
  }, [showSource, step, readingHelp])
  // Only decode our bundled sample. Never accept a real file in practice mode.
  async function takeExample() {
    try {
      const [raw] = await readFiles([new File([memo], fileName, { type: 'text/plain' })])
      setSource(raw.body)
      setError('')
      next()
    } catch {
      setError('예제를 읽지 못했습니다. 창을 닫고 다시 열어 주세요.')
    }
  }
  // The practice state stays in memory while looking up a guide topic.
  if (help) return help
  return (
    <section className="tutorial">
      <div className="help-top">
        <Route />
        <h2>첫 위키 튜토리얼</h2>
        <button className="link" onClick={guide}>
          <BookOpen />
          사용법 가이드
        </button>
        <button className="icon" aria-label="튜토리얼 닫기" onClick={close}>
          <X />
        </button>
      </div>
      <div className="lesson-layout">
        <aside>
          <ol aria-label="튜토리얼 순서">
            {lessons.map((lesson, i) => (
              <li
                key={lesson}
                aria-current={i === step ? 'step' : undefined}
                className={i < step ? 'passed' : ''}
              >
                <span>{i < step ? <Check /> : i + 1}</span>
                {lesson}
              </li>
            ))}
          </ol>
          <small>
            <ShieldCheck />
            연습용 예제만 사용합니다.
            <br />
            외부 전송과 위키 저장이 없습니다.
          </small>
        </aside>
        <div className="lesson-body">
          <div className="lesson-progress">
            <strong>{done ? '실습 완료' : step + 1 + ' / ' + lessons.length + '단계'}</strong>
            <span>예제 실습 · Codex 사용량 없음</span>
          </div>
          <progress
            aria-label="현재 실습 단계"
            max={lessons.length}
            value={Math.min(step + 1, lessons.length)}
          />
          <h3 ref={heading} tabIndex={-1}>
            {done ? '첫 위키 연습을 마쳤습니다' : instructions[step][0]}
          </h3>
          <p>
            {done
              ? '연습 내용은 위키에 저장되지 않습니다.'
              : step === 3 && showSource
                ? '시간이 맞으면 ‘문서로 편집’을 누르세요.'
                : instructions[step][1]}
          </p>
          <div className="lesson-example" key={step}>
            {step === 0 && (
              <>
                <button
                  draggable
                  className="memo-file"
                  onClick={takeExample}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(dragType, fileName)
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onDragEnd={() => setOver(false)}
                >
                  <GripVertical />
                  <FileText />
                  {fileName}
                </button>
                <ArrowDown className="lesson-arrow" aria-hidden="true" />
                <div
                  className={'lesson-drop' + (over ? ' over' : '')}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setOver(e.dataTransfer.types.includes(dragType))
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    setOver(false)
                    if (!e.dataTransfer.files.length && e.dataTransfer.getData(dragType) === fileName)
                      takeExample()
                    else
                      setError(
                        '여기서는 위에 있는 예제 파일만 사용합니다. 내 파일은 홈에서 가져오세요.',
                      )
                  }}
                >
                  <span>여기에 예제 파일 놓기</span>
                  <button className="primary practice-action" onClick={takeExample}>
                    <Upload />
                    예제 파일 가져오기
                  </button>
                </div>
                {error && (
                  <div role="alert" className="error">
                    {error}
                  </div>
                )}
                <small>
                  홈 화면에 PDF·Excel·Word 파일을 놓으면 위키 문서와 원본 텍스트가 함께 만들어집니다.
                </small>
              </>
            )}
            {step === 1 && (
              <>
                <div className="row">
                  <Layers />
                  <b>자료 정리</b>
                </div>
                <div className="chosen">
                  <FileText />
                  {fileName}
                </div>
                <div className="composer">
                  <p>결정 사항과 담당자, 기한을 정리하고 아직 정하지 않은 내용도 알려 줘.</p>
                  <div className="line">
                    <small>새 문서로 작성</small>
                    <button className="primary practice-action" onClick={next}>
                      참고 자료 확인 <ArrowUp />
                    </button>
                  </div>
                </div>
                <small>아직 아무 자료도 전송하지 않았습니다.</small>
              </>
            )}
            {step === 2 && (
              <>
                <details open>
                  <summary>{fileName}</summary>
                  <p>{source}</p>
                </details>
                <div className="row end">
                  <button className="primary practice-action" onClick={next}>
                    Codex 실행 연습 <ArrowRight />
                  </button>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <b>{title}</b>
                <Prose body={draft} total={1} cite={() => setShowSource(!showSource)} />
                {showSource && (
                  <div className="memo-source" ref={excerpt} tabIndex={-1}>
                    <b>[1] {fileName}</b>
                    <p>
                      <mark>{time}</mark>
                      {source.slice(time.length)}
                    </p>
                  </div>
                )}
                <div className="row end">
                  <button className="primary practice-action" onClick={next}>
                    <FilePlus2 />
                    문서로 편집
                  </button>
                </div>
              </>
            )}
            {step === 4 && (
              <form
                className="lesson-editor"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (valid) next()
                }}
                onKeyDown={(e) => {
                  if (
                    !e.nativeEvent.isComposing &&
                    (e.metaKey || e.ctrlKey) &&
                    e.key.toLowerCase() === 's'
                  ) {
                    e.preventDefault()
                    if (valid && !e.repeat) next()
                  }
                }}
              >
                <label>
                  문서 제목
                  <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  문서 본문
                  <textarea
                    value={body}
                    maxLength={2000}
                    rows={4}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <div className="line">
                  <small>{valid ? '창을 닫으면 단계만 기억해요.' : '제목과 본문을 입력하세요.'}</small>
                  <button className="primary practice-action" type="submit" disabled={!valid}>
                    <Check />
                    저장
                  </button>
                </div>
              </form>
            )}
            {step === 5 && (
              <>
                <b>{name}</b>
                <Prose body={body} cite={next} total={1} />
                <small>연결 문서 및 출처 · 1</small>
                <button className="outline practice-action" onClick={next}>
                  <Link2 />
                  {fileName}
                </button>
              </>
            )}
            {done && (
              <>
                <div className="memo-source">
                  <b>
                    <CheckCheck />
                    원본 확인 완료 · {fileName}
                  </b>
                  <p>{source}</p>
                </div>
                <p>
                  PDF·Excel·Word는 위키 문서로, 메모는 원본으로 저장됩니다. AI로 정리하려면 Codex에
                  로그인하세요.
                </p>
                <div className="row end">
                  <button className="outline" onClick={close}>
                    연습 마치기
                  </button>
                  <button className="primary" onClick={bring}>
                    <Upload />내 자료 가져오기
                  </button>
                </div>
                <button className="link lesson-sample" onClick={example}>
                  <FolderOpen />
                  {exampleLabel}
                </button>
              </>
            )}
          </div>
          <div className="lesson-bottom">
            {step > 0 && !done && (
              <button className="link" onClick={() => jump(step - 1)}>
                <ArrowLeft />
                이전 단계
              </button>
            )}
            {step > 0 && (
              <button className="quiet" onClick={restart}>
                <RotateCcw />
                처음부터
              </button>
            )}
            {!done && (
              <button className="quiet" onClick={close}>
                나중에 계속
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
