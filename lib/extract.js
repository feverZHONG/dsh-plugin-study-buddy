import path from 'node:path'
import * as fflate from 'fflate'
import { ApiError } from './errors.js'
import { LIMITS } from '../shared/contract.js'

const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.json', '.rtf', '.xml'])
const KIND_BY_EXT = new Map([
  ['.md', 'markdown'], ['.markdown', 'markdown'], ['.txt', 'text'], ['.csv', 'text'],
  ['.json', 'text'], ['.rtf', 'text'], ['.xml', 'text'], ['.html', 'html'], ['.htm', 'html'],
  ['.pdf', 'pdf'], ['.docx', 'docx'], ['.pptx', 'pptx'], ['.epub', 'epub'],
])

function decodeEntities(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—' }
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number.parseInt(n, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => named[n.toLowerCase()] ?? m)
}

export function htmlToText(html) {
  return decodeEntities(String(html)
    .replace(/<(script|style|noscript|template|svg)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|section|article|h[1-6]|li|tr|br|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
}

function decodePlain(bytes) {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  const bad = (utf8.match(/\ufffd/g) ?? []).length
  if (bad > Math.max(3, utf8.length * 0.01)) {
    try {
      return new TextDecoder('gb18030').decode(bytes)
    } catch {
      return utf8
    }
  }
  return utf8
}

function unzipText(bytes, wanted) {
  let total = 0
  let files
  try {
    const { unzipSync } = fflate
    files = unzipSync(new Uint8Array(bytes), {
      filter(file) {
        if (!wanted(file.name)) return false
        total += file.originalSize
        if (total > LIMITS.maxDecompressedBytes || file.originalSize > LIMITS.maxDecompressedBytes) {
          throw new ApiError(413, 'archive-too-large', 'This archive expands beyond the safe text extraction limit.')
        }
        return true
      },
    })
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(400, 'source-unreadable', 'This compressed document could not be read.')
  }
  return files
}

async function extractDocx(bytes) {
  try {
    const mammoth = (await import('mammoth')).default
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) })
    return result.value
  } catch {
    throw new ApiError(400, 'source-unreadable', 'This DOCX document could not be read.')
  }
}

function extractPptx(bytes) {
  const files = unzipText(bytes, name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
  const names = Object.keys(files).sort((a, b) => Number(a.match(/(\d+)\.xml$/i)?.[1]) - Number(b.match(/(\d+)\.xml$/i)?.[1]))
  if (names.length === 0) throw new ApiError(400, 'source-unreadable', 'No readable slides were found in this PPTX.')
  return names.map((name, i) => {
    const xml = new TextDecoder().decode(files[name])
    const runs = [...xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/gi)].map(m => decodeEntities(m[1]))
    if (runs.length === 0) {
      const paragraphs = [...xml.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/gi)].map(m => decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).trim()).filter(Boolean)
      return `Slide ${i + 1}\n${paragraphs.join('\n')}`
    }
    return `Slide ${i + 1}\n${runs.join(' ')}`
  }).join('\n\n')
}

function extractEpub(bytes) {
  const files = unzipText(bytes, name => /\.(x?html?|htm)$/i.test(name) && !/\/(nav|toc)\.(x?html?|htm)$/i.test(name))
  const names = Object.keys(files).sort()
  if (names.length === 0) throw new ApiError(400, 'source-unreadable', 'No readable chapters were found in this EPUB.')
  return names.map(name => htmlToText(new TextDecoder().decode(files[name]))).join('\n\n')
}

async function extractPdf(bytes) {
  let pdf
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    pdf = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
      verbosity: 0,
    }).promise
    const pages = []
    const pageCount = Math.min(pdf.numPages, 4000)
    let total = 0
    for (let number = 1; number <= pageCount; number += 1) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      let lastY = null
      let line = ''
      const lines = []
      for (const item of content.items) {
        if (typeof item.str !== 'string') continue
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : lastY
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
          lines.push(line.trim())
          line = ''
        }
        line += `${item.str}${item.hasEOL ? '\n' : ' '}`
        lastY = y
      }
      if (line.trim()) lines.push(line.trim())
      const text = lines.filter(Boolean).join('\n')
      total += text.length
      if (total > LIMITS.maxProjectChars * 4) {
        throw new ApiError(413, 'source-too-long', 'The extracted PDF text is too large for a course.')
      }
      pages.push(text)
      page.cleanup()
    }
    return pages.join('\n\n')
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(400, 'source-unreadable', 'The PDF text layer could not be read. Scanned PDFs need OCR and are not supported.')
  } finally {
    try { await pdf?.destroy() } catch { /* best-effort cleanup */ }
  }
}

export async function extractSource(bytes, rawFilename) {
  const filename = decodeURIComponent(String(rawFilename ?? 'notes.txt')).replace(/[\u0000-\u001f]/g, '').slice(-240)
  const ext = path.extname(filename).toLowerCase()
  const kind = KIND_BY_EXT.get(ext)
  if (kind === undefined) {
    throw new ApiError(415, 'unsupported-source', 'This file type is not supported. Use Markdown, TXT, HTML, PDF with text, DOCX, PPTX, or EPUB.')
  }
  if (bytes.byteLength === 0) throw new ApiError(400, 'empty-source', 'The selected file is empty.')
  if (bytes.byteLength > LIMITS.maxFileBytes) throw new ApiError(413, 'source-too-large', 'This file exceeds the 100 MiB import limit.')
  let text
  if (kind === 'pdf') text = await extractPdf(bytes)
  else if (kind === 'docx') text = await extractDocx(bytes)
  else if (kind === 'pptx') text = extractPptx(bytes)
  else if (kind === 'epub') text = extractEpub(bytes)
  else {
    const decoded = decodePlain(bytes)
    text = kind === 'html' ? htmlToText(decoded) : decoded
  }
  text = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
  if (!text) throw new ApiError(422, 'source-no-text', 'No selectable text was found. Images and scanned pages need OCR and are not supported in this release.')
  if (text.length > LIMITS.maxProjectChars) {
    throw new ApiError(413, 'source-too-long', `This source has more than ${LIMITS.maxProjectChars.toLocaleString()} characters of text. Split it into smaller materials.`)
  }
  return { filename, kind, bytes: bytes.byteLength, text, chars: text.length }
}
