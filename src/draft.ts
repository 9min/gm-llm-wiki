import type { Draft } from './core'
import { tab } from './preferences'

// A single editor is active per tab. Never include draft text in localStorage,
// exports, search or the AI's reference material.
const key = (workspace: string) => 'gm-llm-wiki.draft.' + workspace

export function recoverDraft(workspace: string): Draft | undefined {
  try {
    const d = JSON.parse(tab.read(key(workspace)) || 'null')
    if (
      d?.kind === 'wiki' &&
      typeof d.title === 'string' &&
      typeof d.body === 'string' &&
      Array.isArray(d.tags) &&
      d.tags.every((s: unknown) => typeof s === 'string') &&
      Array.isArray(d.refs) &&
      d.refs.every((s: unknown) => typeof s === 'string') &&
      (d.evidence === undefined ||
        (Array.isArray(d.evidence) &&
          d.evidence.every(
            (s: unknown) => !!s && typeof s === 'object' && 'id' in s && 'rev' in s && 'bodyHash' in s,
          ))) &&
      (!d.id || (typeof d.id === 'string' && typeof d.rev === 'string'))
    )
      return d
  } catch {
    // Browser storage can be unavailable, but the editor should still work.
  }
}
export function rememberDraft(workspace: string, draft?: Draft) {
  return tab.write(key(workspace), draft ? JSON.stringify(draft) : undefined)
}
