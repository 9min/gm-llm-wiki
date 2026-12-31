import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { parsePort, reuseInstance } from '../scripts/launch.mjs'

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'gm wiki startup-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, 'scripts'))
  for (const name of ['launch.mjs', 'start.mjs'])
    copyFileSync(new URL('../scripts/' + name, import.meta.url), join(cwd, 'scripts', name))
  const run = (port = 0) =>
    promisify(execFile)(process.execPath, ['scripts/start.mjs'], {
      cwd,
      env: {
        ...process.env,
        HOME: cwd,
        USERPROFILE: cwd,
        GM_LLM_WIKI_HOME: join(cwd, 'home'),
        PORT: String(port),
        npm_execpath: join(cwd, 'fake-npm.mjs'),
      },
      timeout: 10000,
    })
  return { cwd, run }
}

test('the launcher rejects malformed ports before installing or building', async (t) => {
  assert.equal(parsePort(), 4317)
  assert.equal(parsePort('0'), 0)
  assert.equal(parsePort('65535'), 65535)
  for (const port of ['', ' ', '-1', '1.0', '1e3', '0x10', '65536'])
    assert.throws(() => parsePort(port), /PORT/)
  const { run } = fixture(t)
  await assert.rejects(run('invalid'), { code: 1, stderr: /PORT/ })
})

test('relaunch reuses only a confirmed wiki before reading the lockfile or modifying dist', async (t) => {
  const { cwd, run } = fixture(t)
  mkdirSync(join(cwd, 'dist'))
  const index = join(cwd, 'dist', 'index.html')
  writeFileSync(index, 'running version')
  let status = 200
  let marker = true
  const server = createServer((req, res) => {
    assert.equal(req.method, 'GET')
    assert.equal(req.url, '/')
    if (marker) res.setHeader('X-GM-LLM-Wiki-App', '1')
    res.writeHead(status).end('example')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const port = server.address().port
  const opened = []
  const open = (url) => opened.push(url)
  const url = 'http://127.0.0.1:' + port + '/'
  assert.equal((await run(port)).stdout.includes(url), true)
  assert.equal(await reuseInstance(port, open), true)
  status = 404
  await assert.rejects(reuseInstance(port, open), /포트/)
  status = 200
  marker = false
  await assert.rejects(reuseInstance(port, open), /포트/)
  await assert.rejects(run(port), (error) => {
    assert.equal(error.code, 1)
    assert.match(error.stderr, /포트/)
    assert.doesNotMatch(error.stdout + error.stderr, /http:/)
    return true
  })
  assert.deepEqual(opened, [url])
  assert.equal(readFileSync(index, 'utf8'), 'running version')
  assert.equal(existsSync(join(cwd, 'home')), false)
  assert.equal(existsSync(join(cwd, 'node_modules')), false)
})

test('startup installs once, reuses old stamps and repairs incomplete or foreign installs', async (t) => {
  const { cwd, run } = fixture(t)
  const modules = join(cwd, 'node_modules')
  const stamp = join(modules, '.gm-llm-wiki-lock')
  const names = ['react', '@openai/codex', 'typescript', 'vite']
  const versions = Object.fromEntries(names.map((name) => [name, '1.0.0']))
  const packages = { '': { dependencies: versions } }
  for (const name of names) {
    const dir = join(cwd, 'seed', name)
    mkdirSync(join(dir, 'bin'), { recursive: true })
    packages['node_modules/' + name] = { version: '1.0.0' }
    writeFileSync(join(dir, 'package.json'), '{"version":"1.0.0"}')
  }
  for (const path of ['vite/bin/vite.js', 'typescript/bin/tsc', '@openai/codex/bin/codex.js'])
    writeFileSync(join(cwd, 'seed', path), '')
  const lock = JSON.stringify({ packages })
  writeFileSync(join(cwd, 'package-lock.json'), lock)
  writeFileSync(
    join(cwd, 'fake-npm.mjs'),
    `import { cpSync } from 'node:fs'
     console.log('npm', ...process.argv.slice(2))
     if (process.argv[2] === 'ci') cpSync('seed', 'node_modules', { recursive: true })`,
  )
  mkdirSync(join(cwd, 'server'))
  writeFileSync(join(cwd, 'server/index.mjs'), "export function start() { console.log('started') }")
  async function checkInstall(expected) {
    const { stdout } = await run()
    assert.equal(stdout.includes('npm ci --include=dev --include=optional'), expected, stdout)
    assert.match(stdout, /npm run build\s+started/)
  }
  await checkInstall(true)
  await checkInstall(false)
  writeFileSync(stamp, lock)
  await checkInstall(false)
  writeFileSync(stamp, 'other-platform\n' + lock)
  await checkInstall(true)
  rmSync(join(modules, 'react'), { recursive: true })
  await checkInstall(true)
  writeFileSync(join(modules, 'vite/package.json'), '{"version":"0.1.0"}')
  await checkInstall(true)
  await checkInstall(false)
})
