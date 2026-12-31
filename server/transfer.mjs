import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { createStore, defaultHome } from './store.mjs'
const [task, file] = process.argv.slice(2)
try {
  const store = createStore(defaultHome, { init: false })
  if (task === 'backup') {
    if (!store.list().length) throw Error('백업할 워크스페이스가 없습니다.')
    const target = resolve(file || 'folio-' + Date.now() + '.folio.json')
    writeFileSync(target, JSON.stringify(store.backup()), { flag: 'wx', mode: 0o600 })
    console.log('백업 완료 (암호화되지 않은 문서 포함)', target)
  } else if (task === 'restore' && file) {
    const workspaces = store.restore(JSON.parse(readFileSync(file, 'utf8')))
    for (const w of workspaces) console.log('복원 완료', w.name, w.count + '개')
  } else throw Error('npm run restore -- <파일.folio.json>')
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
