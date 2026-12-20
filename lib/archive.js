import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { ApiError } from './errors.js'
import { isRecord } from './util.js'
import { ARCHIVE_FORMAT, ARCHIVE_FORMAT_VERSION, ARCHIVE_MAX_BYTES, PACKAGE_NAME, QUESTION_TYPES, STATE_SCHEMA_VERSION } from '../shared/contract.js'
import { makePublicState } from './domain.js'

/** Local, complete snapshot format. Version 1 intentionally accepts only state schema 4. */
export const ARCHIVE_PREVIEW_TTL_MS = 10 * 60 * 1000

const PACKAGE_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const DIGEST = /^[a-f0-9]{64}$/
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const COURSE_KEYS = new Set([
  'id', 'origin', 'packId', 'packRevision', 'updatedForVersion', 'contentLocale', 'changeSummary',
  'title', 'description', 'goal', 'language', 'weeklyGoal', 'revision', 'createdAt', 'updatedAt',
  'sources', 'chunks', 'nodes', 'questions', 'cards', 'sessions', 'attempts', 'reviews',
  'retellSessions', 'retellAttempts', 'retellSchedules', 'retired',
])

function invalid(detail) {
  throw new ApiError(400, 'invalid-archive', `Archive is invalid: ${detail}`)
}

function requireValue(condition, detail) {
  if (!condition) invalid(detail)
}

function string(value, label, { optional = false, nonEmpty = false } = {}) {
  if (optional && value === undefined) return
  requireValue(typeof value === 'string' && (!nonEmpty || value.trim().length > 0), `${label} must be a${nonEmpty ? ' non-empty' : ''} string`)
}

function integer(value, label, minimum = 0) {
  requireValue(Number.isInteger(value) && value >= minimum, `${label} must be an integer >= ${minimum}`)
}

function timestamp(value, label) {
  requireValue(typeof value === 'string' && ISO.test(value) && !Number.isNaN(Date.parse(value)), `${label} must be an ISO timestamp`)
}

function record(value, label) {
  requireValue(isRecord(value), `${label} must be an object`)
  return value
}

function array(value, label) {
  requireValue(Array.isArray(value), `${label} must be an array`)
  return value
}

function strings(value, label) {
  array(value, label)
  requireValue(value.every(item => typeof item === 'string'), `${label} must contain strings`)
  return value
}

function scanKeys(value, label = 'payload') {
  if (value === null || typeof value !== 'object') return
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanKeys(item, `${label}[${index}]`))
    return
  }
  for (const key of Object.keys(value)) {
    requireValue(!['__proto__', 'prototype', 'constructor'].includes(key), `${label} contains an unsafe key`)
    scanKeys(value[key], `${label}.${key}`)
  }
}

/** JSON with object keys sorted, used only for hashing and state comparisons. */
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite number in canonical JSON')
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`
  }
  throw new Error(`Unsupported value in canonical JSON: ${typeof value}`)
}

function digestOf(value) {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex')
}

/** Fingerprint the learner-visible state, excluding only the host's private one-slot undo metadata. */
export function stateFingerprint(state) {
  return digestOf({ schemaVersion: state.schemaVersion, courses: state.courses })
}

function plainState(state) {
  record(state, 'state')
  requireValue(state.schemaVersion === STATE_SCHEMA_VERSION, `state schemaVersion must be ${STATE_SCHEMA_VERSION}`)
  array(state.courses, 'state.courses')
  return JSON.parse(JSON.stringify({ schemaVersion: state.schemaVersion, courses: state.courses }))
}

function assertIds(items, label) {
  const seen = new Set()
  items.forEach((item, index) => {
    string(item.id, `${label}[${index}].id`, { nonEmpty: true })
    requireValue(!seen.has(item.id), `${label} contains duplicate id ${item.id}`)
    seen.add(item.id)
  })
  return seen
}

function validateCourse(course, index) {
  const path = `courses[${index}]`
  record(course, path)
  for (const key of Object.keys(course)) requireValue(COURSE_KEYS.has(key), `${path} has unsupported field ${key}`)
  string(course.id, `${path}.id`, { nonEmpty: true })
  requireValue(course.origin === 'user' || course.origin === 'builtin', `${path}.origin must be user or builtin`)
  string(course.title, `${path}.title`, { nonEmpty: true })
  string(course.description, `${path}.description`)
  string(course.goal, `${path}.goal`)
  string(course.language, `${path}.language`, { nonEmpty: true })
  requireValue([3, 5, 7].includes(course.weeklyGoal), `${path}.weeklyGoal must be 3, 5, or 7`)
  integer(course.revision, `${path}.revision`, 1)
  timestamp(course.createdAt, `${path}.createdAt`)
  timestamp(course.updatedAt, `${path}.updatedAt`)
  if (course.origin === 'builtin') {
    string(course.packId, `${path}.packId`, { nonEmpty: true })
    integer(course.packRevision, `${path}.packRevision`, 1)
    string(course.updatedForVersion, `${path}.updatedForVersion`, { nonEmpty: true })
    string(course.contentLocale, `${path}.contentLocale`, { nonEmpty: true })
    string(course.changeSummary, `${path}.changeSummary`)
  }

  const sources = array(course.sources, `${path}.sources`)
  const chunks = array(course.chunks, `${path}.chunks`)
  const nodes = array(course.nodes, `${path}.nodes`)
  const questions = array(course.questions, `${path}.questions`)
  const cards = array(course.cards, `${path}.cards`)
  const sessions = array(course.sessions, `${path}.sessions`)
  const attempts = array(course.attempts, `${path}.attempts`)
  const reviews = array(course.reviews, `${path}.reviews`)
  const retellSessions = array(course.retellSessions, `${path}.retellSessions`)
  const retellAttempts = array(course.retellAttempts, `${path}.retellAttempts`)
  // Courses created before retired-content versioning may not have this field.
  // The live normalizer leaves it absent, so archive v1 preserves that shape.
  const retired = course.retired === undefined ? {} : record(course.retired, `${path}.retired`)

  sources.forEach((source, i) => {
    record(source, `${path}.sources[${i}]`)
    string(source.id, `${path}.sources[${i}].id`, { nonEmpty: true })
    string(source.name, `${path}.sources[${i}].name`)
    string(source.text, `${path}.sources[${i}].text`)
  })
  const sourceIds = assertIds(sources, `${path}.sources`)
  chunks.forEach((chunk, i) => {
    record(chunk, `${path}.chunks[${i}]`)
    string(chunk.id, `${path}.chunks[${i}].id`, { nonEmpty: true })
    string(chunk.sourceId, `${path}.chunks[${i}].sourceId`, { nonEmpty: true })
    string(chunk.text, `${path}.chunks[${i}].text`)
    integer(chunk.index, `${path}.chunks[${i}].index`)
    integer(chunk.start, `${path}.chunks[${i}].start`)
    integer(chunk.end, `${path}.chunks[${i}].end`)
    requireValue(sourceIds.has(chunk.sourceId), `${path}.chunks[${i}] references an unknown source`)
  })
  assertIds(chunks, `${path}.chunks`)

  nodes.forEach((node, i) => {
    record(node, `${path}.nodes[${i}]`)
    string(node.id, `${path}.nodes[${i}].id`, { nonEmpty: true })
    requireValue(node.parentId === null || typeof node.parentId === 'string', `${path}.nodes[${i}].parentId must be a string or null`)
    string(node.title, `${path}.nodes[${i}].title`)
    string(node.summary, `${path}.nodes[${i}].summary`)
    strings(node.sourceIds, `${path}.nodes[${i}].sourceIds`)
    array(node.explanation, `${path}.nodes[${i}].explanation`)
    record(node.flashcard, `${path}.nodes[${i}].flashcard`)
    string(node.flashcard.front, `${path}.nodes[${i}].flashcard.front`)
    string(node.flashcard.back, `${path}.nodes[${i}].flashcard.back`)
    integer(node.order, `${path}.nodes[${i}].order`)
    if (node.parentId !== null) requireValue(typeof node.parentId === 'string' && node.parentId !== node.id, `${path}.nodes[${i}] has an invalid parent`)
  })
  const nodeIds = assertIds(nodes, `${path}.nodes`)
  for (const node of nodes) {
    if (node.parentId === null) continue
    requireValue(nodeIds.has(node.parentId), `${path}.nodes references an unknown parent`)
    let cursor = node
    const seen = new Set([node.id])
    while (cursor.parentId !== null) {
      requireValue(!seen.has(cursor.parentId), `${path}.nodes contains a parent cycle`)
      seen.add(cursor.parentId)
      cursor = nodes.find(item => item.id === cursor.parentId)
    }
  }

  questions.forEach((question, i) => {
    const at = `${path}.questions[${i}]`
    record(question, at)
    string(question.id, `${at}.id`, { nonEmpty: true })
    string(question.nodeId, `${at}.nodeId`, { nonEmpty: true })
    requireValue(nodeIds.has(question.nodeId), `${at} references an unknown node`)
    requireValue(QUESTION_TYPES.includes(question.type), `${at}.type is unsupported`)
    string(question.prompt, `${at}.prompt`)
    array(question.options, `${at}.options`)
    question.options.forEach((option, j) => {
      record(option, `${at}.options[${j}]`)
      string(option.id, `${at}.options[${j}].id`, { nonEmpty: true })
      string(option.text, `${at}.options[${j}].text`)
    })
    strings(question.sourceIds, `${at}.sourceIds`)
    string(question.explanation, `${at}.explanation`)
    // Pre-versioning user courses may omit order/semanticVersion; domain treats
    // absent semanticVersion as 1. Preserve that raw shape, validate only if set.
    if (question.order !== undefined) integer(question.order, `${at}.order`)
    if (question.semanticVersion !== undefined) integer(question.semanticVersion, `${at}.semanticVersion`, 1)
    if (question.active !== undefined) requireValue(typeof question.active === 'boolean', `${at}.active must be boolean`)
  })
  assertIds(questions, `${path}.questions`)

  cards.forEach((card, i) => {
    const at = `${path}.cards[${i}]`
    record(card, at)
    string(card.id, `${at}.id`, { nonEmpty: true })
    string(card.nodeId, `${at}.nodeId`, { nonEmpty: true })
    requireValue(nodeIds.has(card.nodeId), `${at} references an unknown node`)
    string(card.front, `${at}.front`)
    string(card.back, `${at}.back`)
    string(card.createdAt, `${at}.createdAt`, { optional: true })
    requireValue(card.fsrs === null || card.fsrs === undefined || isRecord(card.fsrs), `${at}.fsrs must be an object or null`)
    requireValue(card.due === null || card.due === undefined || typeof card.due === 'string', `${at}.due must be a string or null`)
    if (typeof card.due === 'string') timestamp(card.due, `${at}.due`)
  })
  assertIds(cards, `${path}.cards`)

  sessions.forEach((session, i) => {
    const at = `${path}.sessions[${i}]`
    record(session, at)
    string(session.id, `${at}.id`, { nonEmpty: true })
    string(session.mode, `${at}.mode`, { nonEmpty: true })
    requireValue(session.nodeId === null || typeof session.nodeId === 'string', `${at}.nodeId must be a string or null`)
    strings(session.questionIds, `${at}.questionIds`)
    timestamp(session.createdAt, `${at}.createdAt`)
    requireValue(session.endedAt === null || typeof session.endedAt === 'string', `${at}.endedAt must be a string or null`)
    if (typeof session.endedAt === 'string') timestamp(session.endedAt, `${at}.endedAt`)
  })
  const sessionIds = assertIds(sessions, `${path}.sessions`)

  attempts.forEach((attempt, i) => {
    const at = `${path}.attempts[${i}]`
    record(attempt, at)
    string(attempt.id, `${at}.id`, { nonEmpty: true })
    string(attempt.sessionId, `${at}.sessionId`, { nonEmpty: true })
    requireValue(sessionIds.has(attempt.sessionId), `${at} references an unknown session`)
    string(attempt.questionId, `${at}.questionId`, { nonEmpty: true })
    string(attempt.nodeId, `${at}.nodeId`, { nonEmpty: true })
    string(attempt.outcome, `${at}.outcome`, { nonEmpty: true })
    timestamp(attempt.at, `${at}.at`)
    requireValue(typeof attempt.correct === 'boolean', `${at}.correct must be boolean`)
  })
  assertIds(attempts, `${path}.attempts`)

  reviews.forEach((review, i) => {
    const at = `${path}.reviews[${i}]`
    record(review, at)
    string(review.id, `${at}.id`, { nonEmpty: true })
    string(review.cardId, `${at}.cardId`, { nonEmpty: true })
    string(review.nodeId, `${at}.nodeId`, { nonEmpty: true })
    string(review.rating, `${at}.rating`, { nonEmpty: true })
    timestamp(review.at, `${at}.at`)
  })
  assertIds(reviews, `${path}.reviews`)

  retellSessions.forEach((session, i) => {
    const at = `${path}.retellSessions[${i}]`
    record(session, at)
    string(session.id, `${at}.id`, { nonEmpty: true })
    string(session.nodeId, `${at}.nodeId`, { nonEmpty: true })
    integer(session.nodeVersion, `${at}.nodeVersion`, 1)
    requireValue(['active', 'completed', 'abandoned'].includes(session.status), `${at}.status is unsupported`)
    timestamp(session.startedAt, `${at}.startedAt`)
    if (typeof session.endedAt === 'string') timestamp(session.endedAt, `${at}.endedAt`)
    requireValue(['cold', 'targeted', 'variant'].includes(session.mode), `${at}.mode is unsupported`)
    strings(session.focusGapIds, `${at}.focusGapIds`)
    if (session.verifiedGapIds !== undefined) strings(session.verifiedGapIds, `${at}.verifiedGapIds`)
    if (session.variantCue !== undefined) string(session.variantCue, `${at}.variantCue`)
    if (session.variantSource !== undefined) requireValue(['authored', 'derived'].includes(session.variantSource), `${at}.variantSource is unsupported`)
    if (session.mode === 'variant') {
      strings(session.verifiedGapIds, `${at}.verifiedGapIds`)
      requireValue(session.verifiedGapIds.length > 0, `${at}.verifiedGapIds must not be empty`)
      string(session.variantCue, `${at}.variantCue`, { nonEmpty: true })
      requireValue(['authored', 'derived'].includes(session.variantSource), `${at}.variantSource is unsupported`)
    }
    integer(session.startRevision, `${at}.startRevision`, 1)
    string(session.prompt, `${at}.prompt`)
    if (session.rating !== undefined) string(session.rating, `${at}.rating`)
  })
  const retellSessionIds = assertIds(retellSessions, `${path}.retellSessions`)

  retellAttempts.forEach((attempt, i) => {
    const at = `${path}.retellAttempts[${i}]`
    record(attempt, at)
    string(attempt.id, `${at}.id`, { nonEmpty: true })
    string(attempt.submissionId, `${at}.submissionId`, { optional: true })
    string(attempt.sessionId, `${at}.sessionId`, { nonEmpty: true })
    requireValue(retellSessionIds.has(attempt.sessionId), `${at} references an unknown retell session`)
    string(attempt.nodeId, `${at}.nodeId`, { nonEmpty: true })
    integer(attempt.nodeVersion, `${at}.nodeVersion`, 1)
    integer(attempt.index, `${at}.index`)
    string(attempt.text, `${at}.text`)
    timestamp(attempt.createdAt, `${at}.createdAt`)
    requireValue(['waiting', 'failed', 'assessed'].includes(attempt.status), `${at}.status is unsupported`)
    if (attempt.status === 'assessed') {
      record(attempt.evaluation, `${at}.evaluation`)
      array(attempt.evaluation.gaps, `${at}.evaluation.gaps`)
      if (attempt.evaluatedAt !== undefined) timestamp(attempt.evaluatedAt, `${at}.evaluatedAt`)
    } else {
      requireValue(attempt.evaluation === undefined || attempt.evaluation === null, `${at} has feedback while not assessed`)
    }
    if (attempt.errorCode !== undefined) string(attempt.errorCode, `${at}.errorCode`)
  })
  assertIds(retellAttempts, `${path}.retellAttempts`)

  record(course.retellSchedules, `${path}.retellSchedules`)
  for (const [nodeId, schedule] of Object.entries(course.retellSchedules)) {
    const at = `${path}.retellSchedules[${nodeId}]`
    record(schedule, at)
    if (schedule.version !== undefined) integer(schedule.version, `${at}.version`, 1)
    record(schedule.fsrs, `${at}.fsrs`)
    timestamp(schedule.due, `${at}.due`)
    if (schedule.lastRetellAt !== undefined) timestamp(schedule.lastRetellAt, `${at}.lastRetellAt`)
  }

  for (const key of Object.keys(retired)) {
    requireValue(['nodes', 'questions', 'cards', 'chunks', 'sources'].includes(key), `${path}.retired has unsupported field ${key}`)
    const list = array(retired[key], `${path}.retired.${key}`)
    list.forEach((item, i) => {
      record(item, `${path}.retired.${key}[${i}]`)
      string(item.id, `${path}.retired.${key}[${i}].id`, { nonEmpty: true })
    })
  }
}

/** Validate a parsed state without relaxing it through the store's forgiving normalizer. */
export function validateArchiveState(state, expectedSchema = STATE_SCHEMA_VERSION) {
  record(state, 'payload')
  requireValue(Object.keys(state).every(key => ['schemaVersion', 'courses'].includes(key)), 'payload has unsupported fields')
  requireValue(state.schemaVersion === expectedSchema, `only schemaVersion ${expectedSchema} is supported by this archive version`)
  array(state.courses, 'payload.courses')
  requireValue(state.courses.length <= 10000, 'payload has too many courses')
  scanKeys(state)
  state.courses.forEach(validateCourse)
  assertIds(state.courses, 'courses')
  requireValue(state.courses.filter(course => course.origin === 'builtin').length <= 1, 'payload has more than one built-in course')
  return state
}

export function buildArchive(state, { now = new Date().toISOString() } = {}) {
  let payload
  try {
    payload = plainState(state)
    validateArchiveState(payload)
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(500, 'archive-export-failed', 'The local study state could not be archived.')
  }
  const archive = {
    format: ARCHIVE_FORMAT,
    formatVersion: ARCHIVE_FORMAT_VERSION,
    createdAt: now,
    createdBy: { package: PACKAGE_NAME, version: PACKAGE_VERSION },
    payload,
    integrity: { algorithm: 'sha256', digest: digestOf(payload) },
  }
  if (Buffer.byteLength(JSON.stringify(archive), 'utf8') > ARCHIVE_MAX_BYTES) {
    throw new ApiError(413, 'archive-too-large', 'This study archive exceeds the local export size limit.')
  }
  return archive
}

/** Parse an uploaded file as UTF-8 JSON and verify format, version, integrity and state shape. */
export function parseArchive(input) {
  let text
  if (Buffer.isBuffer(input)) {
    if (input.byteLength > ARCHIVE_MAX_BYTES) throw new ApiError(413, 'archive-too-large', 'This study archive exceeds the upload size limit.')
    text = input.toString('utf8')
  } else if (typeof input === 'string') {
    if (Buffer.byteLength(input, 'utf8') > ARCHIVE_MAX_BYTES) throw new ApiError(413, 'archive-too-large', 'This study archive exceeds the upload size limit.')
    text = input
  } else invalid('file content is missing')
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  let archive
  try { archive = JSON.parse(text) } catch { invalid('file is not JSON') }
  try {
    record(archive, 'archive')
    requireValue(archive.format === ARCHIVE_FORMAT, 'file is not a study buddy archive')
    if (archive.formatVersion !== ARCHIVE_FORMAT_VERSION && archive.formatVersion !== 1) {
      throw new ApiError(400, 'unsupported-archive-version', 'This study archive version is not supported by the installed plugin.')
    }
    requireValue(Object.keys(archive).every(key => ['format', 'formatVersion', 'createdAt', 'createdBy', 'payload', 'integrity'].includes(key)), 'archive has unsupported fields')
    timestamp(archive.createdAt, 'createdAt')
    record(archive.createdBy, 'createdBy')
    requireValue(Object.keys(archive.createdBy).every(key => ['package', 'version'].includes(key)), 'createdBy has unsupported fields')
    requireValue(archive.createdBy.package === PACKAGE_NAME, 'archive was created by a different package')
    string(archive.createdBy.version, 'createdBy.version', { nonEmpty: true })
    record(archive.integrity, 'integrity')
    requireValue(Object.keys(archive.integrity).every(key => ['algorithm', 'digest'].includes(key)), 'integrity has unsupported fields')
    requireValue(archive.integrity.algorithm === 'sha256' && DIGEST.test(archive.integrity.digest), 'integrity algorithm or digest is invalid')
    scanKeys(archive.payload)
    let actual
    try { actual = digestOf(archive.payload) } catch { invalid('payload cannot be canonicalized') }
    if (actual !== archive.integrity.digest) {
      throw new ApiError(400, 'archive-integrity-failed', 'The archive failed its integrity check. The file may be damaged or was edited after export.')
    }
    validateArchiveState(archive.payload, archive.formatVersion === 1 ? 4 : STATE_SCHEMA_VERSION)
    return archive
  } catch (error) {
    if (error instanceof ApiError) throw error
    invalid('structure could not be checked')
  }
}

/** Small, trusted projection for the restore preview. The client never trusts archive-supplied counts. */
export function summarizeState(state, now = new Date().toISOString()) {
  const pub = makePublicState(state, now)
  const rawCourses = new Map(state.courses.map(course => [course.id, course]))
  const courses = pub.courses.map(course => {
    const raw = rawCourses.get(course.id)
    return {
      id: course.id,
      title: course.title,
      origin: course.origin,
      revision: course.revision,
      updatedAt: course.updatedAt,
      points: course.stats.totalPoints,
      questions: course.stats.totalQuestions,
      cards: course.cards.length,
      answers: raw.attempts.length,
      retellAnswers: raw.retellAttempts.length,
      pendingMisconceptions: course.stats.misconceptionsPending,
      verifiedMisconceptions: course.stats.misconceptionsVerified,
      activePractice: raw.sessions.filter(session => !session.endedAt).length,
      activeRetell: raw.retellSessions.filter(session => session.status === 'active').length,
    }
  })
  const sum = key => courses.reduce((total, course) => total + course[key], 0)
  return {
    totals: {
      courses: courses.length,
      userCourses: courses.filter(course => course.origin === 'user').length,
      builtinCourses: courses.filter(course => course.origin === 'builtin').length,
      points: sum('points'),
      questions: sum('questions'),
      cards: sum('cards'),
      answers: sum('answers'),
      retellAnswers: sum('retellAnswers'),
      pendingMisconceptions: sum('pendingMisconceptions'),
      verifiedMisconceptions: sum('verifiedMisconceptions'),
      activePractice: sum('activePractice'),
      activeRetell: sum('activeRetell'),
    },
    courses,
  }
}
