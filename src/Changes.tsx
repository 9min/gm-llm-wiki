import { useMemo } from 'react'
import { diffLines } from 'diff'

export default function Changes({ before, after }: { before: string; after: string }) {
  const changes = useMemo(
    () => diffLines(before, after, { timeout: 150, maxEditLength: 1800 }),
    [before, after],
  )
  return changes ? (
    <div className="diff">
      {changes.map((part, i) => (
        <div key={i} className={part.added ? 'add' : part.removed ? 'del' : ''}>
          {part.added ? '+ ' : part.removed ? '− ' : ''}
          {part.value}
        </div>
      ))}
    </div>
  ) : (
    <div className="diff">
      <p>변경량이 많아 원문과 수정안을 순서대로 표시합니다.</p>
      <h3>원문</h3>
      <div>{before}</div>
      <h3>수정안</h3>
      <div>{after}</div>
    </div>
  )
}
