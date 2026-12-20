import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { extractSource, htmlToText } from '../lib/extract.js'

test('plain text and HTML sources are decoded into readable text', async () => {
  const text = await extractSource(new TextEncoder().encode('第一段\n\n第二段 & more'), 'notes.md')
  assert.equal(text.kind, 'markdown')
  assert.match(text.text, /第一段/)
  assert.equal(text.filename, 'notes.md')
  const html = htmlToText('<html><style>body{display:none}</style><body><h1>标题</h1><script>alert(1)</script><p>A &amp; B</p></body></html>')
  assert.match(html, /标题/)
  assert.match(html, /A & B/)
  assert.doesNotMatch(html, /alert|display:none/)
})

test('PPTX slide text and EPUB chapters are read from zipped XML', async () => {
  const pptx = zipSync({
    'ppt/slides/slide1.xml': strToU8('<p:sld><a:p><a:r><a:t>First slide text</a:t></a:r></a:p></p:sld>'),
    'ppt/slides/slide2.xml': strToU8('<p:sld><a:p><a:r><a:t>Second slide text</a:t></a:r></a:p></p:sld>'),
  })
  const slides = await extractSource(pptx, 'lecture.pptx')
  assert.match(slides.text, /Slide 1[\s\S]*First slide text[\s\S]*Slide 2[\s\S]*Second slide text/)
  const epub = zipSync({
    'OEBPS/chapter1.xhtml': strToU8('<html><body><h1>Chapter</h1><p>Recall before revealing &amp; check.</p></body></html>'),
    'OEBPS/nav.xhtml': strToU8('<html><body>Navigation should not be extracted</body></html>'),
  })
  const book = await extractSource(epub, 'book.epub')
  assert.match(book.text, /Recall before revealing & check/)
  assert.doesNotMatch(book.text, /Navigation should not/)
})

test('unsupported, empty, oversized, and unreadable files fail with codes', async () => {
  await assert.rejects(() => extractSource(new TextEncoder().encode('x'), 'photo.png'), error => error.code === 'unsupported-source')
  await assert.rejects(() => extractSource(new Uint8Array(), 'empty.txt'), error => error.code === 'empty-source')
  await assert.rejects(() => extractSource(new TextEncoder().encode('x'.repeat(150001)), 'long.txt'), error => error.code === 'source-too-long')
  await assert.rejects(() => extractSource(new TextEncoder().encode('not a zip'), 'bad.pptx'), error => error.code === 'source-unreadable')
})
