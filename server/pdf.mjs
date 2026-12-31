import { createRequire } from 'node:module'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { check } from './store.mjs'

const require = createRequire(import.meta.url)
const maxScans = 20

async function localOCR() {
  const { createWorker } = require('tesseract.js')
  // Tesseract expects a single directory for both languages. This directory
  // contains only the installed dictionaries, never an image or user text.
  const langPath = mkdtempSync(join(tmpdir(), 'gm-wiki-languages-'))
  try {
    for (const code of ['kor', 'eng']) {
      const file = code + '.traineddata.gz'
      copyFileSync(
        require.resolve('@tesseract.js-data/' + code + '/4.0.0_best_int/' + file),
        join(langPath, file),
      )
    }
    return await createWorker('kor+eng', 1, { langPath, cacheMethod: 'none', errorHandler: () => {} })
  } finally {
    rmSync(langPath, { recursive: true, force: true })
  }
}

async function recognize(page, worker) {
  const { createCanvas } = require('@napi-rs/canvas')
  const { width, height } = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: Math.min(3, 2600 / Math.max(width, height)) })
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
  try {
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
    const { data } = await worker.recognize(canvas.toBuffer('image/png'))
    return data.text.trim()
  } finally {
    canvas.width = canvas.height = 1
  }
}

function lines(items) {
  const parts = []
  let last
  for (const item of items) {
    if (typeof item.str !== 'string') continue
    if (last && !last.hasEOL) {
      if (Math.abs(item.transform[5] - last.transform[5]) > Math.max(2, item.height * 0.6))
        parts.push('\n')
      else if (item.transform[4] - (last.transform[4] + last.width) > item.height * 0.2) parts.push(' ')
    }
    parts.push(item.str)
    if (item.hasEOL) parts.push('\n')
    last = item
  }
  return parts.join('').replaceAll('\0', '').trim()
}

export async function parsePDF(bytes, doc) {
  check(bytes.subarray(0, 1024).includes('%PDF-'), '올바른 PDF 파일인지 확인하세요.')
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const root = dirname(require.resolve('pdfjs-dist/package.json'))
  const task = getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: join(root, 'cmaps') + '/',
    cMapPacked: true,
    standardFontDataUrl: join(root, 'standard_fonts') + '/',
    wasmUrl: join(root, 'wasm') + '/',
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    maxImageSize: 32000000,
    verbosity: 0,
  })
  let worker,
    scanned = 0,
    empty = 0
  try {
    const pdf = await task.promise
    check(pdf.numPages <= 500, 'PDF는 500쪽씩 나누어 가져오세요.')
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const { items } = await page.getTextContent()
      let text = lines(items)
      const scan = !text
      if (scan) {
        check(
          ++scanned <= maxScans,
          '텍스트가 없는 페이지는 파일당 20쪽까지 인식합니다. PDF를 나누어 가져오세요.',
        )
        worker ??= await localOCR()
        text = await recognize(page, worker)
      }
      if (text) {
        doc.paragraph(i + '쪽' + (scan ? ' · OCR' : ''), 1)
        doc.paragraph(text)
      } else empty++
      page.cleanup()
    }
    if (scanned)
      doc.warnings.add(
        '스캔한 페이지는 한글·영어 문자 인식(OCR)을 사용했습니다. 숫자와 이름을 확인하세요.',
      )
    if (empty) doc.warnings.add('본문을 읽지 못한 ' + empty + '개 페이지를 제외했습니다.')
  } finally {
    await worker?.terminate()
    await task.destroy()
  }
}
