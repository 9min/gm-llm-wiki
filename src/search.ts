import type { Doc } from './core'

const fold = (s: string) => s.normalize().toLowerCase()

// Saves replace document objects. The old search text can be collected with the old revision.
type Text = { title: string; tags: string; body?: string }
const index = new WeakMap<Doc, Text>()
function fields(d: Doc) {
  let text = index.get(d)
  if (!text) {
    text = { title: fold(d.title), tags: fold(d.tags.join(' ')) }
    index.set(d, text)
  }
  return text
}

function clean(s: string) {
  return s
    .replace(/## 새 자료 · [^\n]*\n\n/g, '')
    .replace(/\[\[?\d+\]?\]\(#source-[^)]+\)/g, '')
    .replace(/\]\(#source-[\da-f-]+\)/gi, ']')
    .replace(/[#*_>\x60\n]/g, ' ')
    .replace(/- \[[ x]\]/gi, '·')
    .replace(/\s+/g, ' ')
}

export function searchFor(q: string) {
  const phrase = fold(q.trim())
  const terms = [...new Set(phrase.split(/\s+/).filter(Boolean))]
  function matches(d: Doc) {
    if (!terms.length) return true
    const text = fields(d)
    return terms.every(
      (t) =>
        text.title.includes(t) || text.tags.includes(t) || (text.body ??= fold(d.body)).includes(t),
    )
  }
  function rank(d: Doc) {
    const { title, tags } = fields(d)
    if (title === phrase) return 4
    if (title.startsWith(phrase)) return 3
    if (terms.every((t) => title.includes(t))) return 2
    if (terms.some((t) => title.includes(t) || tags.includes(t))) return 1
    return 0
  }
  function excerpt(d: Doc) {
    if (terms.length) {
      const text = fields(d)
      // Prefer a word not already visible in the title or tags. Only clean a small window,
      // even if the match is at the end of a one-megabyte file.
      const term = terms.find((t) => !text.title.includes(t) && !text.tags.includes(t))
      if (term) {
        const body = (text.body ??= fold(d.body))
        const i = body.indexOf(term)
        if (i !== -1) {
          const raw = body.length === d.body.length ? d.body : d.body.normalize()
          const source = raw.length === body.length ? raw : body
          const from = Math.max(0, i - 10)
          const before = clean(source.slice(from, i)).trimStart()
          const hit = source.slice(i, i + Math.min(term.length, 120))
          const after = clean(source.slice(i + hit.length, i + 120)).trimEnd()
          return (from ? '…' : '') + before + hit + after
        }
      }
      const tag = d.tags.find((t) => terms.some((w) => !text.title.includes(w) && fold(t).includes(w)))
      if (tag) return '#' + tag
    }
    return clean(d.body.trimStart().slice(0, 480)).trim().slice(0, 120)
  }
  return { terms, matches, rank, excerpt }
}

export function matches(d: Doc, q: string) {
  return !q.trim() || searchFor(q).matches(d)
}

export function snippet(d: Doc, q: string) {
  return searchFor(q).excerpt(d)
}
