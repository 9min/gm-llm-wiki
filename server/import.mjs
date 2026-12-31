import { fork } from 'node:child_process'
import { check, Problem, text } from './store.mjs'

const maxSize = 25 * 1024 * 1024
let running = 0

// Use a disposable process for each document. Expensive parsing or OCR must
// not stall the wiki server, even when a document is damaged.
async function extract(extension, bytes, signal) {
  signal.throwIfAborted()
  check(running < 2, '다른 파일을 읽는 중입니다. 잠시 후 다시 시도하세요.', 429)
  const child = fork(new URL('./extract-worker.mjs', import.meta.url), [extension], {
    stdio: ['pipe', 'ignore', 'ignore', 'ipc'],
    execArgv: ['--max-old-space-size=384'],
    windowsHide: true,
  })
  running++
  const stop = () => child.kill('SIGKILL')
  const timer = setTimeout(stop, 120000)
  signal.addEventListener('abort', stop, { once: true })
  try {
    const result = await new Promise((resolve, reject) => {
      let response
      child.once('message', (data) => {
        response = data
      })
      child.once('error', () => reject(new Problem('문서 읽기 프로그램을 실행하지 못했습니다.', 503)))
      child.once('close', () => resolve(response))
      child.stdin.on('error', () => {}) // An early exit also closes the pipe.
      child.stdin.end(bytes)
    })
    signal.throwIfAborted()
    check(result, '파일이 너무 복잡하거나 읽는 시간이 초과됐습니다. 나누어 가져오세요.')
    check(!result.error, result.error)
    return result
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', stop)
    running--
  }
}

export async function importFile(store, { workspace, name, data, autoUpdate, skip }, signal) {
  const title = text(name, 200).normalize()
  const ext = /\.(pdf|xlsx|xlsm|xls|docx|doc)$/i.exec(title)?.[1].toLowerCase()
  check(ext, 'PDF, Excel 또는 Word 파일을 선택하세요.')
  check(typeof data === 'string' && data.length, '빈 파일은 가져올 수 없습니다.')
  check(data.length <= Math.ceil(maxSize / 3) * 4, '파일당 25 MB까지 가져올 수 있습니다.', 413)
  const bytes = Buffer.from(data, 'base64')
  check(bytes.length <= maxSize && data === bytes.toString('base64'), '파일 데이터를 확인하세요.')
  const { raw, markdown, format, warnings } = await extract(ext, bytes, signal)
  return {
    ...store.importDocument(
      workspace,
      { title, body: raw, tags: [format] },
      { title: title.slice(0, -ext.length - 1).trim() || title, body: markdown, tags: [format] },
      { autoUpdate, skip },
    ),
    warnings,
  }
}
