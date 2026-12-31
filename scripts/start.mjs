import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { openBrowser, parsePort, reuseInstance } from './launch.mjs'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const stamp = join('node_modules', '.gm-llm-wiki-lock')
const platform = process.platform + '-' + process.arch

function npm(...args) {
  if (!process.env.npm_execpath) throw Error('프로젝트 폴더에서 npm start로 실행하세요.')
  const r = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' })
  if (r.error) throw r.error
  if (r.status !== 0) process.exit(r.status || 1)
}

function installed(lock, expected) {
  try {
    const previous = readFileSync(stamp, 'utf8')
    // The original stamp contained just the lockfile, without the OS or CPU.
    if (previous !== expected && previous !== lock) return false
    const { packages } = JSON.parse(lock)
    const root = packages['']
    const required = Object.keys({ ...root.dependencies, ...root.devDependencies })
    const native = '@esbuild/' + platform
    if (packages['node_modules/' + native]) required.push(native)
    for (const name of required) {
      const dir = 'node_modules/' + name
      const actual = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
      if (actual.version !== packages[dir].version) return false
    }
    return ['vite/bin/vite.js', 'typescript/bin/tsc', '@openai/codex/bin/codex.js'].every((f) =>
      existsSync(join('node_modules', f)),
    )
  } catch {
    // Missing or incomplete installations can be repaired from the lockfile.
    return false
  }
}

async function start() {
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 14))
    throw Error('Node.js 24 또는 22.14 이상을 설치하세요.')
  const port = parsePort(process.env.PORT)
  if (await reuseInstance(port, process.argv.includes('--open') ? openBrowser : undefined)) return

  const lock = readFileSync('package-lock.json', 'utf8')
  const expected = platform + '\n' + lock
  if (!installed(lock, expected)) {
    console.log('gm-llm-wiki 프로그램 구성 요소를 설치합니다…')
    npm('ci', '--include=dev', '--include=optional', '--no-fund')
  }
  writeFileSync(stamp, expected)
  npm('run', 'build')
  const server = await import('../server/index.mjs')
  server.start()
}

start().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
