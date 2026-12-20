import { readFileSync } from 'node:fs'
import { chunkSources, normalizeExplanation, normalizeSources } from './course.js'
import { LIMITS, QUESTION_TYPES } from '../shared/contract.js'
import { cleanText, isRecord } from './util.js'

const BUILTIN_PATH = new URL('../content/builtin/foundations.json', import.meta.url)
const BUILTIN_LOCK = new Set(['zh', 'en'])
let cachedPack

function fail(message) {
  throw new Error(`Built-in course pack is invalid: ${message}`)
}

function localized(value, locale) {
  if (Array.isArray(value)) return value.map(item => localized(item, locale))
  if (!isRecord(value)) return value
  const keys = Object.keys(value)
  if (keys.length > 0 && keys.every(key => key === 'zh' || key === 'en')
    && keys.some(key => typeof value[key] === 'string')) {
    return value[locale] ?? value.zh
  }
  const result = {}
  for (const [key, item] of Object.entries(value)) result[key] = localized(item, locale)
  return result
}

function stableId(value, prefix) {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}[a-z0-9][a-z0-9-]*$`).test(value)) {
    fail(`id "${String(value)}" must start with ${prefix} and use lowercase letters, digits, or hyphens`)
  }
  return value
}

function localizedText(value, field) {
  const text = cleanText(String(value ?? ''), 100_000)
  if (!text) fail(`${field} is empty`)
  return text
}

function versionNumber(value, field) {
  if (!Number.isInteger(value) || value < 1) fail(`${field} must be a positive integer`)
  return value
}

function materializeQuestion(raw, node, validChunkIds, index) {
  if (!isRecord(raw)) fail(`question ${index + 1} is not an object`)
  const id = stableId(raw.id, 'q-')
  const type = String(raw.type ?? '')
  if (!QUESTION_TYPES.includes(type)) fail(`${id} has unsupported type ${type}`)
  const prompt = localizedText(raw.prompt, `${id}.prompt`)
  const sourceIds = Array.isArray(raw.sourceIds) ? raw.sourceIds : []
  if (sourceIds.some(sourceId => typeof sourceId !== 'string' || !validChunkIds.has(sourceId))) {
    fail(`${id} cites a passage that does not exist`)
  }
  let options = []
  let answer
  if (type === 'single' || type === 'multi') {
    if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > LIMITS.maxOptions) {
      fail(`${id} has an invalid option count`)
    }
    const ids = new Set()
    options = raw.options.map(option => {
      if (!isRecord(option)) fail(`${id} has a non-object option`)
      if (typeof option.id !== 'string' || !/^[a-z]$/.test(option.id) || ids.has(option.id)) fail(`${id} has an invalid or duplicate option id`)
      ids.add(option.id)
      return { id: option.id, text: localizedText(option.text, `${id}.option.${option.id}`) }
    })
    if (type === 'single') {
      if (typeof raw.answer !== 'string' || !ids.has(raw.answer)) fail(`${id} has an unknown single-choice answer`)
      answer = raw.answer
    } else {
      if (!Array.isArray(raw.answer) || raw.answer.length === 0 || raw.answer.some(item => typeof item !== 'string' || !ids.has(item))) {
        fail(`${id} has an invalid multiple-choice answer`)
      }
      answer = [...new Set(raw.answer)]
    }
  } else if (type === 'truefalse') {
    if (raw.answer !== 'true' && raw.answer !== 'false') fail(`${id} must answer "true" or "false"`)
    options = [{ id: 'true', text: 'true' }, { id: 'false', text: 'false' }]
    answer = raw.answer
  } else if (type === 'fill') {
    const values = Array.isArray(raw.answer) ? raw.answer : [raw.answer]
    answer = [...new Set(values.map(item => typeof item === 'string' ? item.trim() : '').filter(Boolean))]
    if (answer.length === 0) fail(`${id} has no accepted fill answer`)
  } else {
    if (typeof raw.answer !== 'string' || raw.answer.trim().length === 0) fail(`${id} has no short-answer reference`)
    answer = raw.answer.trim()
  }
  return {
    id,
    nodeId: node.id,
    type,
    prompt,
    options,
    answer,
    explanation: cleanText(String(raw.explanation ?? ''), 6_000),
    sourceIds: [...new Set(sourceIds)],
    order: index,
    active: true,
    semanticVersion: versionNumber(raw.semanticVersion, `${id}.semanticVersion`),
  }
}

/**
 * Turn the bundled bilingual pack into the same stored course shape as a user
 * course, keeping deterministic ids and semantic versions for future updates.
 */
export function materializeBuiltinPack(pack, locale, now = new Date().toISOString()) {
  if (!isRecord(pack) || pack.schemaVersion !== 1) fail('schemaVersion must be 1')
  if (!isRecord(pack.content)) fail('content is missing')
  const lang = BUILTIN_LOCK.has(locale) ? locale : 'zh'
  const content = localized(pack.content, lang)
  const packId = String(pack.packId ?? '').trim()
  if (!/^[a-z0-9][a-z0-9-]*$/.test(packId)) fail('packId is invalid')
  const packRevision = versionNumber(pack.packRevision, 'packRevision')
  if (typeof pack.updatedForVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(pack.updatedForVersion)) fail('updatedForVersion must be semver')
  const title = cleanText(String(content.title ?? ''), 200)
  if (!title) fail('title is empty')
  const rawSources = Array.isArray(content.sources) ? content.sources : []
  if (rawSources.length === 0) fail('no sources')
  const sourceIds = new Set()
  const sourceInputs = rawSources.map((source, index) => {
    if (!isRecord(source)) fail(`source ${index + 1} is not an object`)
    const id = stableId(source.id, 'src-')
    if (sourceIds.has(id)) fail(`duplicate source id ${id}`)
    sourceIds.add(id)
    if (id !== `src-${index + 1}`) fail('source ids must be ordered src-1, src-2, …')
    return {
      name: localizedText(source.name, `${id}.name`).slice(0, 240),
      kind: cleanText(String(source.kind ?? 'handbook'), 32) || 'handbook',
      text: localizedText(source.text, `${id}.text`),
    }
  })
  const { sources } = normalizeSources(sourceInputs)
  for (const source of sources) source.bytes = Buffer.byteLength(source.text, 'utf8')
  const chunks = chunkSources(sources)
  const validChunkIds = new Set(chunks.map(chunk => chunk.id))
  const rawNodes = Array.isArray(content.nodes) ? content.nodes : []
  if (rawNodes.length === 0 || rawNodes.length > LIMITS.maxNodes) fail('node count is outside the allowed range')
  const nodeIds = new Set()
  const nodes = rawNodes.map((raw, index) => {
    if (!isRecord(raw)) fail(`node ${index + 1} is not an object`)
    const id = stableId(raw.id, '')
    if (nodeIds.has(id)) fail(`duplicate node id ${id}`)
    nodeIds.add(id)
    const rawSourceIds = Array.isArray(raw.sourceIds) ? raw.sourceIds : []
    if (rawSourceIds.some(sourceId => !validChunkIds.has(sourceId))) fail(`${id} cites a missing passage`)
    const title = localizedText(raw.title, `${id}.title`).slice(0, 240)
    const variants = Array.isArray(raw.retellVariants)
      ? raw.retellVariants.map((item, variantIndex) => localizedText(item, `${id}.retellVariants[${variantIndex}]`).slice(0, 1_500))
      : []
    return {
      id,
      parentId: raw.parentId === null || raw.parentId === undefined ? null : stableId(raw.parentId, ''),
      title,
      summary: cleanText(String(raw.summary ?? ''), 8_000),
      thinkPrompt: cleanText(String(raw.thinkPrompt ?? ''), 2_000),
      explanation: normalizeExplanation(raw.explanation),
      sourceIds: [...new Set(rawSourceIds)],
      flashcard: isRecord(raw.flashcard)
        ? {
            front: localizedText(raw.flashcard.front, `${id}.flashcard.front`).slice(0, 1_200),
            back: localizedText(raw.flashcard.back, `${id}.flashcard.back`).slice(0, 3_000),
          }
        : { front: '', back: '' },
      order: index,
      semanticVersion: raw.semanticVersion === undefined ? 1 : versionNumber(raw.semanticVersion, `${id}.semanticVersion`),
      retellVersion: raw.retellVersion === undefined ? 1 : versionNumber(raw.retellVersion, `${id}.retellVersion`),
      retellVariants: variants,
      flashcardVersion: raw.flashcardVersion === undefined ? 0 : versionNumber(raw.flashcardVersion, `${id}.flashcardVersion`),
    }
  })
  for (const node of nodes) {
    if (node.parentId !== null && !nodeIds.has(node.parentId)) fail(`${node.id} has a missing parent`)
    const seen = new Set([node.id])
    let parent = node.parentId
    while (parent !== null) {
      if (seen.has(parent)) fail(`${node.id} participates in a cycle`)
      seen.add(parent)
      parent = nodes.find(candidate => candidate.id === parent)?.parentId ?? null
    }
  }
  const children = new Map()
  for (const node of nodes) {
    if (node.parentId !== null) children.set(node.parentId, [...(children.get(node.parentId) ?? []), node.id])
  }
  const rawQuestions = Array.isArray(content.questions) ? content.questions : []
  const questionIds = new Set()
  const questions = rawQuestions.map((raw, index) => {
    const id = stableId(raw?.id, 'q-')
    if (questionIds.has(id)) fail(`duplicate question id ${id}`)
    questionIds.add(id)
    const node = nodes.find(candidate => candidate.id === raw.nodeId)
    if (!node) fail(`${id} references a missing node`)
    return materializeQuestion(raw, node, validChunkIds, index)
  })
  if (questions.length === 0) fail('no questions')
  for (const node of nodes) {
    const own = questions.filter(question => question.nodeId === node.id)
    if (own.length > LIMITS.maxQuestionsPerNode) fail(`${node.id} has too many questions`)
    if ((children.get(node.id)?.length ?? 0) === 0 && own.length === 0) fail(`${node.id} is a leaf without questions`)
  }
  const cards = nodes.filter(node => questions.some(question => question.nodeId === node.id)).map(node => {
    if (node.flashcardVersion < 1 || node.flashcard.front.length === 0 || node.flashcard.back.length === 0) {
      fail(`${node.id} has questions but no complete recall card`)
    }
    return {
      id: `card-${node.id}`,
      nodeId: node.id,
      front: node.flashcard.front,
      back: node.flashcard.back,
      fsrs: null,
      due: null,
      createdAt: now,
      semanticVersion: node.flashcardVersion,
    }
  })
  return {
    id: `builtin-${packId}`,
    origin: 'builtin',
    packId,
    packRevision,
    updatedForVersion: pack.updatedForVersion,
    contentLocale: lang,
    changeSummary: cleanText(String(pack.changeSummary?.[lang] ?? pack.changeSummary?.zh ?? ''), 2_000),
    title,
    description: cleanText(String(content.description ?? ''), 2_000),
    goal: cleanText(String(content.goal ?? ''), 1_000),
    language: lang,
    weeklyGoal: [3, 5, 7].includes(content.weeklyGoal) ? content.weeklyGoal : 3,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    sources,
    chunks,
    nodes,
    questions,
    cards,
    sessions: [],
    attempts: [],
    reviews: [],
    retellSessions: [],
    retellAttempts: [],
    retellSchedules: {},
    retired: { nodes: [], questions: [], cards: [], chunks: [], sources: [] },
  }
}

export function loadBuiltinPack() {
  if (cachedPack === undefined) cachedPack = JSON.parse(readFileSync(BUILTIN_PATH, 'utf8'))
  return cachedPack
}

export function validateBuiltinPack(pack) {
  const zh = materializeBuiltinPack(pack, 'zh', '2026-01-01T00:00:00.000Z')
  const en = materializeBuiltinPack(pack, 'en', '2026-01-01T00:00:00.000Z')
  const shape = course => ({
    nodes: course.nodes.map(node => [node.id, node.parentId, node.retellVersion]),
    questions: course.questions.map(question => [
      question.id,
      question.nodeId,
      question.type,
      question.type === 'short' ? 'reference-answer' : question.answer,
      question.options.map(option => option.id),
    ]),
    cards: course.cards.map(card => [card.id, card.nodeId]),
    sources: course.sources.map(source => source.id),
    chunks: course.chunks.map(chunk => chunk.id),
  })
  if (JSON.stringify(shape(zh)) !== JSON.stringify(shape(en))) fail('zh and en structures or answers differ')
  return { pack, zh, en }
}

export function builtinPackForLocale(locale) {
  const pack = loadBuiltinPack()
  validateBuiltinPack(pack)
  return materializeBuiltinPack(pack, locale)
}

export { localized }
