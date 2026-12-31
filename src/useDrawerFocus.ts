import { useEffect } from 'react'

// Keep the live editor and AI panel mounted while the mobile overlay is open.
export function useDrawerFocus(which: 'side' | 'agent' | null) {
  useEffect(() => {
    if (!which) return
    const panel = document.querySelector<HTMLElement>('aside.' + which)
    if (!panel) return
    const opener = document.querySelector<HTMLElement>(which === 'side' ? '.menubutton' : '.topai')
    const controls = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:enabled, input:enabled, textarea:enabled, select:enabled, a[href], [tabindex="0"]',
        ),
      ).filter((el) => !el.closest('[inert]') && el.getClientRects().length)
    if (!panel.contains(document.activeElement)) {
      panel
        .querySelector<HTMLButtonElement>(
          which === 'side' ? '.brandbar .icon' : '[aria-label="AI 패널 닫기"]',
        )
        ?.focus()
    }
    function trap(e: KeyboardEvent) {
      if (e.key !== 'Tab' || document.querySelector('dialog[open]')) return
      const list = controls()
      const index = list.indexOf(document.activeElement as HTMLElement)
      if (index < 0 || (e.shiftKey ? index === 0 : index === list.length - 1)) {
        e.preventDefault()
        list[e.shiftKey ? list.length - 1 : 0]?.focus()
      }
    }
    window.addEventListener('keydown', trap)
    return () => {
      window.removeEventListener('keydown', trap)
      if (document.activeElement === document.body || panel.contains(document.activeElement)) {
        opener?.focus({ preventScroll: true })
      }
    }
  }, [which])
}
