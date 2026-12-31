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
import { blank, type Draft } from './core'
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
export { snippet } from './search'
export const sampleName = '예제 · 개발팀 온보딩'
