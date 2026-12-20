import { randomUUID } from 'node:crypto'
import { ApiError } from './errors.js'
import { cleanText, isRecord, nonEmpty } from './util.js'
import { LIMITS, QUESTION_TYPES } from '../shared/contract.js'

export function normalizeSources(inputs) {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    throw new ApiError(400, 'sources-required', 'Add at least one source before creating a course.')
  }
  if (inputs.length > LIMITS.maxSources) {
    throw new ApiError(413, 'too-many-sources', `A course can contain at most ${LIMITS.maxSources} sources.`)
  }
  let total = 0
  const sources = inputs.map((input, index) => {
    if (!isRecord(input)) throw new ApiError(400, 'invalid-source', 'Source data is invalid.')
    const text = cleanText(String(input.text ?? ''), LIMITS.maxProjectChars + 1)
    if (!text) throw new ApiError(422, 'empty-source', 'A source contains no readable text.')
    total += text.length
    if (total > LIMITS.maxProjectChars) {
      throw new ApiError(413, 'project-too-long', `A project can contain at most ${LIMITS.maxProjectChars.toLocaleString()} characters of extracted text.`)
    }
    return {
      id: `src-${index + 1}`,
      name: nonEmpty(String(input.name ?? ''), 240) || `Source ${index + 1}`,
      kind: nonEmpty(String(input.kind ?? 'text'), 32) || 'text',
      bytes: Math.max(0, Math.min(Number(input.bytes) || 0, LIMITS.maxFileBytes)),
      chars: text.length,
      text,
    }
  })
  return { sources, total }
}

function pushChunk(chunks, source, text, start) {
  const clean = text.trim()
  if (!clean) return
  const offset = start + text.indexOf(clean)
  const index = chunks.filter(chunk => chunk.sourceId === source.id).length
  chunks.push({
    id: `${source.id}-c${index}`,
    sourceId: source.id,
    index,
    text: clean,
    start: offset,
    end: offset + clean.length,
  })
}

/** Split locally into bounded passages. Passage ids are the citation targets. */
export function chunkSources(sources) {
  const chunks = []
  for (const source of sources) {
    let buffer = ''
    let start = 0
    const flush = () => {
      if (buffer.trim()) pushChunk(chunks, source, buffer, start)
      buffer = ''
    }
    const paragraphs = [...source.text.matchAll(/[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g)]
    for (const match of paragraphs) {
      const paragraph = match[0].trim()
      if (!paragraph) continue
      const pStart = match.index + match[0].indexOf(paragraph)
      if (paragraph.length > LIMITS.maxChunkChars) {
        flush()
        let pos = 0
        while (pos < paragraph.length) {
          let end = Math.min(paragraph.length, pos + LIMITS.maxChunkChars)
          if (end < paragraph.length) {
            const breakAt = Math.max(paragraph.lastIndexOf('。', end), paragraph.lastIndexOf('. ', end), paragraph.lastIndexOf('\n', end), paragraph.lastIndexOf(' ', end))
            if (breakAt > pos + Math.floor(LIMITS.maxChunkChars * 0.55)) end = breakAt + 1
          }
          pushChunk(chunks, source, paragraph.slice(pos, end), pStart + pos)
          pos = end
        }
        continue
      }
      if (buffer && buffer.length + paragraph.length + 2 > LIMITS.maxChunkChars) flush()
      if (!buffer) start = pStart
      buffer += `${buffer ? '\n\n' : ''}${paragraph}`
    }
    flush()
  }
  return chunks
}

function stringList(value, maxItems = 30, maxChars = 2000) {
  return (Array.isArray(value) ? value : [])
    .map(item => cleanText(String(item ?? ''), maxChars))
    .filter(Boolean)
    .slice(0, maxItems)
}

export function normalizeExplanation(raw) {
  const blocks = []
  let total = 0
  const blocksRaw = Array.isArray(raw) ? raw : []
  for (const item of blocksRaw.slice(0, 24)) {
    if (!isRecord(item)) continue
    const type = String(item.type ?? '').toLowerCase()
    let block = null
    if (type === 'text' || type === 'callout' || type === 'note') {
      const text = cleanText(String(item.text ?? item.content ?? ''), 8000)
      if (text) block = { type: type === 'text' ? 'text' : 'callout', text }
    } else if (type === 'bullets' || type === 'list' || type === 'steps' || type === 'flow') {
      const items = stringList(item.items ?? item.points, 20, 2000)
      if (items.length > 0) {
        block = {
          type: type === 'list' ? 'bullets' : type === 'flow' ? 'flow' : type === 'steps' ? 'steps' : 'bullets',
          title: cleanText(String(item.title ?? ''), 200),
          items,
        }
      }
    } else if (type === 'table' || type === 'compare') {
      const headers = stringList(item.headers, 6, 200)
      const rows = (Array.isArray(item.rows) ? item.rows : [])
        .slice(0, 30)
        .map(row => stringList(row, headers.length, 1000))
        .filter(row => row.length === headers.length && headers.length >= 2)
      if (headers.length >= 2 && rows.length > 0) block = { type: 'table', title: cleanText(String(item.title ?? ''), 200), headers, rows }
    }
    if (!block) continue
    const size = JSON.stringify(block).length
    if (total + size > LIMITS.maxExplanationChars) break
    total += size
    blocks.push(block)
  }
  return blocks
}

function optionId(index) {
  return String.fromCharCode(97 + index)
}

function normalizeQuestion(raw, node, validChunkIds, order) {
  if (!isRecord(raw)) return null
  const alias = { multiple: 'multi', multi: 'multi', single: 'single', boolean: 'truefalse', judgement: 'truefalse', 'true-false': 'truefalse', completion: 'fill', essay: 'short' }
  let type = String(raw.type ?? '').toLowerCase().trim()
  type = alias[type] ?? type
  if (!QUESTION_TYPES.includes(type)) return null
  const prompt = cleanText(String(raw.prompt ?? raw.question ?? ''), LIMITS.maxQuestionPrompt)
  if (!prompt) return null
  let options = []
  let answer
  if (type === 'single' || type === 'multi') {
    options = (Array.isArray(raw.options) ? raw.options : [])
      .slice(0, LIMITS.maxOptions)
      .map((option, index) => {
        const text = cleanText(String(isRecord(option) ? (option.text ?? option.label ?? option.value ?? '') : option ?? ''), 2000)
        return { id: optionId(index), text }
      })
      .filter(option => option.text)
    if (options.length < 2) return null
    const resolve = (value) => {
      if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < options.length) return options[value].id
      if (typeof value === 'string') {
        const trimmed = value.trim()
        const byId = options.find(option => option.id === trimmed.toLowerCase())
        if (byId) return byId.id
        const byText = options.find(option => option.text === trimmed)
        if (byText) return byText.id
        if (/^\d+$/.test(trimmed) && Number(trimmed) < options.length) return options[Number(trimmed)].id
      }
      return null
    }
    if (type === 'single') {
      const id = resolve(raw.answer ?? raw.correct ?? raw.answerIndex)
      if (!id) return null
      answer = id
    } else {
      const values = Array.isArray(raw.answer ?? raw.correct ?? raw.answers) ? raw.answer ?? raw.correct ?? raw.answers : [raw.answer ?? raw.correct ?? raw.answers]
      const ids = [...new Set(values.map(resolve).filter(Boolean))]
      if (ids.length === 0) return null
      answer = ids
    }
  } else if (type === 'truefalse') {
    options = [{ id: 'true', text: 'true' }, { id: 'false', text: 'false' }]
    const value = raw.answer ?? raw.correct
    if (typeof value === 'boolean') answer = value ? 'true' : 'false'
    else if (typeof value === 'string' && /^(true|false|对|错|正确|错误)$/i.test(value.trim())) {
      answer = /^(true|对|正确)$/i.test(value.trim()) ? 'true' : 'false'
    } else return null
  } else if (type === 'fill') {
    const values = [raw.answer ?? raw.referenceAnswer, ...(Array.isArray(raw.accepted) ? raw.accepted : []), ...(Array.isArray(raw.alternatives) ? raw.alternatives : [])]
    answer = [...new Set(values.map(value => cleanText(String(value ?? ''), 500)).filter(Boolean))].slice(0, 12)
    if (answer.length === 0) return null
  } else {
    const reference = cleanText(String(raw.referenceAnswer ?? raw.answer ?? ''), 5000)
    if (!reference) return null
    answer = reference
  }
  const validIds = new Set(validChunkIds)
  const sourceIds = [...new Set((Array.isArray(raw.sourceIds) ? raw.sourceIds : [])
    .filter(id => typeof id === 'string' && validIds.has(id)))].slice(0, 8)
  return {
    id: randomUUID(),
    nodeId: node.id,
    type,
    prompt,
    options,
    answer,
    explanation: cleanText(String(raw.explanation ?? raw.rationale ?? ''), 6000),
    sourceIds,
    order,
    active: true,
  }
}

/**
 * Validate model output into the internal draft contract. Unknown fields are
 * dropped; unsupported question shapes are skipped rather than half-saved.
 */
export function normalizeGeneratedCourse(raw, input, chunks) {
  if (!isRecord(raw) || !Array.isArray(raw.nodes)) {
    throw new ApiError(502, 'ai-invalid-output', 'The model did not return a readable course structure.')
  }
  const rawNodes = raw.nodes.filter(isRecord).slice(0, LIMITS.maxNodes)
  if (rawNodes.length === 0) throw new ApiError(502, 'ai-invalid-output', 'The model returned no knowledge points.')
  const keyToId = new Map()
  const records = rawNodes.map((item, index) => {
    const key = typeof item.key === 'string' && item.key.trim() ? item.key.trim().slice(0, 80) : `n${index + 1}`
    if (keyToId.has(key)) throw new ApiError(502, 'ai-invalid-output', 'The model returned duplicate knowledge keys.')
    const id = randomUUID()
    keyToId.set(key, id)
    return { item, key, id }
  })
  const validChunkIds = new Set(chunks.map(chunk => chunk.id))
  const nodes = records.map(({ item, key, id }, index) => {
    const title = cleanText(String(item.title ?? ''), 240)
    if (!title) throw new ApiError(502, 'ai-invalid-output', 'A knowledge point has no title.')
    const sourceIds = [...new Set((Array.isArray(item.sourceIds) ? item.sourceIds : [])
      .filter(ref => typeof ref === 'string' && validChunkIds.has(ref)))].slice(0, 12)
    return {
      id,
      parentId: null,
      sourceKey: key,
      title,
      summary: cleanText(String(item.summary ?? ''), 8000),
      thinkPrompt: cleanText(String(item.thinkPrompt ?? item.thinkingPrompt ?? ''), 2000),
      explanation: normalizeExplanation(item.explanation),
      sourceIds,
      flashcard: {
        front: cleanText(String(item.flashcard?.front ?? item.flashcard?.question ?? title), 1200),
        back: cleanText(String(item.flashcard?.back ?? item.flashcard?.answer ?? item.summary ?? ''), 3000),
      },
      order: index,
    }
  })
  const byKey = new Map(records.map(record => [record.key, record]))
  const parentKeys = new Map()
  for (const record of records) {
    const rawParent = record.item.parentKey ?? record.item.parent ?? null
    let parentKey = typeof rawParent === 'string' && byKey.has(rawParent) && rawParent !== record.key ? rawParent : null
    const seen = new Set([record.key])
    let cursor = parentKey
    while (cursor !== null) {
      if (seen.has(cursor)) throw new ApiError(502, 'ai-invalid-output', 'The generated knowledge map contains a cycle.')
      seen.add(cursor)
      cursor = typeof byKey.get(cursor)?.item.parentKey === 'string' && byKey.has(byKey.get(cursor).item.parentKey) ? byKey.get(cursor).item.parentKey : null
    }
    parentKeys.set(record.key, parentKey)
  }
  for (const node of nodes) {
    const parentKey = parentKeys.get(node.sourceKey)
    node.parentId = parentKey ? keyToId.get(parentKey) : null
    delete node.sourceKey
  }
  const questions = []
  records.forEach(({ item, id }, index) => {
    const node = nodes.find(candidate => candidate.id === id)
    const nested = Array.isArray(item.questions) ? item.questions : []
    nested.slice(0, LIMITS.maxQuestionsPerNode).forEach((rawQuestion, qIndex) => {
      const question = normalizeQuestion(rawQuestion, node, validChunkIds, index * 100 + qIndex)
      if (question) questions.push(question)
    })
  })
  if (questions.length === 0) {
    throw new ApiError(502, 'ai-invalid-output', 'The model returned no usable questions. Try another model or a shorter source.')
  }
  const title = cleanText(String(raw.title ?? input.title ?? ''), 200) || (input.language === 'en' ? 'My study course' : '我的学习课程')
  const now = new Date().toISOString()
  return {
    id: randomUUID(),
    title,
    description: cleanText(String(raw.description ?? ''), 2000),
    goal: cleanText(String(input.goal ?? ''), 1000),
    language: input.language === 'en' ? 'en' : 'zh',
    weeklyGoal: 3,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    sources: input.sources,
    chunks,
    nodes,
    questions,
    cards: nodes.filter(node => questions.some(question => question.nodeId === node.id)).map(node => ({
      id: randomUUID(),
      nodeId: node.id,
      front: node.flashcard.front || node.title,
      back: node.flashcard.back || node.summary || node.title,
      fsrs: null,
      due: null,
      createdAt: now,
    })),
    sessions: [],
    attempts: [],
    reviews: [],
  }
}

export function prepareGeneration(rawText, input) {
  let raw
  try {
    raw = JSON.parse(rawText)
  } catch {
    throw new ApiError(502, 'ai-invalid-output', 'The model response was not valid JSON.')
  }
  const { sources } = normalizeSources(input.sources)
  const chunks = chunkSources(sources)
  return normalizeGeneratedCourse(raw, { ...input, sources }, chunks)
}
