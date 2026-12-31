import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, resolve, extname } from 'node:path'
import { spawn } from 'node:child_process'
import { createStore, check, Problem, defaultHome } from './store.mjs'
import { getSkills, context, connected, runAgent } from './agent.mjs'
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}
async function json(req) {
  const parts = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size <= 64 * 1024 * 1024, '64 MB를 넘는 백업은 터미널에서 npm run restore로 복원하세요.', 413)
    parts.push(chunk)
  }
  try {
    const d = JSON.parse(Buffer.concat(parts).toString())
    if (d && typeof d === 'object') return d
  } catch {}
  throw new Problem('올바른 JSON 데이터가 아닙니다.')
}
export function app({ store = createStore(), agent = runAgent, login = connected } = {}) {
  const active = new Set()
  return createServer(async (req, res) => {
    const send = (data, code = 200) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    try {
      const port = req.socket.localPort
      check(
        ['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host),
        '로컬 주소만 허용됩니다.',
        403,
      )
      check(
        !req.headers.origin || req.headers.origin === 'http://' + req.headers.host,
        '다른 사이트의 요청은 허용되지 않습니다.',
        403,
      )
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      )
      const path = new URL(req.url, 'http://localhost').pathname
      if (path.startsWith('/api/')) {
        check(
          req.method === 'POST' &&
            req.headers['content-type'] === 'application/json' &&
            (req.headers['x-gm-llm-wiki'] === '1' || req.headers['x-folio'] === '1'),
          '앱에서 다시 요청하세요.',
          403,
        )
        const body = await json(req)
        const wid = body.workspace
        switch (path) {
          case '/api/init':
            return send({ workspaces: store.list(), skills: getSkills().map(({ rules, ...s }) => s) })
          case '/api/status':
            return send({ connected: login() })
          case '/api/read':
            return send(store.read(wid))
          case '/api/create':
            return send(store.create(body.name))
          case '/api/rename':
            return send(store.rename(wid, body.name))
          case '/api/change':
            return send(store.change(wid, body.docs))
          case '/api/backup':
            return send(store.backup(wid))
          case '/api/restore':
            return send(store.restore(body.data))
          case '/api/context':
          case '/api/run': {
            const ctx = context(store.read(wid), body)
            const sources = ctx.sources.map(({ body, ...s }) => ({ ...s, length: body.length }))
            if (path === '/api/context') return send({ sources })
            check(
              Array.isArray(body.preview) && JSON.stringify(body.preview) === JSON.stringify(sources),
              '참고 자료가 변경되었습니다. 다시 확인하세요.',
              409,
            )
            check(!active.has(wid), '이 위키에 진행 중인 요청이 있습니다.', 409)
            active.add(wid)
            const controller = new AbortController()
            res.on('close', () => {
              if (!res.writableEnded) controller.abort()
            })
            try {
              return send({ result: await agent(ctx, controller.signal), sources })
            } finally {
              active.delete(wid)
            }
          }
          default:
            throw new Problem('지원하지 않는 요청입니다.', 404)
        }
      }
      const name = path === '/' ? 'index.html' : path.slice(1)
      check(
        req.method === 'GET' &&
          /^(?:assets\/)?[a-zA-Z0-9._-]+$/.test(name) &&
          mime[extname(name)] &&
          existsSync(join(dist, name)),
        '파일이 없습니다.',
        404,
      )
      res.setHeader('Content-Type', mime[extname(name)])
      res.end(readFileSync(join(dist, name)))
    } catch (e) {
      if (!res.headersSent && !res.destroyed)
        send(
          {
            error:
              e instanceof Problem ? e.message : '로컬 저장소를 확인하세요. 작업을 완료할 수 없습니다.',
          },
          e.status || 500,
        )
    }
  })
}
export function start() {
  const server = app()
  const port = Number(process.env.PORT || 4317)
  server.on('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE'
        ? '이미 실행 중입니다. http://127.0.0.1:' + port + ' 을 열거나 PORT를 바꾸세요.'
        : e.message,
    )
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + server.address().port
    console.log('gm-llm-wiki  ' + url + '\n데이터  ' + defaultHome + '\n종료  Ctrl+C')
    if (process.argv.includes('--open')) {
      const [cmd, ...args] =
        process.platform === 'win32'
          ? ['rundll32', 'url.dll,FileProtocolHandler', url]
          : [process.platform === 'darwin' ? 'open' : 'xdg-open', url]
      spawn(cmd, args, { detached: true, stdio: 'ignore' })
        .on('error', () => console.log(url))
        .unref()
    }
  })
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start()
