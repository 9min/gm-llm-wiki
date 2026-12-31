import {
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileText,
  MessagesSquare,
  Network,
  NotebookPen,
  Compass,
  Layers,
  ScanSearch,
  Sparkles,
} from 'lucide-react'
import { blank, type Doc, type Draft } from './core'
export const actions = [
  { id: 'wiki-query', icon: MessagesSquare, tip: '선택한 자료에서 근거 찾기' },
  { id: 'wiki-ingest', icon: Layers, tip: '자료를 한 편의 문서로 정리' },
  { id: 'wiki-meeting', icon: ClipboardList, tip: '결정 사항과 할 일 추출' },
  { id: 'wiki-lint', icon: ScanSearch, tip: '중복과 모순 확인' },
  { id: 'wiki-onboarding', icon: Compass, tip: '파악한 내용과 남은 질문 정리' },
]
export const skillMeta = (id: string) =>
  actions.find((a) => a.id === id) || { id, icon: Sparkles, tip: '' }
export const templates = [
  {
    name: '일일 기록',
    icon: CalendarDays,
    tip: '오늘의 업무와 내일의 할 일',
    tag: '일지',
    body: '## 오늘 한 일\n\n- \n\n## 새롭게 알게 된 것\n\n- \n\n## 내일 할 일\n\n- [ ] ',
  },
  {
    name: '회의록',
    icon: ClipboardList,
    tip: '안건, 결정 사항, 후속 업무',
    tag: '회의',
    body: '## 참석자와 안건\n\n- \n\n## 결정 사항\n\n- \n\n## 후속 업무\n\n- [ ] 담당자 · 기한 · 할 일',
  },
  {
    name: '학습 노트',
    icon: NotebookPen,
    tip: '핵심 개념, 질문, 참고 자료',
    tag: '학습',
    body: '## 핵심 개념\n\n\n## 예시\n\n\n## 더 알아볼 질문\n\n- \n\n## 출처\n\n',
  },
  {
    name: '기술 결정 기록',
    icon: Network,
    tip: '문제 정의와 대안, 선택 근거',
    tag: '설계',
    body: '## 배경\n\n\n## 검토한 대안\n\n- \n\n## 결정과 이유\n\n\n## 예상되는 영향\n\n',
  },
  {
    name: '인수인계',
    icon: BookOpen,
    tip: '담당 범위와 운영 절차',
    tag: '온보딩',
    body: '## 담당 업무\n\n- \n\n## 시스템과 도구\n\n- \n\n## 운영 절차\n\n\n## 확인할 사항\n\n- [ ] ',
  },
  {
    name: '자료 요약',
    icon: FileText,
    tip: '배경, 핵심 내용, 출처',
    tag: '요약',
    body: '## 세 줄 요약\n\n- \n- \n- \n\n## 기억할 내용\n\n\n## 출처\n\n',
  },
]
export function template(i: number): Draft {
  const t = templates[i]
  return {
    ...blank(),
    title:
      i === 0
        ? new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }) +
          ' 기록'
        : t.name,
    tags: [t.tag],
    body: t.body,
  }
}
export function shortDate(s: string) {
  const d = new Date(s),
    today = new Date()
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
  return d.toLocaleDateString('ko-KR', {
    year: d.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
    month: 'short',
    day: 'numeric',
  })
}
export function snippet(d: Doc, q: string) {
  const text = d.body
    .slice(0, 80000)
    .replace(/\[\[?\d+\]?\]\(#source-[^)]+\)/g, '')
    .replace(/[#*_>\x60\n]/g, ' ')
    .replace(/- \[[ x]\]/gi, '·')
    .replace(/\s+/g, ' ')
    .trim()
  const i = q.trim() ? text.toLowerCase().indexOf(q.toLowerCase().trim().split(/\s+/)[0]) : -1
  return (i > 26 ? '…' : '') + text.slice(Math.max(0, i - 26), Math.max(i, 0) + 120)
}
export const sampleName = '예제 · 개발팀 온보딩'
export function example() {
  const rows: [string, string, string[], number[]][] = [
    [
      '결제팀 온보딩 가이드',
      '첫 주에는 **결제부터 정산까지의 흐름**을 파악하고, 테스트 환경에서 결제 취소를 한 번 실행합니다.\n\n## 첫 주 체크리스트\n\n- [ ] 개발 환경 접근 권한 요청\n- [ ] 테스트 결제와 부분 취소 확인\n- [ ] 금요일 배포 점검 회의 참여\n\n## 자주 묻는 질문\n\n### 담당자에게 무엇을 확인하나요?\n\n결제 실패 시 대응 절차와 운영 배포 승인자를 먼저 확인하세요.\n\n> 이 위키는 기능 체험용 예제입니다. 실제 회사나 서비스의 기록이 아닙니다.',
      ['온보딩', '결제'],
      [1, 2, 3, 5],
    ],
    [
      '결제 시스템 구조',
      '## 요청 흐름\n\n주문 서비스 → 결제 API → 결제 대행사 → 결과 이벤트 → 정산 서비스\n\n## 데이터 처리\n\n결제 API에서 중복 요청을 확인합니다. 승인 결과가 도착하면 주문 상태를 갱신하고 정산 이벤트를 기록합니다.\n\n## 예외 처리\n\n결제 대행사의 응답이 늦으면 거래 상태를 조회한 후 재시도 여부를 결정합니다.',
      ['설계', '결제'],
      [3, 4, 6],
    ],
    [
      '배포 체크리스트',
      '## 배포 전\n\n- [ ] 시험 환경에서 승인과 취소 확인\n- [ ] 정산 금액 대조\n- [ ] 담당자 및 중단 기준 확인\n\n## 배포 후\n\n오류율과 승인 지연 시간을 살펴봅니다. 승인 실패가 증가하면 이전 버전으로 복귀합니다.',
      ['운영'],
      [3, 5, 7],
    ],
    [
      '정산 이전 계획',
      '## 일정\n\n금요일 오후에 시험 배포를 진행합니다. 운영 배포일은 금액 대조가 끝난 뒤 확정합니다.\n\n## 확인 사항\n\n- 부분 취소가 포함된 주문의 정산 금액\n- 재처리 중 중복 이벤트 발생 여부',
      ['프로젝트', '결제'],
      [6, 7],
    ],
    [
      '중복 결제 방지 원칙',
      '## 결정\n\n같은 주문에서 결제 요청이 반복되면 기존 거래를 확인합니다.\n\n## 이유\n\n네트워크 지연으로 승인 응답이 늦어져도 새로운 결제가 발생하지 않도록 하기 위해서입니다.',
      ['설계'],
      [6],
    ],
    [
      '첫 주 인수인계.md',
      '플랫폼팀에 개발 계정 권한을 요청한다. 금요일 오후에는 결제팀과 배포 점검 회의를 한다.',
      [],
      [],
    ],
    [
      '결제팀 설계 회의.txt',
      '승인 요청이 지연되면 거래 상태를 먼저 조회한다. 중복 이벤트는 정산 전에 제외한다. 부분 취소 건도 별도로 확인한다.',
      [],
      [],
    ],
    [
      '시험 배포 일정.md',
      '시험 배포는 금요일 오후로 결정. 운영 배포 전에 정산 금액 대조가 필요하다. 일정은 대조 후 확정한다.',
      [],
      [],
    ],
  ]
  const ids = rows.map(() => crypto.randomUUID())
  const docs = rows.map(([title, body, tags, refs], i) => {
    const time = new Date(Date.now() - i * 3600000).toISOString()
    return {
      ...blank(),
      title,
      body,
      tags,
      id: ids[i],
      refs: refs.map((n) => ids[n]),
      kind: i < 5 ? 'wiki' : 'raw',
      created: time,
      updated: time,
      rev: crypto.randomUUID(),
      starred: i === 0 || i === 2,
    }
  })
  return { format: 'gm-llm-wiki', version: 1, workspaces: [{ name: sampleName, docs }] }
}
