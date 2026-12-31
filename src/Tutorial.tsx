import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckCheck,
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
import { lessons } from './learning'
import './guide.css'

const fileName = '주간 회의.txt'
const memo =
  '금요일 오후 3시에 테스트 서버를 배포하기로 했다. 지수가 목요일까지 결제 취소 기능을 점검한다. 운영 배포일은 아직 정하지 않았다.'
const title = '테스트 서버 배포 계획'
const draft =
  '- 테스트 배포는 **금요일 오후 3시**입니다. [1]\n- 지수가 목요일까지 결제 취소 기능을 점검합니다.\n- 운영 배포일은 미정입니다.'
const dragType = 'application/x-gm-wiki-lesson'

const instructions = [
  ['예제 파일을 가져오세요', '회의 메모를 점선 안으로 끌어 놓으세요. 버튼을 눌러도 됩니다.'],
  [
    '정리할 내용을 확인하세요',
    '텍스트를 가져오면 원본이 보관되고 AI 도우미에 첨부됩니다. 요청을 읽고 화살표를 눌러 보세요.',
  ],
  [
    '어떤 자료를 보낼까요?',
    '아래 원문을 확인하세요. 실제 앱에서 ‘Codex 실행’을 누르면 표시된 자료가 전송되고 계정 사용량이 적용됩니다.',
  ],
  [
    '원본과 초안을 비교하세요',
    '인용 번호를 누르면 근거가 보입니다. 배포 시간이 맞는지 확인한 뒤 초안을 편집기로 옮기세요.',
  ],
  ['위키 문서로 저장하세요', '제목이나 내용을 바꿔 보세요. 여기서는 연습 화면에만 반영됩니다.'],
  [
    '문서에서 원본을 찾아보세요',
    '본문의 인용 번호나 아래에 연결된 파일 이름을 누르면 원본을 다시 읽을 수 있습니다.',
  ],
]

type Props = {
  step: number
  jump: (step: number) => void
  guide: () => void
  close: () => void
  bring: () => void
}
export function Tutorial({ step, jump, close, guide, bring }: Props) {
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState(memo)
  const [showSource, setShowSource] = useState(false)
  const [name, setName] = useState(title)
  const [body, setBody] = useState(draft)
  const heading = useRef<HTMLHeadingElement>(null)
  const done = step === lessons.length
  const next = () => jump(step + 1)
  function restart() {
    setName(title)
    setBody(draft)
    setShowSource(false)
    jump(0)
  }
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('dialog')?.scrollTo(0, 0)
  }, [step])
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
          <progress aria-label="실습 진행률" max={lessons.length} value={step} />
          <h3 ref={heading} tabIndex={-1}>
            {done ? '첫 위키 연습을 마쳤습니다' : instructions[step][0]}
          </h3>
          <p>
            {done
              ? '원본에는 회의 기록이 남고, 위키 문서에는 편집한 내용이 남습니다. 실제 위키에서도 이 둘을 연결해 두면 언제든 근거를 확인할 수 있어요.'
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
                <small>여기까지는 자료가 이 PC 안에만 있습니다.</small>
              </>
            )}
            {step === 2 && (
              <>
                <b>보낼 자료를 확인하세요</b>
                <details open>
                  <summary>{fileName}</summary>
                  <p>{source}</p>
                </details>
                <div className="row end">
                  <button className="primary practice-action" onClick={next}>
                    Codex 실행 연습 <ArrowRight />
                  </button>
                </div>
                <small>이번에는 준비된 예시 답변을 보여 드립니다.</small>
              </>
            )}
            {step === 3 && (
              <>
                <b>{title}</b>
                <Prose body={draft} total={1} cite={() => setShowSource(!showSource)} />
                {showSource && (
                  <div className="memo-source">
                    <b>[1] {fileName}</b>
                    <p>{source}</p>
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
              <>
                <label>
                  문서 제목
                  <input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  문서 본문
                  <textarea
                    value={body}
                    maxLength={2000}
                    rows={5}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <div className="line">
                  <small>
                    {name.trim() && body.trim()
                      ? '창을 닫으면 진행한 단계만 기억합니다.'
                      : '제목과 본문을 입력하세요.'}
                  </small>
                  <button
                    className="primary practice-action"
                    onClick={next}
                    disabled={!name.trim() || !body.trim()}
                  >
                    <Check />
                    저장
                  </button>
                </div>
              </>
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
                  이제 내 자료로 시작해 보세요. PDF·Excel·Word는 파일을 놓으면 바로 정리되고, 메모는
                  텍스트로 입력할 수 있습니다.
                </p>
                <div className="row end">
                  <button className="outline" onClick={close}>
                    연습 마치기
                  </button>
                  <button className="primary" onClick={bring}>
                    <Upload />내 자료 가져오기
                  </button>
                </div>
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
