import { spawn } from 'node:child_process'
import { get } from 'node:http'

export function parsePort(value = '4317') {
  if (!/^\d+$/.test(value) || Number(value) > 65535)
    throw Error('PORT에 0부터 65535 사이의 정수를 지정하세요.')
  return Number(value)
}

export function openBrowser(url) {
  const [cmd, ...args] =
    process.platform === 'win32'
      ? ['rundll32', 'url.dll,FileProtocolHandler', url]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', url]
  spawn(cmd, args, { detached: true, stdio: 'ignore' })
    .on('error', () => console.log(url))
    .unref()
}

// Probe before npm ci or Vite can change files being used by a running server.
export async function reuseInstance(port, onOpen) {
  if (port === 0) return false
  const url = 'http://127.0.0.1:' + port + '/'
  const state = await new Promise((resolve) => {
    get(url, { agent: false, signal: AbortSignal.timeout(2000) }, (response) => {
      const wiki = response.statusCode === 200 && response.headers['x-gm-llm-wiki-app'] === '1'
      resolve(wiki ? 'wiki' : 'busy')
      response.destroy()
    }).on('error', (error) => resolve(error.code === 'ECONNREFUSED' ? 'free' : 'busy'))
  })
  if (state === 'free') return false
  if (state !== 'wiki')
    throw Error(
      '포트 ' + port + '을 사용할 수 없습니다. 실행 중인 프로그램을 확인하거나 PORT를 바꾸세요.',
    )
  console.log('gm-llm-wiki가 이미 실행 중입니다. ' + url)
  onOpen?.(url)
  return true
}
