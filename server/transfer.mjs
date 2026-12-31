import { resolve } from 'node:path'
import { closeSync, fsyncSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createStore, defaultHome } from './store.mjs'

function writeBackup(target, data) {
  // Never remove an existing backup if exclusive creation fails.
  const file = openSync(target, 'wx', 0o600)
  try {
    try {
      writeFileSync(file, data)
      fsyncSync(file)
    } finally {
      closeSync(file)
    }
  } catch (error) {
    rmSync(target, { force: true })
    throw error
  }
}

const [task, file] = process.argv.slice(2)
try {
  const store = createStore(defaultHome, { init: false })
  if (task === 'backup') {
    if (!store.list().length) throw Error('백업할 워크스페이스가 없습니다.')
    const target = resolve(file || 'gm-llm-wiki-' + Date.now() + '.json')
    writeBackup(target, JSON.stringify(store.backup()))
    console.log('백업 완료 (암호화되지 않은 문서 포함)', target)
  } else if (task === 'restore' && file) {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file))
    const workspaces = store.restore(JSON.parse(json))
    for (const w of workspaces) console.log('복원 완료', w.name, w.count + '개')
  } else throw Error('npm run restore -- <백업파일.json>')
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
