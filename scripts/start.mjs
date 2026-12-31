import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 14)) {
  console.error('Node.js 24 또는 22.14 이상을 설치하세요.')
  process.exit(1)
}
const lock = readFileSync('package-lock.json', 'utf8')
const stamp = join('node_modules', '.gm-llm-wiki-lock')
function npm(...args) {
  const r = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' })
  if (r.status !== 0) process.exit(r.status || 1)
}
const ready = ['vite/bin/vite.js', 'typescript/bin/tsc', '@openai/codex/bin/codex.js'].every((f) =>
  existsSync(join('node_modules', f)),
)
if (!ready || (existsSync(stamp) && readFileSync(stamp, 'utf8') !== lock)) {
  console.log('gm-llm-wiki 프로그램 구성 요소를 설치합니다…')
  npm('ci', '--include=dev', '--no-fund')
}
npm('run', 'build')
writeFileSync(stamp, lock)
await import('../server/index.mjs').then(({ start }) => start())
