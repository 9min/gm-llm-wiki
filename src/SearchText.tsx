import './search.css'

export function SearchText({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return text
  const source = text.normalize()
  const lower = source.toLowerCase()
  const word = terms.find((t) => lower.includes(t))
  if (!word || lower.length !== source.length) return text
  const i = lower.indexOf(word)
  return (
    <>
      {source.slice(0, i)}
      <mark>{source.slice(i, i + word.length)}</mark>
      {source.slice(i + word.length)}
    </>
  )
}
