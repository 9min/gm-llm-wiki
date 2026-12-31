import { ArrowDownToLine } from 'lucide-react'

// Only load the binary examples when the user opens this topic. The original
// names survive the download so a repeat import can find the same source.
const files = import.meta.glob<string>('../examples/morae/*.{pdf,docx,xlsx}', {
  eager: true,
  import: 'default',
  query: '?url&inline',
})

export default function MoraeFiles() {
  return (
    <div className="example-files">
      {Object.entries(files)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([path, url]) => {
          const name = path.split('/').pop()!.normalize('NFC')
          const [title, ext] = name.split('.')
          return (
            <a key={path} href={url} download={name}>
              <ArrowDownToLine aria-hidden="true" size={15} />
              {title.split('_').pop()} · {ext.toUpperCase()}
            </a>
          )
        })}
    </div>
  )
}
