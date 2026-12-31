import { useState } from 'react'
import { preferences } from './preferences'

export const lessons = [
  '자료 가져오기',
  '요청 준비',
  '전송 범위 확인',
  '초안 검토',
  '문서 저장',
  '출처 확인',
]
export const tutorialLabel = (step: number) =>
  step === lessons.length ? '튜토리얼 다시 보기' : step ? '튜토리얼 이어하기' : '튜토리얼 시작'

// A cached view mounts before showModal(), but a lazy view can arrive afterwards.
export function focusOnOpen(target: HTMLElement | null) {
  if (!target) return
  target.autofocus = true
  if (target.closest('dialog[open]')) target.focus({ preventScroll: true })
}

// Remember only the lesson number and dismissal in this browser. Practice
// text never belongs to a workspace, a saved draft or a backup.
const key = 'gm-llm-wiki.tutorial.v1'
export function useLearning() {
  const [step, setStep] = useState(() => {
    const saved = Number(preferences.read(key))
    return Number.isInteger(saved) && saved >= 0 && saved <= lessons.length ? saved : 0
  })
  const [hidden, setHidden] = useState(() => preferences.read(key + '.hidden') === 'yes')
  function jump(index: number) {
    setStep(index)
    preferences.write(key, String(index))
  }
  function hide() {
    setHidden(true)
    preferences.write(key + '.hidden', 'yes')
  }
  return { step, jump, hide, welcome: !hidden && step < lessons.length }
}
