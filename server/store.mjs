import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  lstatSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID as uuid } from 'node:crypto'
import { additions, baseBody, tracked, removeUpdates } from './updates.mjs'

// Keep existing libraries in place across the rename.
export function resolveHome(home, env) {
  const current = join(home, '.gm-llm-wiki')
  const previous = join(home, '.folio-wiki')
  const fallback = !existsSync(current) && existsSync(previous) ? previous : current
  return resolve(env.GM_LLM_WIKI_HOME || env.FOLIO_HOME || fallback)
}
export const defaultHome = resolveHome(homedir(), process.env)

const key = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export class Problem extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok, message, status) {
  if (!ok) throw new Problem(message, status)
}
export function text(value, max = 150) {
  check(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= max &&
      value.isWellFormed() &&
      !/[\x00-\x1f]/.test(value),
    '이름이나 제목을 확인하세요. 최대 ' + max + '자까지 가능합니다.',
  )
  return value.trim()
}
function id(s) {
  check(typeof s === 'string' && key.test(s), '올바르지 않은 식별자입니다.')
  return s
}
function date(s) {
  check(
    typeof s === 'string' &&
      s.length === 24 &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString() === s,
    '날짜를 확인하세요.',
  )
  return s
}
const now = () => new Date().toISOString()
const maxBodyBytes = 1024 * 1024
// Preserve the original BOM and reject damaged bytes instead of silently replacing them.
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const safeRead = (p, limit = Infinity) => {
  const stat = lstatSync(p)
  check(stat.isFile() && stat.size <= limit, '파일 형식이나 크기를 확인하세요.')
  return utf8.decode(readFileSync(p))
}
function discard(path) {
  try {
    rmSync(path, { force: true })
  } catch {
    // A cleanup error must not mask the outcome of the manifest commit.
  }
}
function atomic(path, data) {
  const tmp = path + '.' + uuid() + '.tmp'
  try {
    writeFileSync(tmp, data, { flag: 'wx', mode: 0o600, flush: true })
    renameSync(tmp, path)
  } catch (error) {
    discard(tmp)
    throw error
  }
}
function metadata(doc) {
  check(['wiki', 'raw'].includes(doc?.kind), '문서 구분을 확인하세요.')
  check(
    (doc.starred === undefined || typeof doc.starred === 'boolean') &&
      (doc.trashed === undefined || typeof doc.trashed === 'boolean'),
    '즐겨찾기와 휴지통 상태를 확인하세요.',
  )
  check(
    Array.isArray(doc.tags) &&
      doc.tags.length <= 15 &&
      Array.isArray(doc.refs) &&
      doc.refs.length <= 100,
    '태그나 연결 수를 확인하세요.',
  )
  const updates = doc.kind === 'wiki' && doc.updates
  if (updates)
    check(
      Array.isArray(updates) &&
        updates.length <= 100 &&
        updates.every(
          (u) =>
            u &&
            doc.refs.includes(u.source) &&
            (!u.peer || key.test(u.peer)) &&
            Number.isInteger(u.size) &&
            u.size > 0 &&
            u.size < 5000 &&
            typeof u.reason === 'string' &&
            u.reason.length <= 200 &&
            /^[0-9a-f]{64}$/.test(u.hash),
        ),
      '자동 반영 기록을 확인하세요.',
    )
  return {
    id: id(doc.id),
    kind: doc.kind,
    title: text(doc.title, 200),
    tags: [...new Set(doc.tags.map((t) => text(t, 40)))],
    refs: [...new Set(doc.refs.map(id))],
    starred: doc.starred === true,
    trashed: doc.trashed === true,
    created: date(doc.created),
    updated: date(doc.updated),
    rev: id(doc.rev),
    ...(updates?.length
      ? {
          updates: updates.map(({ source, peer, reason, size, hash }) => ({
            source,
            ...(peer && doc.refs.includes(peer) ? { peer } : {}),
            reason,
            size,
            hash,
          })),
        }
      : {}),
    ...(doc.kind === 'wiki' &&
    typeof doc.importStamp === 'string' &&
    /^[a-f0-9]{64}$/.test(doc.importStamp)
      ? { importStamp: doc.importStamp }
      : {}),
  }
}
function contents(body) {
  check(
    typeof body === 'string' &&
      body.isWellFormed() &&
      !body.includes('\0') &&
      Buffer.byteLength(body) <= maxBodyBytes,
    'UTF-8 텍스트만 문서당 1 MB까지 저장할 수 있습니다.',
  )
  return body
}
function validate(doc) {
  const value = { ...metadata(doc), body: contents(doc.body) }
  return checkUpdates(value)
}
function checkUpdates(doc, previous = doc.updates) {
  if (previous?.length) {
    const records = tracked(doc, previous)
    if (records.length) doc.updates = records
    else delete doc.updates
  }
  return doc
}
function validateList(docs) {
  const ids = new Set(docs.map((d) => d.id))
  check(
    ids.size === docs.length && docs.every((d) => d.refs.every((r) => ids.has(r) && r !== d.id)),
    '연결된 문서가 없거나 중복된 문서입니다.',
  )
}
const filename = (d) => d.kind + '/' + d.id + '-' + d.rev + '.md'
const bodyHash = (body) => createHash('sha256').update(body).digest('hex')
// Only the untouched, locally formatted page is interchangeable with its source.
// An edit on disk, a changed title/tag or a saved AI summary ends that equivalence.
function importStamp(raw, page) {
  return bodyHash(
    JSON.stringify([raw.id, raw.title, raw.bodyHash, page.title, page.tags, page.bodyHash]),
  )
}
export function mirrorsImport(page, raw) {
  if (page.updates?.length) {
    const extra = new Set(page.updates.flatMap((u) => [u.source, u.peer]))
    page = { ...page, refs: page.refs.filter((r) => !extra.has(r)), bodyHash: bodyHash(baseBody(page)) }
  }
  return (
    raw?.kind === 'raw' &&
    page.kind === 'wiki' &&
    page.refs?.length === 1 &&
    page.refs[0] === raw.id &&
    !!page.importStamp &&
    page.importStamp === importStamp(raw, page)
  )
}
function readBody(dir, doc) {
  try {
    return contents(safeRead(join(dir, filename(doc)), maxBodyBytes))
  } catch {
    throw new Problem('문서 파일을 읽을 수 없습니다. ' + filename(doc) + ' 파일을 확인하세요.', 500)
  }
}
const summary = (w) => ({
  id: w.id,
  name: w.name,
  created: w.created,
  count: w.docs.filter((d) => !d.trashed).length,
})
function manifest(dir, w) {
  atomic(
    join(dir, 'workspace.json'),
    JSON.stringify({ id: w.id, name: w.name, created: w.created, docs: w.docs.map(metadata) }, null, 2),
  )
}
function writeWorkspace(dir, w) {
  for (const part of ['wiki', 'raw']) mkdirSync(join(dir, part), { recursive: true, mode: 0o700 })
  for (const doc of w.docs) atomic(join(dir, filename(doc)), doc.body)
  manifest(dir, w)
}
export function createStore(root = defaultHome, { init = true } = {}) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
  function info(wid) {
    const dir = join(root, id(wid))
    check(existsSync(dir) && lstatSync(dir).isDirectory(), '워크스페이스를 찾을 수 없습니다.', 404)
    try {
      const w = JSON.parse(safeRead(join(dir, 'workspace.json')))
      check(w.id === wid, '워크스페이스 ID가 일치하지 않습니다.')
      for (const part of ['wiki', 'raw'])
        check(lstatSync(join(dir, part)).isDirectory(), '위키 폴더를 확인하세요.')
      const docs = w.docs.map(metadata)
      validateList(docs)
      return { id: wid, name: text(w.name, 48), created: date(w.created), docs }
    } catch {
      throw new Problem(wid + ' 폴더의 workspace.json과 wiki, raw 폴더를 확인하세요.', 500)
    }
  }
  function list() {
    return readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory() && key.test(e.name))
      .map(({ name: id }) => {
        try {
          return summary(info(id))
        } catch (e) {
          // Keep unavailable workspaces visible, including for full backup validation.
          if (!(e instanceof Problem)) throw e
          return { id, name: '확인 필요 · ' + id.slice(0, 8), created: '', count: 0, error: e.message }
        }
      })
      .sort((a, b) => Number(!!a.error) - Number(!!b.error) || a.created.localeCompare(b.created))
  }
  function read(wid, includeHashes = true) {
    const w = info(wid)
    return {
      ...w,
      docs: w.docs.map((doc) => {
        const body = readBody(join(root, w.id), doc)
        return checkUpdates(
          includeHashes ? { ...doc, body, bodyHash: bodyHash(body) } : { ...doc, body },
        )
      }),
    }
  }
  function unique(name, except) {
    check(
      !list().some((w) => w.id !== except && w.name === name),
      '같은 이름의 워크스페이스가 있습니다.',
    )
    return name
  }
  function create(name) {
    const w = { id: uuid(), name: unique(text(name, 48)), created: now(), docs: [] }
    publish([w])
    return w
  }
  function rename(wid, name) {
    const w = read(wid)
    w.name = unique(text(name, 48), wid)
    manifest(join(root, w.id), w)
    return w
  }
  // A committed manifest only points at fully written bodies. Stale revisions
  // from another tab can never silently replace a newer document.
  function change(wid, items, options = {}) {
    const w = info(wid)
    // Preserve the caller's order when a batch contains repeated text files.
    if (
      Array.isArray(items) &&
      items.length &&
      items.length <= 30 &&
      items.every(
        (i) =>
          i?.kind === 'raw' &&
          i.id === undefined &&
          i.rev === undefined &&
          !i.trashed &&
          !i.refs?.length &&
          !i.evidence,
      )
    ) {
      const unique = [],
        order = []
      for (const item of items) {
        const title = text(item.title, 200)
        const old = w.docs.find(
          (d) =>
            d.kind === 'raw' &&
            !d.trashed &&
            d.title === title &&
            readBody(join(root, w.id), d) === item.body,
        )
        if (old) {
          order.push({ ...old, body: item.body, bodyHash: bodyHash(item.body) })
          continue
        }
        const index = unique.findIndex((i) => i.title === title && i.body === item.body)
        order.push(index >= 0 ? index : unique.push({ ...item, title }) - 1)
      }
      const result = unique.length ? commit(w, unique, options) : []
      return [
        ...order.map((i) => (typeof i === 'number' ? result[i] : i)),
        ...result.slice(unique.length),
      ]
    }
    return commit(w, items, options)
  }
  function importDocument(wid, raw, wiki, options = {}) {
    const w = info(wid)
    // A repeated drop should open the existing page, including any user edits.
    for (const source of w.docs) {
      if (source.trashed || source.kind !== 'raw' || source.title !== raw.title) continue
      // A later answer can cite this file too. Prefer the page created with
      // the source, falling back to the original title for older imports.
      const linked = w.docs.filter(
        (d) =>
          !d.trashed &&
          d.kind === 'wiki' &&
          d.refs[0] === source.id &&
          !d.updates?.some((u) => u.source === source.id),
      )
      const page =
        linked.find((d) => d.importStamp) ||
        linked.find((d) => d.refs.length === 1 && d.title === wiki.title)
      if (!page) continue
      const docs = [source, page].map((doc) => {
        const body = readBody(join(root, wid), doc)
        return checkUpdates({ ...doc, body, bodyHash: bodyHash(body) })
      })
      if (docs[0].body === raw.body) return { docs, duplicate: true }
    }
    const docs = commit(
      w,
      [
        { ...raw, kind: 'raw' },
        { ...wiki, kind: 'wiki' },
      ],
      { ...options, linkImport: true },
    )
    return { docs: docs.slice(0, 2), related: docs.slice(2), duplicate: false }
  }
  function commit(w, items, { linkImport = false, autoUpdate, skip = [] } = {}) {
    const dir = join(root, w.id),
      before = new Map(w.docs.map((d) => [d.id, d]))
    check(
      Array.isArray(items) && items.length > 0 && items.length <= 30,
      '한 번에 1~30개까지 저장할 수 있습니다.',
    )
    const changes = items.map((item) => {
      check(item && typeof item === 'object', '문서 내용을 확인하세요.')
      const old = item.id === undefined ? null : before.get(id(item.id))
      if (item.id !== undefined || item.rev !== undefined)
        check(
          old && item.rev === old.rev,
          '다른 창에서 문서가 변경되었습니다. 최신 내용을 확인하세요.',
          409,
        )
      const doc = validate({
        id: old?.id ?? uuid(),
        kind: old?.kind ?? item.kind,
        title: item.title,
        tags: item.tags ?? old?.tags ?? [],
        refs: item.refs ?? old?.refs ?? [],
        created: old?.created ?? now(),
        updated: now(),
        rev: uuid(),
        body: item.body,
        starred: item.starred ?? old?.starred,
        trashed: item.trashed ?? old?.trashed,
        importStamp: old?.importStamp,
      })
      if (old) {
        const previous = readBody(dir, old)
        check(
          item.bodyHash === bodyHash(previous),
          '문서 파일이 변경되었습니다. 최신 내용을 확인하세요.',
          409,
        )
        check(old.kind !== 'raw' || doc.body === previous, '보관한 원본의 내용은 변경할 수 없습니다.')
        if (item.removeUpdate) {
          const updates = tracked({ ...old, body: previous })
          check(
            updates.some((u) => u.source === item.removeUpdate),
            '직접 편집한 반영 내용은 편집기에서 수정하세요.',
            409,
          )
          const result = validate(
            removeUpdates({ ...old, body: previous, updates }, new Set([item.removeUpdate])),
          )
          return { ...result, updated: doc.updated, rev: doc.rev, bodyHash: bodyHash(result.body) }
        }
      }
      return checkUpdates({ ...doc, bodyHash: bodyHash(doc.body) }, old?.updates)
    })
    // Both files and their source link become visible with one manifest write.
    if (linkImport) {
      changes[1].refs = [changes[0].id]
      changes[1].importStamp = importStamp(changes[0], changes[1])
    }
    // Match against existing authored content only. Commit new originals,
    // the formatted page and all related revisions under the same manifest.
    const incoming = changes.flatMap((source, i) => {
      if (
        autoUpdate === false ||
        items[i].id ||
        source.trashed ||
        !source.body.trim() ||
        source.refs.length ||
        items[i].evidence?.length
      )
        return []
      if (source.kind === 'wiki' && !autoUpdate) return []
      return [{ source, peer: linkImport ? changes[1] : undefined }]
    })
    check(Array.isArray(skip) && skip.length <= 30, '가져오기 대상을 확인하세요.')
    const replaced = new Set(changes.map((d) => d.id))
    const removed = new Set(changes.filter((d) => d.trashed).map((d) => d.id))
    const pages = []
    const revisions = []
    if (incoming.length || removed.size)
      for (const d of w.docs) {
        if (d.kind !== 'wiki' || replaced.has(d.id)) continue
        const detach = d.updates?.some((u) => removed.has(u.source))
        if (!detach && (!incoming.length || d.trashed || skip.includes(d.id))) continue
        const page = checkUpdates({ ...d, body: readBody(dir, d) })
        if (detach && page.updates?.some((u) => removed.has(u.source)))
          revisions.push(removeUpdates(page, removed))
        else if (incoming.length && !page.trashed && !skip.includes(page.id)) pages.push(page)
      }
    if (pages.length) revisions.push(...additions(incoming, pages, w.docs))
    for (const page of revisions) {
      const next = validate({ ...page, rev: uuid(), updated: now() })
      changes.push({ ...next, bodyHash: bodyHash(next.body) })
      replaced.add(next.id)
    }
    // AI proposals keep their reviewed source versions only while being edited.
    // Check them in the same synchronous operation as the document commit.
    for (const item of items) {
      if (item.evidence === undefined) continue
      check(Array.isArray(item.evidence) && item.evidence.length <= 12, '출처를 확인하세요.')
      for (const source of item.evidence) {
        const ref = before.get(source?.id)
        check(
          ref &&
            !ref.trashed &&
            !replaced.has(ref.id) &&
            ref.rev === source.rev &&
            bodyHash(readBody(dir, ref)) === source.bodyHash,
          '참고한 문서가 변경되었습니다. 출처를 다시 확인하세요.',
          409,
        )
      }
    }
    w.docs = [...changes, ...w.docs.filter((d) => !replaced.has(d.id))]
    validateList(w.docs)
    const written = []
    try {
      for (const d of changes) {
        const path = join(dir, filename(d))
        atomic(path, d.body)
        written.push(path)
      }
      manifest(dir, w)
    } catch (error) {
      written.forEach(discard)
      throw error
    }
    for (const d of changes) if (before.has(d.id)) discard(join(dir, filename(before.get(d.id))))
    return changes
  }
  function publish(batch) {
    const stage = join(root, '.import-' + uuid()),
      moved = []
    try {
      for (const w of batch) writeWorkspace(join(stage, w.id), w)
      for (const w of batch) {
        renameSync(join(stage, w.id), join(root, w.id))
        moved.push(w.id)
      }
    } catch (err) {
      for (const wid of moved) rmSync(join(root, wid), { recursive: true, force: true })
      throw err
    } finally {
      rmSync(stage, { recursive: true, force: true })
    }
  }
  function backup(wid) {
    const workspaces = wid === undefined ? list().map((w) => read(w.id, false)) : [read(wid, false)]
    return { format: 'gm-llm-wiki', version: 1, exportedAt: now(), workspaces }
  }
  function restore(data) {
    check(
      ['gm-llm-wiki', 'folio-wiki'].includes(data?.format) &&
        data.version === 1 &&
        Array.isArray(data.workspaces) &&
        data.workspaces.length > 0,
      'gm-llm-wiki 백업 파일을 선택하세요.',
    )
    const used = new Set(list().map((w) => w.name))
    const batch = data.workspaces.map((w) => {
      check(w && Array.isArray(w.docs), '워크스페이스 형식이 잘못되었습니다.')
      const base = text(w.name, 48)
      let name = base,
        n = 1
      const stem = base.slice(0, 35).replace(/[\ud800-\udbff]$/, '')
      while (used.has(name)) name = stem + ' (복원 ' + n++ + ')'
      used.add(name)
      const docs = w.docs.map((d) => {
        check(d, '문서가 비어 있습니다.')
        return validate(d)
      })
      validateList(docs)
      return { id: uuid(), created: now(), name, docs }
    })
    publish(batch)
    return batch.map(summary)
  }
  if (init && !list().length) create('개인 위키')
  return { list, read, create, rename, change, importDocument, backup, restore }
}
