export type Doc = {
  id: string
  title: string
  body: string
  kind: 'wiki' | 'raw'
  rev: string
  tags: string[]
  refs: string[]
  updated: string
  created: string
  starred: boolean
  trashed: boolean
}
export type Draft = Partial<Doc> & Pick<Doc, 'kind' | 'title' | 'body' | 'tags' | 'refs'>
export type Space = { id: string; name: string; count: number }
export type Wiki = Omit<Space, 'count'> & { docs: Doc[] }
export type Skill = {
  id: string
  name: string
  mode: 'draft' | 'answer'
  description: string
  placeholder: string
}
export type Source = {
  id: string
  n: number
  title: string
  length: number
  truncated: boolean
  rev: string
}
export type Result = { title: string; body: string; tags: string[] }
export type Job = { skill: string; ids: string[]; question?: string; target?: string }
export type Page =
  | 'home'
  | 'wiki'
  | 'raw'
  | 'stars'
  | 'trash'
  | 'settings'
  | 'skill'
  | 'read'
  | 'edit'
  | 'search'
  | 'import'
export type Init = { workspaces: Space[]; skills: Skill[] }
export const err = (e: unknown) => (e instanceof Error ? e.message : '요청을 처리하지 못했습니다.')
export async function api<T>(route: string, data: unknown = {}, signal?: AbortSignal): Promise<T> {
  let res
  try {
    res = await fetch('/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-GM-LLM-Wiki': '1' },
      body: JSON.stringify(data),
      signal,
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw Error('로컬 앱에 연결할 수 없습니다. gm-llm-wiki가 실행 중인지 확인하세요.')
  }
  const value = await res.json()
  if (!res.ok) throw Error(value.error || '작업을 완료하지 못했습니다.')
  return value as T
}
export function download(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: 'application/octet-stream' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function date(s: string) {
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(s),
  )
}
export function matches(d: Doc, q: string) {
  const hay = [d.title, ...d.tags, d.body].join(' ').normalize().toLowerCase()
  return q
    .trim()
    .normalize()
    .toLowerCase()
    .split(/\s+/)
    .every((t) => hay.includes(t))
}
export const blank = (): Draft => ({ title: '', body: '', kind: 'wiki', tags: [], refs: [] })
export async function readFiles(files: File[]): Promise<Draft[]> {
  if (!files.length || files.length > 30) throw Error('한 번에 1~30개까지 가져올 수 있습니다.')
  return Promise.all(
    files.map(async (f) => {
      if (!/\.(md|txt|markdown|csv|json|log)$/i.test(f.name))
        throw Error(f.name + ' 파일은 지원하지 않습니다. UTF-8 텍스트를 선택하세요.')
      if (f.size > 1048576) throw Error(f.name + ' 파일이 1 MB를 넘습니다.')
      let body
      try {
        body = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      } catch {
        throw Error(f.name + ' 파일을 UTF-8로 저장하세요.')
      }
      if (!body.trim() || body.includes('\0')) throw Error(f.name + ' 내용을 확인하세요.')
      return { ...blank(), kind: 'raw', title: f.name.normalize(), body }
    }),
  )
}
