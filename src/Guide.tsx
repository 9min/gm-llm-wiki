import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CircleHelp,
  Files,
  FolderOpen,
  HardDriveDownload,
  Layers,
  MessagesSquare,
  PenLine,
  Route,
  Search,
  Settings2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react'
import { focusOnOpen, lessons, tutorialLabel } from './learning'
import { SearchText } from './SearchText'
import approvalNote from '../examples/04_모래픽_최종승인.txt?raw'
import type { Page } from './core'
import './guide.css'

const MoraeFiles = lazy(() => import('./MoraeFiles'))
type Action = 'example' | 'morae' | 'import' | 'new' | 'agent' | 'search' | 'workspace' | 'settings'
type Topic = {
  id: string
  label: string
  icon: LucideIcon
  title: string
  steps: string[]
  tip: string
  action: Action
  keywords?: string
}

const topics: Topic[] = [
  {
    id: 'start',
    label: '처음 시작하기',
    icon: BookOpen,
    title: '어디서부터 시작하면 될까요?',
    steps: [
      '왼쪽 위에서 자료를 모을 워크스페이스를 확인하세요. 처음에는 ‘개인 위키’가 열립니다.',
      '이미 가진 파일은 홈에 끌어 놓고, 직접 쓸 때는 ‘새 문서’를 누르세요. 회의록처럼 자주 쓰는 형식은 홈의 템플릿으로 시작해도 됩니다.',
      '원본 자료에는 가져온 텍스트가 남습니다. 위키 문서는 내 말로 다듬고 다른 자료와 연결할 수 있는 글입니다.',
      '가져온 자료의 내용을 찾으려면 검색을 열거나 AI 도우미의 ‘위키에 질문’을 사용하세요.',
    ],
    tip: '튜토리얼은 저장 없이 연습합니다. 예제 위키를 만들면 별도 공간에 가상의 개발팀 문서 5개와 원본 3개가 저장됩니다.',
    action: 'example',
    keywords: '초보 입문 사용법 시작하기 연습 예시',
  },
  {
    id: 'import',
    label: '파일과 메모 가져오기',
    icon: Upload,
    title: '파일을 위키로 만드는 방법',
    steps: [
      '홈에 PDF·Excel·Word 파일을 끌어 놓거나 ‘파일 선택’을 누르세요. 한 번에 30개, 문서 파일당 25 MB까지 가능합니다.',
      '결과에서 ‘문서 열기’를 누르세요. 페이지, 시트, 단락 순서로 정리된 위키와 추출한 원본 텍스트가 함께 저장됩니다.',
      'MD·TXT·CSV·JSON·LOG는 1 MB 이하의 UTF-8 텍스트를 사용하세요. 메모는 ‘텍스트 입력’에서 붙여넣고 ‘원본 저장 후 정리’를 누르세요.',
      '텍스트는 원본으로 보관됩니다. 원본을 열고 ‘자료 정리’를 선택하면 Codex 로그인 후 AI로 초안을 만들 수 있습니다.',
    ],
    tip: '원본 파일은 따로 보관하세요. 파일명과 추출한 내용이 같으면 이미 연결된 위키를 유지합니다.',
    action: 'import',
    keywords: '업로드 드롭 드래그 엑셀 워드 doc docx xlsx xls xlsm 붙여넣기 추가',
  },
  {
    id: 'morae',
    label: '업무 파일로 실습하기',
    icon: HardDriveDownload,
    title: '모래픽은 예정대로 출시할 수 있을까요?',
    steps: [
      '위 세 파일을 내려받고 가이드를 닫으세요. 왼쪽 위에서 연습용 워크스페이스를 새로 만들고 홈에 파일을 함께 끌어 놓으세요.',
      '‘원본 3개로 질문’을 누르고 “1월 13일 저녁 기준으로 오픈해도 될까? 남은 작업과 담당자, 기한을 알려줘.”라고 입력하세요.',
      '‘참고 자료 확인’에서 세 파일을 확인하고 ‘Codex 실행’을 누르세요. 인용 번호를 눌러 변경 회의록의 일정과 Excel의 작업 상태를 확인하세요.',
      '‘문서로 편집’에서 답변을 검토하고 저장하세요. 예산만 물을 때는 ‘자료 선택 변경’에서 Excel만 남겨 보세요.',
    ],
    tip: '직접 실행하면 Codex 사용량이 적용됩니다. 모래픽 예제 위키에는 가상의 원본 3개와 위키 문서 3개, 실제 Codex 답변 3개가 담겨 있습니다. 별도 공간에서 로그인 없이 살펴볼 수 있습니다.',
    action: 'morae',
    keywords: '모래픽 출시 계획 예산 변경 회의록 준비 현황 PDF Word Excel 예제 다운로드',
  },
  {
    id: 'updates',
    label: '새 자료 자동 반영',
    icon: Layers,
    title: '새 결정이 들어오면 기존 문서도 바뀌나요?',
    steps: [
      '모래픽 예제 위키에서 연습해 보세요. 위 파일을 내려받고 아래 버튼으로 예제 위키를 연 뒤, 홈에 최종 승인 파일을 놓으세요.',
      '원본 위쪽의 ‘기존 문서 2개에 자동 반영’에서 시범 오픈 변경 이력 문서를 열어 보세요. MP-72와 MP-73이 일치해 승인 기록이 기존 본문 위에 추가됐습니다.',
      '‘원본 보기’로 근거를 확인하세요. 잘못 연결되었다면 ‘반영 취소’로 그 문서의 발췌와 자동 연결만 제거할 수 있습니다.',
      '‘본문에 통합 검토’로 기존 문서와 새 자료를 함께 정리할 수 있습니다. Codex를 실행하려면 보낼 자료를 확인한 뒤 직접 실행하고 수정안을 검토해 저장하세요.',
    ],
    tip: '기본 자동 반영은 이 PC에서만 처리합니다. 관련성이 높은 기존 문서를 자료당 최대 5개까지 연결합니다. 워크스페이스별로 ‘설정 및 백업 → 문서 자동 정리’에서 끌 수 있습니다.',
    action: 'morae',
    keywords: '자동 연결 최신화 변경 사항 업데이트 동기화 보완 통합 취소 되돌리기 모래픽',
  },
  {
    id: 'edit',
    label: '문서 작성과 편집',
    icon: PenLine,
    title: '나중에 다시 찾기 쉽게 쓰려면',
    steps: [
      '상단 ‘새 문서’를 누르거나 읽는 문서에서 ‘편집’을 선택하세요. 제목에 프로젝트 이름과 업무를 함께 적어 보세요.',
      '태그는 쉼표로 구분하세요. 본문에 ‘## 결정 사항’은 제목으로, ‘**금요일**’은 굵게 표시됩니다. ‘분할’에서 결과를 미리 보세요.',
      '아래의 ‘연결 문서 및 출처’를 펼쳐 참고한 문서를 찾아 선택하세요.',
      '‘저장’이나 ⌘/Ctrl + S로 위키에 반영하세요. 이 탭의 임시 저장은 탭을 닫으면 사라질 수 있습니다.',
    ],
    tip: '다른 창에서 같은 문서를 고쳤다면 두 버전을 비교하세요. ‘내 편집본을 사본으로 저장’을 누르면 두 문서를 모두 남길 수 있습니다.',
    action: 'new',
    keywords: '수정 작성하기 초안 복구 충돌 마크다운 markdown 즐겨찾기 단축키',
  },
  {
    id: 'organize',
    label: 'AI로 자료 정리',
    icon: Layers,
    title: '원본을 위키 문서로 정리하려면',
    steps: [
      '‘원본 자료’에서 파일을 열고 ‘자료 정리’를 누르세요. 회의록에서 담당자와 할 일을 뽑을 때는 ‘회의록 정리’를 선택하세요.',
      'AI 도우미에서 ‘참고 자료’를 열어 필요한 파일만 고르세요. ‘저장 방식’에서 새 문서나 보완할 기존 문서를 선택합니다.',
      '요청을 적고 위쪽 화살표로 ‘참고 자료 확인’을 여세요. 파일명을 눌러 보낼 부분을 읽은 뒤 ‘Codex 실행’을 누르세요.',
      '답변의 인용 번호를 눌러 출처와 대조한 뒤 ‘문서로 편집’ → ‘저장’을 누르세요. 기존 문서 보완은 ‘원문과 변경점 비교’ → ‘수정안 검토’로 확인합니다.',
    ],
    tip: 'AI 도우미의 초안은 직접 저장합니다. PDF·Excel·Word 파일에 별도로 켜 둔 Codex 자동 요약은 해당 위키에 바로 저장됩니다.',
    action: 'agent',
    keywords: '인공지능 스킬 요약 병합 회의 메모',
  },
  {
    id: 'ask',
    label: '위키에 질문하기',
    icon: MessagesSquare,
    title: '내 자료에 근거해 답을 찾으려면',
    steps: [
      '오른쪽 AI 도우미에서 ‘위키에 질문’을 누르세요. 패널이 닫혀 있으면 상단의 별 모양 버튼으로 엽니다.',
      '“시험 배포는 언제고 누가 담당해?”처럼 고유한 단어를 넣어 질문하세요. 현재 위키에서 자료를 찾거나 직접 첨부할 수 있습니다.',
      '‘참고 자료 확인’에서 보낼 내용을 검토하세요. ‘자료 선택 변경’으로 범위를 조정한 뒤 다시 확인할 수 있습니다.',
      '‘Codex 실행’을 누르고 답변의 인용 번호로 원문과 대조하세요. ‘답변으로’를 누르면 읽던 곳으로 돌아갑니다.',
      '정보가 서로 다르면 ‘지식 점검’, 새 팀에서 더 알아볼 일을 찾을 때는 ‘온보딩 점검’을 사용하세요.',
    ],
    tip: '원하는 자료가 검색되지 않으면 질문 표현을 바꾸거나 문서를 직접 첨부하세요. 직접 선택은 최대 12개이며 보완할 문서를 포함해 총 60,000자까지입니다.',
    action: 'agent',
    keywords: '스킬 챗봇 출처 질의 문답',
  },
  {
    id: 'find',
    label: '검색과 지식 그래프',
    icon: Search,
    title: '자료를 찾고 연결을 따라가려면',
    steps: [
      '검색 버튼이나 ⌘/Ctrl + K로 빠른 검색을 여세요. 제목, 태그, 본문에서 단어를 찾습니다. 방향키로 고른 뒤 Enter를 누르세요.',
      '문서에서 별을 누르면 ‘즐겨찾기’에 모입니다. ‘목록’ 버튼으로 돌아가도 검색어와 정렬이 유지됩니다.',
      '문서 아래 ‘연결 문서 및 출처’에서 원본을 여세요. 원본에서는 ‘이 문서를 참조하는 문서’로 돌아올 수 있습니다.',
      '‘지식 그래프’에서 점을 선택하면 연결된 문서가 강조됩니다. 아래에 나온 제목을 누르면 본문이 열립니다.',
    ],
    tip: '현재 워크스페이스만 검색합니다. 다른 공간에 보관한 문서나 휴지통으로 옮긴 문서는 결과에서 찾을 수 없습니다.',
    action: 'search',
    keywords: '단축키 이동 링크 관계 즐겨찾기',
  },
  {
    id: 'space',
    label: '워크스페이스 관리',
    icon: FolderOpen,
    title: '개인 자료와 업무 자료를 나누려면',
    steps: [
      '왼쪽 위 워크스페이스 이름을 누르세요. 화면이 좁으면 먼저 왼쪽 위 메뉴 버튼을 누릅니다.',
      '‘새 워크스페이스’를 고르고 이름을 입력한 뒤 ‘만들기’를 누르세요.',
      '자료를 넣기 전에는 왼쪽 위 이름과 자동 요약 설정을 확인하세요. 각 공간의 문서, 검색과 AI 참고 범위가 분리됩니다.',
      '기존 공간으로 돌아갈 때는 작성 중인 글을 저장한 뒤 목록에서 이전 이름을 선택하세요.',
    ],
    tip: '워크스페이스는 이 PC에서 자료를 분류하는 공간입니다. 여러 사람의 접근 권한을 관리하거나 다른 PC와 동기화하는 기능은 없습니다.',
    action: 'workspace',
    keywords: '팀 회사 개인 분리 전환 이동 변경 협업 공유',
  },
  {
    id: 'backup',
    label: '백업과 복원',
    icon: HardDriveDownload,
    title: '문서를 복구하거나 다른 PC로 옮기려면',
    steps: [
      '실수로 지운 글은 ‘휴지통’에서 문서를 열고 ‘복원’을 누르세요.',
      '이사하기 전에는 편집한 글을 저장하고 ‘설정 및 백업’에서 현재 또는 모든 워크스페이스를 고른 다음 ‘백업 다운로드’를 누르세요.',
      '새 PC에서 앱을 설치하고 ‘설정 및 백업’ → ‘백업 파일 선택’으로 받은 JSON을 여세요. 복원하면 별도의 워크스페이스가 생깁니다.',
      '문서와 연결을 확인하고 필요한 경우 Codex에 다시 로그인하세요. GitHub에서 앱만 받으면 위키 내용은 따라오지 않습니다.',
    ],
    tip: '백업은 휴지통과 추출한 텍스트까지 포함한 평문입니다. 안전하게 보관하고 원래의 PDF·Office 파일도 따로 옮기세요.',
    action: 'settings',
    keywords: '삭제 되돌리기 이전 이관 내보내기 다운로드 복구',
  },
  {
    id: 'connect',
    label: 'Codex 연결과 자동 요약',
    icon: Settings2,
    title: '언제 내 자료가 전송되나요?',
    steps: [
      '기본값은 이 PC에서만 정리입니다. 로그인 없이 파일 가져오기, 편집, 검색, 백업을 할 수 있습니다.',
      'AI를 쓰려면 프로젝트 폴더에서 터미널을 열고 npm run login을 실행하세요. 로그인 후 ‘설정 및 백업’에서 ‘로그인 다시 확인’을 누릅니다.',
      '한 번만 요약하려면 파일을 가져온 결과에서 ‘Codex 요약 추가’를 누르세요. AI 도우미는 ‘Codex 실행’을 눌러야 전송합니다.',
      '‘문서 자동 정리’에서 자동 요약을 켜면 새 PDF·Excel·Word의 파일명과 추출한 본문이 별도 확인 없이 Codex로 전송됩니다. 파일당 최대 5건이 계정 사용량에 포함됩니다.',
    ],
    tip: '자동 요약은 브라우저와 워크스페이스별로 적용됩니다. 기밀이나 개인정보가 있다면 파일을 놓기 전에 이 설정을 꺼 주세요.',
    action: 'settings',
    keywords: '인증 비용 계정 개인정보 기밀 보안 과금 로그인 실패 연결 안됨',
  },
  {
    id: 'trouble',
    label: '파일 가져오기 문제 해결',
    icon: Files,
    title: '파일을 읽지 못했을 때',
    steps: [
      '결과 창에서 각 파일의 오류를 확인하세요. 암호가 있으면 해제한 복사본을 사용하고, 파일이 크면 나누어 주세요. 추출한 텍스트는 문서당 1 MB까지입니다.',
      'PDF는 파일당 500쪽까지입니다. 본문이 없는 쪽은 최대 20쪽까지 한글·영어 문자 인식(OCR)을 시도합니다. 스캔한 숫자와 이름은 원본과 비교하세요.',
      'Excel은 숨겨진 시트·행·열을 제외합니다. 계산값이 빠졌으면 Excel에서 재계산하고 저장하세요. 큰 표의 전체 값은 연결된 원본에서 확인합니다.',
      'Codex 요약이 중지되거나 실패해도 먼저 만든 위키는 남습니다. 연결을 확인하고 결과 창에서 ‘Codex 요약 추가’를 다시 누르세요.',
    ],
    tip: '실제 업무 파일을 넣기 전에 튜토리얼의 예제 메모로 가져오기와 출처 확인을 연습할 수 있습니다.',
    action: 'import',
    keywords: '에러 크기 한도 빈 손상 엑셀 워드 PDF 업로드 비밀번호',
  },
]

function recommended(page: Page, raw: boolean, hasWiki: boolean) {
  if (page === 'edit') return 'edit'
  if (page === 'graph' || page === 'stars') return 'find'
  if (page === 'settings' || page === 'trash') return 'backup'
  if (page === 'raw' || (page === 'read' && raw)) return 'organize'
  if (page === 'wiki' || page === 'read' || hasWiki) return 'ask'
  return raw ? 'organize' : 'start'
}

// Within practice, help explains the current task without leaving the exercise.
const practiceTips = [
  [
    'import',
    '‘주간 회의.txt’는 화면에 준비된 예제입니다. 파일을 찾을 필요 없이 ‘예제 파일 가져오기’를 누르세요.',
  ],
  [
    'organize',
    '이번 요청은 미리 작성되어 있습니다. ‘참고 자료 확인’을 누르면 전송 전에 원문을 볼 수 있습니다.',
  ],
  ['connect', '‘Codex 실행 연습’을 눌러도 자료가 전송되지 않습니다. 로그인 없이 계속하세요.'],
  [
    'organize',
    '첫 항목의 숫자 1을 누르면 회의 메모가 펼쳐집니다. 배포 시각을 비교하고 ‘문서로 편집’을 누르세요.',
  ],
  [
    'edit',
    '제목을 ‘이번 주 배포 일정’으로 바꿔 보세요. 본문의 [1]을 남겨 두면 저장 후 원본을 열 수 있습니다.',
  ],
  [
    'find',
    '인용 번호를 지웠어도 ‘연결 문서 및 출처’ 아래의 파일 이름을 누르면 연습을 마칠 수 있습니다.',
  ],
  ['start', '내 자료가 아직 없다면 ‘예제 위키 만들기’를 선택해 가상의 팀 문서를 둘러보세요.'],
]
type Props = { step: number; close: () => void } & (
  | { inTutorial: true }
  | {
      inTutorial?: false
      page: Page
      raw: boolean
      hasWiki: boolean
      start: () => void
      tour: () => void
      actions: Record<Action, [string, () => void]>
    }
)

export function Guide(props: Props) {
  const { inTutorial, step, close } = props
  const initial = inTutorial ? practiceTips[step][0] : recommended(props.page, props.raw, props.hasWiki)
  const [selected, pick] = useState(initial)
  const [q, setQ] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    focusOnOpen(matchMedia('(pointer: fine)').matches ? field.current : heading.current)
  }, [])
  const terms = q.trim().normalize().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (text: string) => {
    const folded = text.toLowerCase().replace(/\s/g, '')
    return terms.every((word) => folded.includes(word))
  }
  const hits = topics.filter((t) =>
    matches([t.label, t.title, t.keywords, t.tip, ...t.steps].join(' ')),
  )
  if (terms.length) hits.sort((a, b) => Number(matches(b.label)) - Number(matches(a.label)))
  const topic = hits.find((t) => t.id === selected) ?? hits[0]
  const practiceHint = inTutorial && initial === topic?.id && !terms.length
  const caption = practiceHint
    ? lessons[step]
      ? step + 1 + '단계 · ' + lessons[step]
      : '실습 완료'
    : '현재 화면에 맞는 사용법'
  const clear = () => {
    setQ('')
    pick(initial)
    field.current?.focus()
  }
  const highlight = (text: string) => <SearchText text={text} terms={terms} />
  return (
    <section className="guide">
      <div className="help-top">
        <CircleHelp />
        <h2 ref={heading} tabIndex={-1}>
          사용법 가이드
        </h2>
        <button className="link" onClick={inTutorial ? close : props.start}>
          {inTutorial ? <ArrowLeft /> : <Route />}
          {inTutorial ? '실습으로 돌아가기' : tutorialLabel(step)}
        </button>
        <button className="icon" aria-label="가이드 닫기" onClick={close}>
          <X />
        </button>
      </div>
      <div className="guide-layout">
        <div className="guide-index">
          <div className="searchbox">
            <Search />
            <input
              ref={field}
              type="text"
              aria-label="사용법 검색"
              maxLength={120}
              placeholder="사용법 검색"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                pick(e.target.value.trim() ? '' : initial)
              }}
            />
            {q && (
              <button className="icon" aria-label="사용법 검색 지우기" onClick={clear}>
                <X />
              </button>
            )}
          </div>
          <nav aria-label="사용법 주제">
            {hits.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                aria-current={topic?.id === id ? 'true' : undefined}
                onClick={() => pick(id)}
              >
                <Icon />
                <span>{highlight(label)}</span>
              </button>
            ))}
          </nav>
          {topic && (
            <select
              aria-label="사용법 주제 선택"
              value={topic.id}
              onChange={(e) => pick(e.target.value)}
            >
              {hits.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
        </div>
        {topic ? (
          <article key={topic.id} className="guide-article">
            <div className="line guide-caption">
              <span role="status">
                {terms.length
                  ? '검색 결과 ' + hits.length + '개'
                  : initial === topic.id
                    ? caption
                    : topic.label}
              </span>
              {!inTutorial && (
                <button className="link" onClick={props.tour}>
                  화면 둘러보기 <ArrowRight />
                </button>
              )}
            </div>
            {practiceHint && <p className="practice-hint">{practiceTips[step][1]}</p>}
            <h3>{highlight(topic.title)}</h3>
            {topic.id === 'updates' && (
              <div className="example-files">
                <a
                  download="04_모래픽_최종승인.txt"
                  href={'data:text/plain;charset=utf-8,' + encodeURIComponent(approvalNote)}
                >
                  <HardDriveDownload />
                  모래픽 최종 승인 · TXT
                </a>
              </div>
            )}
            {topic.id === 'morae' && (
              <Suspense fallback={<p>예제 파일을 준비하고 있습니다.</p>}>
                <MoraeFiles />
              </Suspense>
            )}
            <ol>
              {topic.steps.map((line) => (
                <li key={line}>{highlight(line)}</li>
              ))}
            </ol>
            <div className="guide-tip">
              <BookOpen />
              <span>{highlight(topic.tip)}</span>
            </div>
            {!inTutorial && (
              <button className="outline" onClick={props.actions[topic.action][1]}>
                {props.actions[topic.action][0]}
                <ArrowRight />
              </button>
            )}
          </article>
        ) : (
          <div className="guide-article">
            <h3 aria-live="polite">일치하는 사용법이 없습니다</h3>
            <p>‘파일’, ‘로그인’, ‘백업’처럼 짧은 단어로 검색해 보세요.</p>
            <button className="outline" onClick={clear}>
              전체 주제 보기
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
