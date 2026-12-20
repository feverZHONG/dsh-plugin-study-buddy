import test from 'node:test'
import assert from 'node:assert/strict'
import { chunkSources, normalizeExplanation, normalizeGeneratedCourse, normalizeSources } from '../lib/course.js'
import { gradeResponse, applySelfAssessment } from '../lib/grading.js'

const raw = {
  title: 'Title from model',
  description: 'A test course',
  nodes: [
    { key: 'chapter', parentKey: null, title: 'Memory', summary: 'Memory changes with retrieval.', sourceIds: ['src-1-c0'], explanation: [{ type: 'steps', title: 'Loop', items: ['Read', 'Recall', 'Check'] }],
      questions: [{ type: 'single', prompt: 'What helps recall?', options: ['Rereading only', 'Retrieval practice', 'Highlighting'], answer: 1, explanation: 'Retrieval strengthens access.', sourceIds: ['src-1-c0'] }] },
    { key: 'spacing', parentKey: 'chapter', title: 'Spacing', summary: 'Space reviews out.', sourceIds: ['src-1-c0', 'fake'],
      flashcard: { front: 'What grows after success?', back: 'The interval' },
      questions: [
        { type: 'multiple', prompt: 'Select all', options: ['A', 'B', 'C'], answer: [0, 2], explanation: 'A and C.', sourceIds: ['src-1-c0'] },
        { type: 'truefalse', prompt: 'Intervals stay fixed.', answer: false, explanation: 'They adapt.' },
        { type: 'fill', prompt: 'Reviews are ___ apart.', answer: 'spaced', accepted: ['spread'], explanation: 'Spacing is the point.' },
        { type: 'short', prompt: 'Explain spacing.', answer: 'Spreading retrieval over time.', explanation: 'Look for time and retrieval.' },
        { type: 'unknown', prompt: 'Dropped', options: ['x', 'y'], answer: 0 },
      ] },
  ],
}

test('chunking keeps stable passage ids and source offsets', () => {
  const { sources, total } = normalizeSources([{ name: 'notes.md', kind: 'markdown', text: '# Topic\n\nFirst paragraph.\n\nSecond paragraph.' }])
  assert.equal(total, sources[0].text.length)
  const chunks = chunkSources(sources)
  assert.ok(chunks.length >= 1)
  assert.equal(chunks[0].id, 'src-1-c0')
  assert.match(chunks.map(chunk => chunk.text).join('\n'), /First paragraph/)
  for (const chunk of chunks) {
    assert.ok(chunk.start >= 0 && chunk.end <= sources[0].text.length)
    assert.ok(chunk.text.length <= 1800)
  }
})

test('source normalization enforces count and text character limits', () => {
  assert.throws(() => normalizeSources([]), /at least one source/i)
  assert.throws(() => normalizeSources([{ text: '   ' }]), /no readable text/i)
  assert.throws(() => normalizeSources(Array.from({ length: 11 }, (_, i) => ({ name: `${i}.txt`, text: 'x' }))), /at most 10 sources/i)
})

test('explanation blocks drop unsupported HTML-shaped content and empty tables', () => {
  const blocks = normalizeExplanation([
    { type: 'text', text: 'Plain' }, { type: 'script', text: 'alert(1)' },
    { type: 'table', headers: ['A', 'B'], rows: [['1', '2'], ['only one']] },
    { type: 'flow', title: 'Flow', items: ['one', 'two'] },
  ])
  assert.deepEqual(blocks.map(block => block.type), ['text', 'table', 'flow'])
  assert.equal(blocks[1].rows.length, 1)
})

test('model draft normalizes all supported question types and keeps only real citations', () => {
  const { sources } = normalizeSources([{ name: 'notes.md', text: 'Memory changes with retrieval. Spacing helps.' }])
  const chunks = chunkSources(sources)
  const course = normalizeGeneratedCourse(raw, { sources, title: 'Requested title', language: 'en' }, chunks)
  assert.equal(course.title, 'Title from model')
  assert.equal(course.nodes.length, 2)
  assert.equal(course.nodes.find(node => node.title === 'Memory').parentId, null)
  const spacing = course.nodes.find(node => node.title === 'Spacing')
  assert.equal(spacing.parentId, course.nodes.find(node => node.title === 'Memory').id)
  assert.deepEqual(spacing.sourceIds, ['src-1-c0'])
  assert.deepEqual(course.questions.map(question => question.type).sort(), ['fill', 'multi', 'short', 'single', 'truefalse'])
  assert.equal(course.questions.find(question => question.type === 'multi').answer.join(''), 'ac')
  assert.equal(course.cards.length, 2)
})

test('model output with a cycle or no questions is rejected', () => {
  const { sources } = normalizeSources([{ name: 'notes.md', text: 'Memory changes with retrieval.' }])
  const chunks = chunkSources(sources)
  assert.throws(() => normalizeGeneratedCourse({ nodes: [{ key: 'a', parentKey: 'b', title: 'A', questions: [] }, { key: 'b', parentKey: 'a', title: 'B', questions: [] }] }, { sources }, chunks), /cycle/i)
  assert.throws(() => normalizeGeneratedCourse({ nodes: [{ key: 'a', parentKey: null, title: 'A', summary: 'x' }] }, { sources }, chunks), /no usable questions/i)
  assert.throws(() => normalizeGeneratedCourse({ nodes: 'bad' }, { sources }, chunks), /readable course structure/i)
})

test('objective grading is local and short answers wait for self assessment', () => {
  const single = { type: 'single', options: [{ id: 'a', text: 'One' }, { id: 'b', text: 'Two' }], answer: 'b' }
  assert.equal(gradeResponse(single, 'b').outcome, 'correct')
  assert.equal(gradeResponse(single, 'a').outcome, 'incorrect')
  const multi = { type: 'multi', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], answer: ['a', 'c'] }
  assert.equal(gradeResponse(multi, ['c', 'a']).outcome, 'correct')
  assert.equal(gradeResponse(multi, ['a']).outcome, 'incorrect')
  assert.equal(gradeResponse({ type: 'truefalse', answer: 'false' }, 'false').outcome, 'correct')
  const fill = { type: 'fill', answer: ['Spaced repetition', 'spreading'] }
  assert.equal(gradeResponse(fill, '  spaced   REPETITION ').outcome, 'correct')
  assert.equal(gradeResponse(fill, 'massed').outcome, 'incorrect')
  const short = gradeResponse({ type: 'short', answer: 'Reference' }, 'My explanation')
  assert.equal(short.outcome, 'pending')
  assert.equal(short.correct, null)
  assert.equal(short.requiresSelfAssessment, true)
  assert.equal(applySelfAssessment('pending', 'partial').outcome, 'partial')
  assert.equal(applySelfAssessment('pending', 'got').outcome, 'correct')
})
