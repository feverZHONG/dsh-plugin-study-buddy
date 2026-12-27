import { randomInt, randomUUID } from 'node:crypto'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Rating, createEmptyCard, fsrs } from 'ts-fsrs'
import { ApiError } from './errors.js'
import { isRecord } from './util.js'
import { ARCHIVE_FORMAT_VERSION, DELAYED_VARIANT_MS, DOMAIN_NAME, LIMITS, MASTERY, STATE_KEY, STATE_SCHEMA_VERSION } from '../shared/contract.js'
import { applySelfAssessment, gradeResponse } from './grading.js'
import { deriveMisconceptions, deriveMisconceptionsAt, descendants, makePublicState } from './domain.js'
import { loadBuiltinPack, materializeBuiltinPack } from './builtin.js'
import {
  ARCHIVE_PREVIEW_TTL_MS, buildArchive, canonicalJson, parseArchive, stateFingerprint, summarizeState,
} from './archive.js'

const RATINGS = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy }
const ARCHIVE_UNDO_KEY = 'archive:undo'
const ARCHIVE_DIRECTORY_NAME = 'study-buddy'
const ARCHIVE_EXPORT_FOLDER = 'exports'

function emptyState() {
  return { schemaVersion: STATE_SCHEMA_VERSION, courses: [] }
}

function normalizedCourse(course) {
  const retellAttempts = (Array.isArray(course.retellAttempts) ? course.retellAttempts : []).map(attempt => {
    if (!attempt?.evaluation || !Array.isArray(attempt.evaluation.gaps)) return attempt
    return {
      ...attempt,
      evaluation: {
        ...attempt.evaluation,
        gaps: attempt.evaluation.gaps.map(gap => gap?.learnerVerdict === 'accepted'
          ? {
              ...gap,
              learnerVerdictAt: typeof gap.learnerVerdictAt === 'string' ? gap.learnerVerdictAt : null,
              learnerVerdictRevision: Number.isInteger(gap.learnerVerdictRevision) ? gap.learnerVerdictRevision : 0,
              ...(gap.learnerVerifiedAt
                ? { learnerVerifiedRevision: Number.isInteger(gap.learnerVerifiedRevision) ? gap.learnerVerifiedRevision : 0 }
                : {}),
            }
          : gap),
      },
    }
  })
  return {
    ...course,
    origin: course.origin === 'builtin' ? 'builtin' : 'user',
    retellSessions: Array.isArray(course.retellSessions)
      ? course.retellSessions.map(session => ({
          ...session,
          mode: session.mode === 'targeted' ? 'targeted' : session.mode === 'variant' ? 'variant' : 'cold',
          focusGapIds: Array.isArray(session.focusGapIds) ? session.focusGapIds : [],
          verifiedGapIds: Array.isArray(session.verifiedGapIds) ? session.verifiedGapIds : [],
          variantCue: typeof session.variantCue === 'string' ? session.variantCue : '',
          variantSource: session.variantSource === 'authored' ? 'authored' : 'derived',
        }))
      : [],
    retellAttempts,
    retellSchedules: isRecord(course.retellSchedules) ? course.retellSchedules : {},
  }
}

function normalizedState(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.courses)) return emptyState()
  const normalized = {
    schemaVersion: STATE_SCHEMA_VERSION,
    courses: raw.courses.filter(course => isRecord(course) && typeof course.id === 'string')
      .map(normalizedCourse),
  }
  if (isRecord(raw.archiveUndo)) normalized.archiveUndo = raw.archiveUndo
  return normalized
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function reviveFsrs(card) {
  if (!isRecord(card)) return createEmptyCard()
  const copy = { ...card }
  for (const key of ['due', 'last_review']) {
    if (typeof copy[key] === 'string') copy[key] = new Date(copy[key])
  }
  return copy
}

function serializeFsrs(card) {
  const copy = { ...card }
  for (const key of ['due', 'last_review']) {
    if (copy[key] instanceof Date) copy[key] = copy[key].toISOString()
  }
  return copy
}

function shuffle(values) {
  const list = [...values]
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function courseOf(state, courseId) {
  const course = state.courses.find(item => item.id === courseId)
  if (!course) throw new ApiError(404, 'course-not-found', 'Course not found.')
  return course
}

function safeStoredDraft(input) {
  if (!isRecord(input) || !Array.isArray(input.sources) || !Array.isArray(input.chunks)
    || !Array.isArray(input.nodes) || !Array.isArray(input.questions) || !Array.isArray(input.cards)) {
    throw new ApiError(400, 'invalid-course', 'The course draft is incomplete.')
  }
  if (input.nodes.length === 0 || input.questions.length === 0) {
    throw new ApiError(400, 'invalid-course', 'A course needs at least one knowledge point and one question.')
  }
  if (input.sources.length === 0 || input.sources.some(source => !isRecord(source) || typeof source.text !== 'string')) {
    throw new ApiError(400, 'invalid-course', 'The course has no readable sources.')
  }
  if (input.sources.reduce((sum, source) => sum + source.text.length, 0) > LIMITS.maxProjectChars) {
    throw new ApiError(413, 'project-too-long', 'The course exceeds the text limit.')
  }
  const course = clone(input)
  const nodeIds = new Set(course.nodes.map(node => node.id))
  const chunkIds = new Set(course.chunks.map(chunk => chunk.id))
  if (nodeIds.size !== course.nodes.length || course.nodes.some(node => typeof node.id !== 'string')) {
    throw new ApiError(400, 'invalid-course', 'Knowledge node ids are invalid.')
  }
  course.questions = course.questions.filter(question => isRecord(question) && nodeIds.has(question.nodeId) && typeof question.prompt === 'string')
  for (const question of course.questions) {
    question.active = question.active !== false
    question.sourceIds = (Array.isArray(question.sourceIds) ? question.sourceIds : []).filter(id => chunkIds.has(id))
    question.semanticVersion = Number.isInteger(question.semanticVersion) && question.semanticVersion > 0 ? question.semanticVersion : 1
  }
  if (course.questions.length === 0) throw new ApiError(400, 'invalid-course', 'The saved course has no questions.')
  course.nodes = course.nodes.filter(node => nodeIds.has(node.id)).map(node => ({
    ...node,
    retellVersion: Number.isInteger(node.retellVersion) && node.retellVersion > 0 ? node.retellVersion : 1,
  }))
  const now = new Date().toISOString()
  return {
    ...course,
    origin: 'user',
    id: randomUUID(),
    title: String(course.title || 'Study course').slice(0, 200),
    description: String(course.description || '').slice(0, 2000),
    goal: String(course.goal || '').slice(0, 1000),
    language: course.language === 'en' ? 'en' : 'zh',
    weeklyGoal: [3, 5, 7].includes(course.weeklyGoal) ? course.weeklyGoal : 3,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    sessions: [],
    attempts: [],
    reviews: [],
    retellSessions: [],
    retellAttempts: [],
    retellSchedules: {},
    retired: { nodes: [], questions: [], cards: [], chunks: [], sources: [] },
    cards: course.cards.filter(card => nodeIds.has(card.nodeId)).map(card => ({
      id: randomUUID(),
      nodeId: card.nodeId,
      front: String(card.front || '').slice(0, 1200),
      back: String(card.back || '').slice(0, 3000),
      fsrs: null,
      due: null,
      createdAt: now,
      semanticVersion: Number.isInteger(card.semanticVersion) && card.semanticVersion > 0 ? card.semanticVersion : 1,
    })),
  }
}

function archivePush(list, item, versioned = false) {
  const version = Number.isInteger(item?.semanticVersion) ? item.semanticVersion : 1
  const key = versioned ? `${item.id}@${version}` : item.id
  if (!list.some(existing => {
    const existingVersion = Number.isInteger(existing?.semanticVersion) ? existing.semanticVersion : 1
    return (versioned ? `${existing.id}@${existingVersion}` : existing.id) === key
  })) list.push(clone(item))
}

function mergeBuiltinCourse(existing, next, now) {
  const previous = existing.retired ?? {}
  const retired = {
    nodes: clone(previous.nodes ?? []),
    questions: clone(previous.questions ?? []),
    cards: clone(previous.cards ?? []),
    chunks: clone(previous.chunks ?? []),
    sources: clone(previous.sources ?? []),
  }
  const nextNodeIds = new Set(next.nodes.map(node => node.id))
  const nextQuestionIds = new Set(next.questions.map(question => question.id))
  const nextCards = new Map(next.cards.map(card => [card.id, card]))
  const nextChunks = new Set(next.chunks.map(chunk => chunk.id))
  const nextSources = new Set(next.sources.map(source => source.id))
  for (const node of existing.nodes) {
    if (!nextNodeIds.has(node.id)) archivePush(retired.nodes, node)
  }
  for (const question of existing.questions) {
    const replacement = next.questions.find(candidate => candidate.id === question.id)
    if (!replacement || (replacement.semanticVersion ?? 1) !== (question.semanticVersion ?? 1)) {
      archivePush(retired.questions, question, true)
    }
  }
  for (const chunk of existing.chunks) {
    if (!nextChunks.has(chunk.id)) archivePush(retired.chunks, chunk)
  }
  for (const source of existing.sources) {
    if (!nextSources.has(source.id)) archivePush(retired.sources, source)
  }
  const cards = next.cards.map(card => {
    const old = existing.cards.find(candidate => candidate.id === card.id)
    const oldVersion = old?.semanticVersion ?? 1
    if (old && oldVersion !== (card.semanticVersion ?? 1)) archivePush(retired.cards, old, true)
    if (old && oldVersion === (card.semanticVersion ?? 1)) {
      return {
        ...card,
        fsrs: old.fsrs ?? null,
        due: old.due ?? null,
        ...(old.lastReviewedAt === undefined ? {} : { lastReviewedAt: old.lastReviewedAt }),
      }
    }
    return card
  })
  for (const card of existing.cards) {
    const replacement = nextCards.get(card.id)
    if (!replacement) archivePush(retired.cards, card, true)
  }
  const retellSchedules = {}
  for (const [nodeId, schedule] of Object.entries(existing.retellSchedules ?? {})) {
    const replacement = next.nodes.find(node => node.id === nodeId)
    if (replacement && (replacement.retellVersion ?? 1) === (schedule.version ?? 1)) {
      retellSchedules[nodeId] = schedule
    }
  }
  return {
    ...existing,
    ...next,
    id: existing.id,
    origin: 'builtin',
    createdAt: existing.createdAt,
    weeklyGoal: existing.weeklyGoal,
    sessions: existing.sessions,
    attempts: existing.attempts,
    reviews: existing.reviews,
    retellSessions: existing.retellSessions ?? [],
    retellAttempts: existing.retellAttempts ?? [],
    retellSchedules,
    cards,
    retired,
    revision: existing.revision + 1,
    updatedAt: now,
  }
}

function activeWorkAffected(existing, next) {
  const nextNodes = new Map(next.nodes.map(node => [node.id, node]))
  const nextQuestions = new Map(next.questions.map(question => [question.id, question]))
  for (const session of existing.sessions ?? []) {
    if (session.endedAt) continue
    if (session.nodeId !== null && session.nodeId !== undefined && !nextNodes.has(session.nodeId)) return true
    for (const questionId of session.questionIds ?? []) {
      const before = existing.questions.find(question => question.id === questionId)
      const after = nextQuestions.get(questionId)
      if (!before || !after) return true
      if ((before.semanticVersion ?? 1) !== (after.semanticVersion ?? 1)) return true
    }
  }
  for (const session of existing.retellSessions ?? []) {
    if (session.status !== 'active') continue
    const before = existing.nodes.find(node => node.id === session.nodeId)
    const after = nextNodes.get(session.nodeId)
    if (!before || !after) return true
    if ((session.nodeVersion ?? before.retellVersion ?? 1) !== (after.retellVersion ?? 1)) return true
  }
  return false
}

export async function openStudyStore(ctx, options = {}) {
  const domain = await ctx.storageDomain.open({
    name: DOMAIN_NAME,
    version: 1,
    layout: 'single',
    tables: {
      state: {
        valueSchema: {
          parse: normalizedState,
          safeParse(raw) { return { success: true, data: normalizedState(raw) } },
        },
      },
    },
  })
  ctx.effect(() => () => domain.close(), 'study-buddy: close storage domain')
  const table = domain.table('state')
  let state = normalizedState(table.get(STATE_KEY))
  let undoBackup = normalizedState(table.get(ARCHIVE_UNDO_KEY))
  const archivePreviews = new Map()
  let writeChain = Promise.resolve()

  function mutate(change) {
    const job = writeChain.then(async () => {
      const draft = clone(state)
      const result = change(draft)
      const next = normalizedState(result ?? draft)
      await table.put(STATE_KEY, next)
      state = next
      return next
    })
    writeChain = job.then(() => undefined, () => undefined)
    return job
  }

  function snapshot() {
    return makePublicState(state)
  }

  async function syncBuiltin(input = {}) {
    const locale = input?.locale === 'en' ? 'en' : 'zh'
    let materialized
    try {
      materialized = materializeBuiltinPack(options.builtinPack ?? loadBuiltinPack(), locale)
    } catch (error) {
      console.error('study-buddy built-in course pack is invalid:', error instanceof Error ? error.message : error)
      return { ...snapshot(), builtinSync: { packId: '', action: 'error' } }
    }
    let meta = { packId: materialized.packId, action: 'none', previousRevision: null, packRevision: materialized.packRevision }
    await mutate(draft => {
      const index = draft.courses.findIndex(course => course.origin === 'builtin' && course.packId === materialized.packId)
      const existing = index >= 0 ? draft.courses[index] : null
      const revisionChanged = existing !== null && existing.packRevision !== materialized.packRevision
      const localeChanged = existing !== null && existing.contentLocale !== materialized.contentLocale
      if (existing !== null && !revisionChanged && !localeChanged) return draft
      if (existing !== null && activeWorkAffected(existing, materialized)) {
        meta = { ...meta, action: 'deferred', previousRevision: existing.packRevision, packRevision: existing.packRevision }
        return draft
      }
      const now = new Date().toISOString()
      if (existing === null) {
        const seeded = { ...materialized, createdAt: now, updatedAt: now }
        draft.courses.unshift(seeded)
        meta = { ...meta, action: 'seeded' }
        return draft
      }
      const merged = mergeBuiltinCourse(existing, { ...materialized, createdAt: existing.createdAt, updatedAt: now }, now)
      draft.courses[index] = merged
      meta = {
        ...meta,
        action: revisionChanged ? 'updated' : 'localized',
        previousRevision: existing.packRevision,
        previousLocale: existing.contentLocale,
      }
      return draft
    })
    return { ...snapshot(), builtinSync: meta }
  }

  async function resetBuiltin(input) {
    await mutate(draft => {
      const course = courseOf(draft, input?.courseId)
      if (course.origin !== 'builtin') throw new ApiError(400, 'not-builtin-course', 'Only a built-in course can be reset this way.')
      if (input.expectedRevision !== undefined && course.revision !== input.expectedRevision) {
        throw new ApiError(409, 'conflict', 'This course changed in another tab. Reload before resetting it.')
      }
      course.sessions = []
      course.attempts = []
      course.reviews = []
      course.retellSessions = []
      course.retellAttempts = []
      course.retellSchedules = {}
      course.cards = course.cards.map(card => {
        const next = { ...card, fsrs: null, due: null }
        delete next.lastReviewedAt
        return next
      })
      course.revision += 1
      course.updatedAt = new Date().toISOString()
    })
    return snapshot()
  }

  async function createCourse(input) {
    const course = safeStoredDraft(input)
    await mutate(draft => { draft.courses.push(course) })
    return { ...snapshot(), createdCourseId: course.id }
  }

  async function updateCourse(input) {
    const { courseId, expectedRevision } = input
    await mutate(draft => {
      const course = courseOf(draft, courseId)
      if (expectedRevision !== undefined && expectedRevision !== course.revision) {
        throw new ApiError(409, 'conflict', 'This course changed in another tab. Reload before editing.')
      }
      if (course.origin === 'builtin' && (input.title !== undefined || input.goal !== undefined)) {
        throw new ApiError(409, 'builtin-course-readonly', 'The bundled title and goal are updated with the course pack; only the weekly goal can be changed.')
      }
      if (typeof input.title === 'string') {
        const title = input.title.trim().slice(0, 200)
        if (!title) throw new ApiError(400, 'title-required', 'A course needs a title.')
        course.title = title
      }
      if (input.weeklyGoal !== undefined) {
        if (![3, 5, 7].includes(input.weeklyGoal)) throw new ApiError(400, 'invalid-goal', 'Weekly goal must be 3, 5, or 7 days.')
        course.weeklyGoal = input.weeklyGoal
      }
      if (typeof input.goal === 'string') course.goal = input.goal.trim().slice(0, 1000)
      course.revision += 1
      course.updatedAt = new Date().toISOString()
    })
    return snapshot()
  }

  async function deleteCourse(input) {
    await mutate(draft => {
      const index = draft.courses.findIndex(course => course.id === input.courseId)
      if (index < 0) throw new ApiError(404, 'course-not-found', 'Course not found.')
      if (draft.courses[index].origin === 'builtin') {
        throw new ApiError(409, 'builtin-course-readonly', 'A built-in course cannot be deleted. Reset its learning progress instead.')
      }
      if (input.expectedRevision !== undefined && draft.courses[index].revision !== input.expectedRevision) {
        throw new ApiError(409, 'conflict', 'This course changed in another tab. Reload before deleting.')
      }
      draft.courses.splice(index, 1)
    })
    return snapshot()
  }

  async function setQuestionActive(input) {
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      if (course.origin === 'builtin') {
        throw new ApiError(409, 'builtin-course-readonly', 'Questions in a built-in course are managed by its bundled pack.')
      }
      if (input.expectedRevision !== undefined && course.revision !== input.expectedRevision) {
        throw new ApiError(409, 'conflict', 'Reload before changing a question.')
      }
      const question = course.questions.find(item => item.id === input.questionId)
      if (!question) throw new ApiError(404, 'question-not-found', 'Question not found.')
      question.active = input.active !== false
      course.revision += 1
      course.updatedAt = new Date().toISOString()
    })
    return snapshot()
  }

  async function startSession(input) {
    let sessionId
    let created
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      let allowed
      if (input.mode === 'chapter') {
        const rootId = input.nodeId
        if (!rootId || !course.nodes.some(node => node.id === rootId)) throw new ApiError(400, 'node-required', 'Choose a chapter for this test.')
        allowed = descendants(course.nodes, rootId)
      } else if (input.mode === 'quiz' || input.mode === 'weak') {
        const nodeId = input.nodeId
        if (!nodeId || !course.nodes.some(node => node.id === nodeId)) throw new ApiError(400, 'node-required', 'Choose a knowledge point first.')
        allowed = input.mode === 'weak' ? descendants(course.nodes, nodeId) : new Set([nodeId])
      } else if (input.mode === 'review') {
        allowed = null
      } else throw new ApiError(400, 'invalid-mode', 'Unknown practice mode.')
      let pool
      if (input.mode === 'review') {
        const now = new Date().toISOString()
        pool = course.cards.filter(card => !card.suspended && (card.due === null || card.due <= now)).map(card => card.id)
        const count = Math.max(1, Math.min(Number(input.count) || LIMITS.sessionDefaultCount, LIMITS.sessionMaxCount))
        pool = shuffle(pool).slice(0, count)
      } else {
        pool = course.questions.filter(question => question.active && allowed.has(question.nodeId))
        if (input.mode === 'weak') {
          pool = pool.filter(question => {
            for (let i = course.attempts.length - 1; i >= 0; i -= 1) {
              const attempt = course.attempts[i]
              if (attempt.questionId === question.id
                && (attempt.questionVersion ?? 1) === (question.semanticVersion ?? 1)) {
                return attempt.outcome !== 'correct'
              }
            }
            return false
          })
        }
        const count = Math.max(1, Math.min(Number(input.count) || LIMITS.sessionDefaultCount, LIMITS.sessionMaxCount))
        pool = shuffle(pool.map(question => question.id)).slice(0, count)
      }
      if (pool.length === 0) throw new ApiError(409, input.mode === 'weak' ? 'nothing-to-retry' : 'no-questions', 'There are no questions to practise in this scope yet.')
      sessionId = randomUUID()
      created = {
        id: sessionId,
        mode: input.mode,
        nodeId: input.nodeId ?? null,
        questionIds: pool,
        createdAt: new Date().toISOString(),
        endedAt: null,
      }
      course.sessions.push(created)
      course.revision += 1
      course.updatedAt = new Date().toISOString()
    })
    return { ...snapshot(), sessionId, session: created }
  }

  async function answer(input) {
    let result
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const session = course.sessions.find(item => item.id === input.sessionId)
      if (!session) throw new ApiError(404, 'session-not-found', 'Practice session not found.')
      if (session.endedAt) throw new ApiError(409, 'session-ended', 'This practice session has ended.')
      const question = course.questions.find(item => item.id === input.questionId)
      if (!question || !session.questionIds.includes(question.id)) throw new ApiError(400, 'question-not-in-session', 'This question is not part of the current session.')
      const submissionId = typeof input.submissionId === 'string' ? input.submissionId.slice(0, 100) : randomUUID()
      const duplicate = course.attempts.find(attempt => attempt.submissionId === submissionId)
      if (duplicate) {
        result = {
          attemptId: duplicate.id,
          outcome: duplicate.outcome,
          correct: duplicate.correct,
          correctText: duplicate.correctText,
          expected: duplicate.expected,
          explanation: question.explanation,
          sourceIds: question.sourceIds,
          requiresSelfAssessment: question.type === 'short' && duplicate.outcome === 'pending',
        }
        return draft
      }
      if (course.attempts.some(attempt => attempt.sessionId === session.id && attempt.questionId === question.id)) {
        throw new ApiError(409, 'already-answered', 'This question was already answered in this session.')
      }
      const graded = gradeResponse(question, input.response)
      const attempt = {
        id: randomUUID(),
        sessionId: session.id,
        questionId: question.id,
        nodeId: question.nodeId,
        submissionId,
        response: question.type === 'short' ? String(input.response ?? '').trim().slice(0, 6000) : input.response,
        questionVersion: question.semanticVersion ?? 1,
        outcome: graded.outcome,
        correct: graded.correct,
        correctText: graded.correctText,
        expected: graded.expected,
        at: new Date().toISOString(),
      }
      course.attempts.push(attempt)
      course.revision += 1
      course.updatedAt = attempt.at
      result = {
        attemptId: attempt.id,
        outcome: attempt.outcome,
        correct: attempt.correct,
        correctText: attempt.correctText,
        expected: attempt.expected,
        explanation: question.explanation,
        sourceIds: question.sourceIds,
        requiresSelfAssessment: graded.requiresSelfAssessment,
      }
    })
    return { ...snapshot(), result }
  }

  async function selfAssess(input) {
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const attempt = course.attempts.find(item => item.id === input.attemptId)
      if (!attempt) throw new ApiError(404, 'attempt-not-found', 'Answer not found.')
      const question = course.questions.find(item => item.id === attempt.questionId)
      if (!question || question.type !== 'short' || attempt.outcome !== 'pending') {
        throw new ApiError(409, 'not-awaiting-self-assessment', 'This answer is not waiting for self-assessment.')
      }
      if (!['got', 'partial', 'missed'].includes(input.rating)) throw new ApiError(400, 'invalid-self-assessment', 'Choose how much of the answer you produced.')
      Object.assign(attempt, applySelfAssessment(attempt.outcome, input.rating))
      attempt.selfAssessed = input.rating
      attempt.reviewedAt = new Date().toISOString()
      course.revision += 1
      course.updatedAt = attempt.reviewedAt
    })
    return snapshot()
  }

  async function endSession(input) {
    let result
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const session = course.sessions.find(item => item.id === input.sessionId)
      if (!session) throw new ApiError(404, 'session-not-found', 'Practice session not found.')
      if (!session.endedAt) {
        session.endedAt = new Date().toISOString()
        course.revision += 1
        course.updatedAt = session.endedAt
      }
      result = buildSessionResult(course, session)
    })
    return { ...snapshot(), result }
  }

  function sessionResult(input) {
    const course = courseOf(state, input.courseId)
    const session = course.sessions.find(item => item.id === input.sessionId)
    if (!session) throw new ApiError(404, 'session-not-found', 'Practice session not found.')
    if (!session.endedAt) throw new ApiError(409, 'session-open', 'Finish the session before opening its review.')
    return buildSessionResult(course, session)
  }

  async function review(input) {
    let nextDue = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const card = course.cards.find(item => item.id === input.cardId)
      if (!card) throw new ApiError(404, 'card-not-found', 'Review card not found.')
      if (!(input.rating in RATINGS)) throw new ApiError(400, 'invalid-rating', 'Choose Again, Hard, Good, or Easy.')
      const now = new Date()
      const scheduler = fsrs()
      const before = card.fsrs === null ? createEmptyCard(now) : reviveFsrs(card.fsrs)
      const scheduling = scheduler.repeat(before, now)
      const next = scheduling[RATINGS[input.rating]].card
      card.fsrs = serializeFsrs(next)
      card.due = next.due instanceof Date ? next.due.toISOString() : new Date(next.due).toISOString()
      card.lastReviewedAt = now.toISOString()
      nextDue = card.due
      course.reviews.push({ id: randomUUID(), cardId: card.id, nodeId: card.nodeId, rating: input.rating, at: now.toISOString() })
      course.revision += 1
      course.updatedAt = now.toISOString()
    })
    return { ...snapshot(), nextDue }
  }

  function retellContext(courseId, sessionId, draft = state) {
    const course = courseOf(draft, courseId)
    const session = (course.retellSessions ?? []).find(item => item.id === sessionId)
    if (!session) throw new ApiError(404, 'retell-session-not-found', 'Retell session not found.')
    return { course, session }
  }

  async function startRetell(input = {}) {
    let selected = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const node = course.nodes.find(item => item.id === input.nodeId)
      if (!node) throw new ApiError(404, 'node-not-found', 'This knowledge point no longer exists.')
      if (course.nodes.some(item => item.parentId === node.id) || !course.questions.some(item => item.nodeId === node.id)) {
        throw new ApiError(400, 'retell-point-only', 'Choose a concrete knowledge point with questions to retell.')
      }
      const mode = input.mode === 'targeted' ? 'targeted' : input.mode === 'variant' ? 'variant' : 'cold'
      const requestedFocus = mode === 'targeted'
        ? [...new Set((Array.isArray(input.focusGapIds) ? input.focusGapIds : []).filter(id => typeof id === 'string'))]
        : []
      if (mode === 'targeted') {
        const available = new Set(deriveMisconceptions(course).items
          .filter(item => item.nodeId === node.id && item.status !== 'verified')
          .map(item => item.id))
        if (requestedFocus.length === 0 || requestedFocus.some(id => !available.has(id))) {
          throw new ApiError(400, 'retell-focus-invalid', 'Choose confirmed unresolved gaps for this knowledge point.')
        }
      }
      let verifiedGapIds = []
      let variantCue = ''
      let variantSource = 'derived'
      if (mode === 'variant') {
        const derivedAt = new Date()
        const items = deriveMisconceptionsAt(course, derivedAt.toISOString()).items
        verifiedGapIds = items.filter(item => item.nodeId === node.id && item.canStartVariant).map(item => item.id)
        if (verifiedGapIds.length === 0) {
          throw new ApiError(409, 'retell-variant-not-ready', 'A delayed variant retest needs a gap you confirmed resolved at least 24 hours ago and have not rechecked yet.')
        }
        const authored = (Array.isArray(node.retellVariants) ? node.retellVariants : []).filter(item => typeof item === 'string' && item.trim())
        const priorCount = (course.retellSessions ?? []).filter(item => item.mode === 'variant' && item.nodeId === node.id).length
        if (authored.length > 0) {
          variantCue = authored[priorCount % authored.length].trim()
          variantSource = 'authored'
        } else {
          const english = course.language === 'en'
          variantCue = english
            ? `Explain “${node.title}” again for a new situation of your own: give a concrete example, say which step matters most, and explain what changes when one condition changes.`
            : `把“${node.title}”换到一个你自己的新情境再讲一次：举一个具体例子，说明哪一步最关键，再讲清换一个条件时哪里会变。`
        }
      }
      const active = (course.retellSessions ?? []).find(item => item.status === 'active')
      if (active) {
        if (active.nodeId !== node.id || (active.mode ?? 'cold') !== mode) {
          throw new ApiError(409, 'retell-in-progress', 'Finish or abandon the current retell before starting another.')
        }
        selected = clone(active)
        return draft
      }
      const now = new Date().toISOString()
      const session = {
        id: randomUUID(), nodeId: node.id, nodeVersion: node.retellVersion ?? 1,
        prompt: node.title, status: 'active', startedAt: now, mode, focusGapIds: requestedFocus,
        verifiedGapIds, variantCue, variantSource,
        startRevision: course.revision + 1,
      }
      course.retellSessions.push(session)
      course.revision += 1
      course.updatedAt = now
      selected = clone(session)
    })
    return { ...snapshot(), retellSession: selected }
  }

  async function submitRetell(input = {}) {
    const text = String(input.text ?? '').trim()
    if (!text) throw new ApiError(400, 'retell-answer-required', 'Write your explanation before asking the examiner.')
    if (text.length > LIMITS.maxRetellAnswer) {
      throw new ApiError(413, 'retell-answer-too-long', `Keep each explanation within ${LIMITS.maxRetellAnswer} characters.`)
    }
    const submissionId = typeof input.submissionId === 'string' && input.submissionId.trim()
      ? input.submissionId.trim().slice(0, 100) : randomUUID()
    let saved = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const session = (course.retellSessions ?? []).find(item => item.id === input.sessionId)
      if (!session) throw new ApiError(404, 'retell-session-not-found', 'Retell session not found.')
      if (session.status !== 'active') throw new ApiError(409, 'retell-closed', 'This retell round has already ended.')
      const duplicate = course.retellAttempts.find(item => item.sessionId === session.id && item.submissionId === submissionId)
      if (duplicate) {
        saved = clone(duplicate)
        return draft
      }
      const attempts = course.retellAttempts.filter(item => item.sessionId === session.id)
      if (attempts.some(item => item.status === 'waiting')) {
        throw new ApiError(409, 'retell-awaiting-feedback', 'The examiner is still considering the previous answer.')
      }
      if (attempts.length >= LIMITS.maxRetellAttempts) {
        throw new ApiError(409, 'retell-round-full', 'This round already has three answers. End it and start another retell.')
      }
      const now = new Date().toISOString()
      const attempt = {
        id: randomUUID(), submissionId, sessionId: session.id, nodeId: session.nodeId,
        nodeVersion: session.nodeVersion, index: attempts.length, text, createdAt: now, status: 'waiting',
      }
      course.retellAttempts.push(attempt)
      course.revision += 1
      course.updatedAt = now
      saved = clone(attempt)
    })
    return { ...snapshot(), retellAttempt: saved }
  }

  async function failRetellEvaluation(input = {}) {
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const attempt = (course.retellAttempts ?? []).find(item => item.id === input.attemptId)
      if (!attempt) throw new ApiError(404, 'retell-attempt-not-found', 'Saved explanation not found.')
      if (attempt.status === 'assessed') return draft
      const session = course.retellSessions.find(item => item.id === attempt.sessionId)
      if (!session || session.status !== 'active') return draft
      attempt.status = 'failed'
      attempt.errorCode = String(input.code ?? 'ai-failed').slice(0, 60)
      attempt.failedAt = new Date().toISOString()
      course.revision += 1
      course.updatedAt = attempt.failedAt
      return draft
    })
    return snapshot()
  }

  async function saveRetellEvaluation(input = {}) {
    if (!isRecord(input.evaluation)) throw new ApiError(400, 'invalid-retell-evaluation', 'Examiner feedback is missing.')
    let saved = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const attempt = (course.retellAttempts ?? []).find(item => item.id === input.attemptId)
      if (!attempt) throw new ApiError(404, 'retell-attempt-not-found', 'Saved explanation not found.')
      if (attempt.status === 'assessed') {
        saved = clone(attempt)
        return draft
      }
      const session = course.retellSessions.find(item => item.id === attempt.sessionId)
      if (!session || session.status !== 'active') throw new ApiError(409, 'retell-closed', 'This retell round has already ended.')
      const now = new Date().toISOString()
      const evaluation = clone(input.evaluation)
      evaluation.gaps = (evaluation.gaps ?? []).map(gap => ({
        ...gap,
        learnerVerdict: gap.learnerVerdict === 'accepted' || gap.learnerVerdict === 'dismissed' ? gap.learnerVerdict : 'unreviewed',
        modelStatus: gap.modelStatus === 'resolved' ? 'resolved' : 'open',
      }))
      const sessionMode = session.mode === 'variant' ? 'variant' : session.mode === 'targeted' ? 'targeted' : 'cold'
      for (const update of evaluation.gapUpdates ?? []) {
        let found = false
        for (const earlier of course.retellAttempts) {
          for (const gap of earlier.evaluation?.gaps ?? []) {
            if (gap.id !== update.gapId) continue
            found = true
            if (gap.learnerVerdict !== 'accepted') continue
            if (gap.learnerVerifiedAt) {
              if (sessionMode !== 'variant' || !session.verifiedGapIds?.includes(gap.id)) continue
              // Delayed recheck is advisory evidence attached to the earlier
              // learner-confirmed gap; it never silently changes that decision.
              gap.delayedExaminerStatus = update.status === 'resolved' ? 'resolved' : 'open'
              gap.delayedExaminerAt = now
              gap.delayedExaminerSessionId = attempt.sessionId
              continue
            }
            gap.modelStatus = update.status === 'resolved' ? 'resolved' : 'open'
            gap.examinerUpdatedAt = now
            if (update.status === 'resolved') {
              gap.examinerResolvedAt = now
              gap.examinerResolvedSessionId = attempt.sessionId
              gap.examinerResolvedMode = sessionMode
            } else {
              delete gap.examinerResolvedAt
              delete gap.examinerResolvedSessionId
              delete gap.examinerResolvedMode
            }
          }
        }
        if (!found) throw new ApiError(409, 'retell-gap-mismatch', 'Examiner feedback referred to an unknown earlier gap.')
      }
      attempt.evaluation = evaluation
      attempt.status = 'assessed'
      delete attempt.errorCode
      delete attempt.failedAt
      attempt.evaluatedAt = now
      course.revision += 1
      course.updatedAt = now
      saved = clone(attempt)
    })
    return { ...snapshot(), retellAttempt: saved }
  }

  async function setRetellGapVerdict(input = {}) {
    if (!['accepted', 'dismissed', 'unreviewed'].includes(input.verdict)) {
      throw new ApiError(400, 'invalid-gap-verdict', 'Choose whether you accept this gap.')
    }
    let changed = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      const attempt = (course.retellAttempts ?? []).find(item => item.id === input.attemptId)
      const gap = attempt?.evaluation?.gaps?.find(item => item.id === input.gapId)
      if (!gap) throw new ApiError(404, 'retell-gap-not-found', 'Examiner gap not found.')
      if (gap.learnerVerdict === input.verdict) {
        changed = { attemptId: attempt.id, gapId: gap.id, verdict: gap.learnerVerdict }
        return draft
      }
      const now = new Date().toISOString()
      gap.learnerVerdict = input.verdict
      if (input.verdict === 'accepted') {
        gap.learnerVerdictAt = now
        gap.learnerVerdictRevision = course.revision + 1
        gap.modelStatus = 'open'
        delete gap.examinerUpdatedAt
        delete gap.learnerVerifiedAt
        delete gap.learnerVerifiedRevision
        delete gap.verifiedBySessionId
        delete gap.verifiedByAttemptId
        delete gap.learnerDelayedVerifiedAt
        delete gap.delayedVerifiedBySessionId
        delete gap.delayedVerifiedByAttemptId
        delete gap.delayedExaminerStatus
        delete gap.delayedExaminerAt
        delete gap.delayedExaminerSessionId
        delete gap.examinerResolvedAt
        delete gap.examinerResolvedSessionId
        delete gap.examinerResolvedMode
      } else {
        delete gap.learnerVerdictAt
        delete gap.learnerVerdictRevision
        delete gap.learnerVerifiedAt
        delete gap.learnerVerifiedRevision
        delete gap.verifiedBySessionId
        delete gap.verifiedByAttemptId
        delete gap.learnerDelayedVerifiedAt
        delete gap.delayedVerifiedBySessionId
        delete gap.delayedVerifiedByAttemptId
        delete gap.delayedExaminerStatus
        delete gap.delayedExaminerAt
        delete gap.delayedExaminerSessionId
        delete gap.examinerResolvedAt
        delete gap.examinerResolvedSessionId
        delete gap.examinerResolvedMode
      }
      course.revision += 1
      course.updatedAt = now
      changed = { attemptId: attempt.id, gapId: gap.id, verdict: gap.learnerVerdict }
    })
    return { ...snapshot(), retellGap: changed }
  }

  async function verifyRetellGap(input = {}) {
    if (input.verified !== undefined && typeof input.verified !== 'boolean') {
      throw new ApiError(400, 'invalid-gap-verification', 'Verification must be true or false.')
    }
    const verified = input.verified !== false
    let changed = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      if (input.expectedRevision !== undefined && course.revision !== input.expectedRevision) {
        throw new ApiError(409, 'conflict', 'This course changed in another tab. Reload before confirming that gap.')
      }
      let attempt = null
      let gap = null
      for (const candidate of course.retellAttempts ?? []) {
        const found = candidate.evaluation?.gaps?.find(item => item.id === input.gapId)
        if (found) { attempt = candidate; gap = found; break }
      }
      if (!gap) throw new ApiError(404, 'retell-gap-not-found', 'Examiner gap not found.')
      if (verified) {
        if (gap.learnerVerdict !== 'accepted') throw new ApiError(409, 'retell-gap-not-accepted', 'Only a gap you confirmed can be verified.')
        if (!gap.learnerVerifiedAt) {
          const derived = deriveMisconceptions(course).items.find(item => item.id === gap.id)
          if (!derived?.evidence) throw new ApiError(409, 'retell-verification-unavailable', 'Finish a new closed-book retell first, then confirm this gap.')
          const now = new Date().toISOString()
          gap.learnerVerifiedAt = now
          gap.learnerVerifiedRevision = course.revision + 1
          gap.verifiedBySessionId = derived.evidence.sessionId
          gap.verifiedByAttemptId = derived.evidence.attemptId
        }
      } else if (gap.learnerVerifiedAt) {
        delete gap.learnerVerifiedAt
        delete gap.learnerVerifiedRevision
        delete gap.verifiedBySessionId
        delete gap.verifiedByAttemptId
        delete gap.learnerDelayedVerifiedAt
        delete gap.delayedVerifiedBySessionId
        delete gap.delayedVerifiedByAttemptId
        delete gap.delayedExaminerStatus
        delete gap.delayedExaminerAt
        delete gap.delayedExaminerSessionId
      } else {
        changed = { attemptId: attempt.id, gapId: gap.id, verified: false }
        return draft
      }
      course.revision += 1
      course.updatedAt = new Date().toISOString()
      changed = { attemptId: attempt.id, gapId: gap.id, verified, verifiedAt: gap.learnerVerifiedAt ?? null }
    })
    return { ...snapshot(), retellGap: changed }
  }

  async function verifyDelayedRetellGap(input = {}) {
    if (input.verified !== undefined && typeof input.verified !== 'boolean') {
      throw new ApiError(400, 'invalid-gap-verification', 'Verification must be true or false.')
    }
    const verified = input.verified !== false
    let changed = null
    await mutate(draft => {
      const course = courseOf(draft, input.courseId)
      if (input.expectedRevision !== undefined && course.revision !== input.expectedRevision) {
        throw new ApiError(409, 'conflict', 'This course changed in another tab. Reload before confirming the delayed retest.')
      }
      let attempt = null
      let gap = null
      for (const candidate of course.retellAttempts ?? []) {
        const found = candidate.evaluation?.gaps?.find(item => item.id === input.gapId)
        if (found) { attempt = candidate; gap = found; break }
      }
      if (!gap) throw new ApiError(404, 'retell-gap-not-found', 'Examiner gap not found.')
      if (gap.learnerVerdict !== 'accepted' || !gap.learnerVerifiedAt) {
        throw new ApiError(409, 'retell-delayed-not-verified', 'Confirm the gap resolved from an immediate cold retell before reviewing delayed evidence.')
      }
      if (verified) {
        if (gap.learnerDelayedVerifiedAt) {
          changed = { attemptId:attempt.id, gapId:gap.id, verified:true, delayedVerifiedAt:gap.learnerDelayedVerifiedAt }
          return draft
        }
        const derived = deriveMisconceptions(course).items.find(item => item.id === gap.id)
        if (!derived?.delayedEvidence) {
          throw new ApiError(409, 'retell-delayed-unavailable', 'Complete a variant-only retell at least 24 hours after confirming this gap before reviewing delayed evidence.')
        }
        gap.learnerDelayedVerifiedAt = new Date().toISOString()
        gap.delayedVerifiedBySessionId = derived.delayedEvidence.sessionId
        gap.delayedVerifiedByAttemptId = derived.delayedEvidence.attemptId
      } else if (gap.learnerDelayedVerifiedAt) {
        delete gap.learnerDelayedVerifiedAt
        delete gap.delayedVerifiedBySessionId
        delete gap.delayedVerifiedByAttemptId
      } else {
        changed = { attemptId:attempt.id, gapId:gap.id, verified:false, delayedVerifiedAt:null }
        return draft
      }
      course.revision += 1
      course.updatedAt = new Date().toISOString()
      changed = { attemptId:attempt.id, gapId:gap.id, verified, delayedVerifiedAt:gap.learnerDelayedVerifiedAt ?? null }
    })
    return { ...snapshot(), retellDelayedGap: changed }
  }

  async function rateRetell(input = {}) {
    if (!(input.rating in RATINGS)) throw new ApiError(400, 'invalid-rating', 'Choose Again, Hard, Good, or Easy.')
    let nextDue = null
    await mutate(draft => {
      const { course, session } = retellContext(input.courseId, input.sessionId, draft)
      if (session.status !== 'active') throw new ApiError(409, 'retell-closed', 'This retell round has already ended.')
      const attempts = course.retellAttempts.filter(item => item.sessionId === session.id)
      if (attempts.length === 0) throw new ApiError(409, 'retell-no-answer', 'Submit an explanation before scheduling the next retell.')
      if (attempts.some(item => item.status === 'waiting')) {
        throw new ApiError(409, 'retell-evaluation-pending', 'Wait for the examiner to finish or retry before ending this round.')
      }
      const now = new Date()
      const node = course.nodes.find(item => item.id === session.nodeId)
      if (!node) throw new ApiError(404, 'node-not-found', 'This knowledge point no longer exists.')
      const previous = course.retellSchedules?.[session.nodeId]
      const sameVersion = previous && (previous.version ?? 1) === (node.retellVersion ?? 1)
      const scheduler = fsrs()
      const before = sameVersion && previous.fsrs ? reviveFsrs(previous.fsrs) : createEmptyCard(now)
      const next = scheduler.repeat(before, now)[RATINGS[input.rating]].card
      const due = next.due instanceof Date ? next.due.toISOString() : new Date(next.due).toISOString()
      if (!isRecord(course.retellSchedules)) course.retellSchedules = {}
      course.retellSchedules[session.nodeId] = {
        version: node.retellVersion ?? 1,
        fsrs: serializeFsrs(next),
        due,
        lastRetellAt: now.toISOString(),
      }
      session.status = 'completed'
      session.endedAt = now.toISOString()
      session.rating = input.rating
      course.revision += 1
      course.updatedAt = now.toISOString()
      nextDue = due
    })
    return { ...snapshot(), nextRetellDue: nextDue }
  }

  async function abandonRetell(input = {}) {
    await mutate(draft => {
      const { course, session } = retellContext(input.courseId, input.sessionId, draft)
      if (session.status !== 'active') throw new ApiError(409, 'retell-closed', 'This retell round has already ended.')
      course.retellAttempts = course.retellAttempts.filter(item => item.sessionId !== session.id || item.status === 'assessed')
      session.status = 'abandoned'
      session.endedAt = new Date().toISOString()
      course.revision += 1
      course.updatedAt = session.endedAt
    })
    return snapshot()
  }

  function archiveUndoState() {
    const meta = isRecord(undoBackup.archiveUndo) ? undoBackup.archiveUndo : null
    if (!meta) return null
    return {
      savedAt: typeof meta.savedAt === 'string' ? meta.savedAt : null,
      available: meta.restoredFingerprint === stateFingerprint(state),
    }
  }

  function archiveStatus() {
    return { stateFingerprint: stateFingerprint(state), undo: archiveUndoState() }
  }

  function exportArchive() {
    return buildArchive(state)
  }

  function archiveExportDirectory() {
    if (typeof options.archiveDirectory === 'string' && options.archiveDirectory.trim()) return options.archiveDirectory
    const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim() ? process.env.DSH_HOME : join(homedir(), '.dsh')
    return join(home, ARCHIVE_DIRECTORY_NAME, ARCHIVE_EXPORT_FOLDER)
  }

  async function writeArchiveFile() {
    const archive = buildArchive(state)
    const directory = archiveExportDirectory()
    const text = JSON.stringify(archive)
    const bytes = Buffer.byteLength(text, 'utf8')
    const stamp = archive.createdAt.replace(/:/g, '-')
    let target = ''
    try {
      await mkdir(directory, { recursive: true, mode: 0o700 })
      // wx never replaces an earlier export, even if the clock repeats a name.
      for (let suffix = 0; suffix < 100; suffix += 1) {
        const name = `study-buddy-${stamp}${suffix === 0 ? '' : `-${suffix}`}.json`
        const candidate = join(directory, name)
        try {
          await writeFile(candidate, text, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
          target = candidate
          break
        } catch (error) {
          if (error?.code !== 'EEXIST') throw error
        }
      }
      if (!target) throw new Error('Could not allocate a new archive filename.')
      const info = await stat(target)
      return {
        name: target.split(/[\\/]/).at(-1),
        path: target,
        bytes: info.size,
        createdAt: archive.createdAt,
        formatVersion: archive.formatVersion,
        courses: archive.payload.courses.length,
      }
    } catch (error) {
      console.error('study-buddy archive file export failed:', error instanceof Error ? error.message : error)
      throw new ApiError(500, 'archive-export-write-failed', 'The archive could not be saved to the local export folder.')
    }
  }

  function pruneArchivePreviews(now = Date.now()) {
    for (const [token, preview] of archivePreviews) {
      if (preview.expiresAt <= now) archivePreviews.delete(token)
    }
  }

  function previewArchive(input) {
    const archive = parseArchive(input)
    const normalized = normalizedState(clone(archive.payload))
    if (archive.formatVersion === ARCHIVE_FORMAT_VERSION && canonicalJson(normalized) !== canonicalJson(archive.payload)) {
      throw new ApiError(400, 'invalid-archive', 'Archive is invalid: the stored course shape is not canonical schema 4.')
    }
    let summary
    try { summary = summarizeState(normalized) } catch {
      throw new ApiError(400, 'invalid-archive', 'Archive is invalid: progress could not be derived from its records.')
    }
    pruneArchivePreviews()
    while (archivePreviews.size >= 8) archivePreviews.delete(archivePreviews.keys().next().value)
    const token = randomUUID()
    const expiresAt = Date.now() + ARCHIVE_PREVIEW_TTL_MS
    archivePreviews.set(token, {
      expiresAt,
      baseFingerprint: stateFingerprint(state),
      digest: archive.integrity.digest,
      createdAt: archive.createdAt,
      createdBy: archive.createdBy,
      migratedFromVersion: archive.formatVersion < ARCHIVE_FORMAT_VERSION ? archive.formatVersion : null,
      payload: normalized,
      summary,
    })
    return {
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      createdAt: archive.createdAt,
      createdBy: archive.createdBy,
      migratedFromVersion: archive.formatVersion < ARCHIVE_FORMAT_VERSION ? archive.formatVersion : null,
      summary,
      current: summarizeState(state),
      undo: archiveUndoState(),
    }
  }

  async function restoreArchive(input = {}) {
    const job = writeChain.then(async () => {
      const nowMs = Date.now()
      pruneArchivePreviews(nowMs)
      const preview = typeof input?.token === 'string' ? archivePreviews.get(input.token) : null
      if (!preview) {
        throw new ApiError(409, 'archive-preview-invalid', 'This restore preview has expired or was already used. Choose the archive and preview it again.')
      }
      if (stateFingerprint(state) !== preview.baseFingerprint) {
        archivePreviews.delete(input.token)
        throw new ApiError(409, 'archive-state-changed', 'Your local study records changed after this preview. Preview the archive again before restoring.')
      }
      const now = new Date(nowMs).toISOString()
      const next = normalizedState(clone(preview.payload))
      const backup = normalizedState(clone(state))
      backup.archiveUndo = {
        savedAt: now,
        restoredFingerprint: stateFingerprint(next),
        archiveCreatedAt: preview.createdAt,
        archiveDigest: preview.digest,
      }
      try {
        await table.put(ARCHIVE_UNDO_KEY, normalizedState(backup))
        await table.put(STATE_KEY, next)
      } catch (error) {
        console.error('study-buddy archive restore failed:', error instanceof Error ? error.message : error)
        throw new ApiError(500, 'archive-restore-failed', 'The archive could not be written. Your local records were not replaced.')
      }
      state = next
      undoBackup = normalizedState(backup)
      archivePreviews.delete(input.token)
      return {
        ...snapshot(),
        archiveRestore: { restoredAt: now, archiveCreatedAt: preview.createdAt, summary: preview.summary },
      }
    })
    writeChain = job.then(() => undefined, () => undefined)
    return job
  }

  async function undoArchiveRestore(input = {}) {
    const job = writeChain.then(async () => {
      const meta = isRecord(undoBackup.archiveUndo) ? undoBackup.archiveUndo : null
      if (!meta) throw new ApiError(404, 'archive-undo-missing', 'There is no saved pre-restore state on this computer.')
      const current = stateFingerprint(state)
      if (meta.restoredFingerprint !== current) {
        throw new ApiError(409, 'archive-undo-unavailable', 'Your records changed after the restore, so the saved pre-restore state can no longer be applied safely.')
      }
      if (typeof input?.expectedStateFingerprint !== 'string' || input.expectedStateFingerprint !== current) {
        throw new ApiError(409, 'conflict', 'The study records changed in another tab. Reload before undoing the restore.')
      }
      const now = new Date().toISOString()
      const next = normalizedState({ schemaVersion: undoBackup.schemaVersion, courses: undoBackup.courses })
      try {
        await table.put(STATE_KEY, next)
        const cleared = normalizedState({ schemaVersion: STATE_SCHEMA_VERSION, courses: [] })
        await table.put(ARCHIVE_UNDO_KEY, cleared)
        undoBackup = cleared
      } catch (error) {
        console.error('study-buddy archive undo failed:', error instanceof Error ? error.message : error)
        throw new ApiError(500, 'archive-undo-failed', 'The pre-restore state could not be written.')
      }
      state = next
      return { ...snapshot(), archiveUndoResult: { undoneAt: now } }
    })
    writeChain = job.then(() => undefined, () => undefined)
    return job
  }

  function courseForAi(courseId) {
    return clone(courseOf(state, courseId))
  }

  return {
    snapshot, syncBuiltin, resetBuiltin, createCourse, updateCourse, deleteCourse, setQuestionActive, startSession,
    answer, selfAssess, endSession, sessionResult, review, courseForAi,
    startRetell, submitRetell, failRetellEvaluation, saveRetellEvaluation, setRetellGapVerdict, verifyRetellGap, verifyDelayedRetellGap, rateRetell, abandonRetell,
    archiveStatus, exportArchive, writeArchiveFile, previewArchive, restoreArchive, undoArchiveRestore,
  }
}

function buildSessionResult(course, session) {
  const attempts = course.attempts.filter(attempt => attempt.sessionId === session.id)
  const byQuestion = new Map(attempts.map(attempt => [attempt.questionId, attempt]))
  const items = session.questionIds.map(questionId => {
    const attempt = byQuestion.get(questionId)
    const version = attempt?.questionVersion ?? 1
    const question = course.questions.find(item => item.id === questionId && (item.semanticVersion ?? 1) === version)
      ?? (course.retired?.questions ?? []).find(item => item.id === questionId && (item.semanticVersion ?? 1) === version)
      ?? course.questions.find(item => item.id === questionId)
      ?? (course.retired?.questions ?? []).find(item => item.id === questionId)
    const retired = course.retired ?? {}
    const referencedChunks = question.sourceIds.map(id => course.chunks.find(chunk => chunk.id === id)
      ?? (retired.chunks ?? []).find(chunk => chunk.id === id)).filter(Boolean)
    const sourceName = (chunk) => course.sources.find(source => source.id === chunk.sourceId)?.name
      ?? (retired.sources ?? []).find(source => source.id === chunk.sourceId)?.name ?? ''
    const nodeTitle = course.nodes.find(node => node.id === question.nodeId)?.title
      ?? (retired.nodes ?? []).find(node => node.id === question.nodeId)?.title ?? ''
    return {
      question: {
        id: question.id, nodeId: question.nodeId, type: question.type, prompt: question.prompt,
        options: question.options, answer: question.answer, explanation: question.explanation,
      },
      attempt: attempt ? {
        id: attempt.id, response: attempt.response, outcome: attempt.outcome, correct: attempt.correct,
        correctText: attempt.correctText, expected: attempt.expected, at: attempt.at, selfAssessed: attempt.selfAssessed ?? null,
      } : null,
      sourceIds: question.sourceIds,
      sourceNames: referencedChunks.map(chunk => `${sourceName(chunk)} · ${chunk.id}`),
      nodeTitle,
    }
  })
  const answered = items.filter(item => item.attempt !== null).length
  const correct = items.filter(item => item.attempt?.outcome === 'correct').length
  const pending = items.filter(item => item.attempt?.outcome === 'pending').length
  return {
    id: session.id, mode: session.mode, nodeId: session.nodeId,
    startedAt: session.createdAt, endedAt: session.endedAt,
    total: items.length, answered, correct, incorrect: answered - correct - pending, pending, unanswered: items.length - answered,
    accuracy: items.length === 0 ? 0 : Math.round((correct / items.length) * 100), items,
  }
}
