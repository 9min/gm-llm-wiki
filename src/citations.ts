import { unified } from 'unified'
import parse from 'remark-parse'
import gfm from 'remark-gfm'

const markdown = unified().use(parse).use(gfm)

// Only rewrite literal citation markers in Markdown prose. Work with the original
// positions so the rest of the user's Markdown survives byte-for-byte.
export function citeMarkdown(body: string, link: (n: number) => string | undefined) {
  if (!body.includes('[')) return body
  const tree = markdown.parse(body)
  const parts: string[] = []
  let cursor = 0
  function visit(node: typeof tree | (typeof tree.children)[number]) {
    if (node.type === 'link' || node.type === 'linkReference') return
    if ('children' in node) {
      for (const child of node.children) visit(child)
    } else if (node.type === 'text') {
      const from = node.position?.start.offset,
        to = node.position?.end.offset
      if (from === undefined || to === undefined) return
      for (const match of body.slice(from, to).matchAll(/\[([1-9]\d*)\]/g)) {
        const start = from + match.index
        // Exclude escaped literals, unformatted array access and nested brackets.
        if (start && /[a-z0-9_\\[!]/i.test(body[start - 1])) continue
        const end = start + match[0].length
        if (body[end] === ']' || body[end] === '(') continue
        const replacement = link(Number(match[1]))
        if (!replacement) continue
        parts.push(body.slice(cursor, start), replacement)
        cursor = end
      }
    }
  }
  visit(tree)
  return cursor ? parts.join('') + body.slice(cursor) : body
}
