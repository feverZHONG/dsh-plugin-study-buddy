import { randomInt, randomUUID } from 'node:crypto'
import { Rating, createEmptyCard, fsrs } from 'ts-fsrs'
import { ApiError } from './errors.js'
import { isRecord } from './util.js'
import { DOMAIN_NAME, LIMITS, MASTERY, STATE_KEY } from '../shared/contract.js'
import { applySelfAssessment, gradeResponse } from './grading.js'
import { descendants, makePublicState } from './domain.js'

const RATINGS = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy }

function emptyState() {
  return { schemaVersion: 1, courses: [] }
}

function normalizedState(raw) {
  if (!isRecord(raw) || !Array.isArray(raw.courses)) return emptyState()
  return {
    schemaVersion: 1,
    courses: raw.courses.filter(course => isRecord(course) && typeof course.id === 'string'),
  }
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
  }
  if (course.questions.length === 0) throw new ApiError(400, 'invalid-course', 'The saved course has no questions.')
  course.nodes = course.nodes.filter(node => nodeIds.has(node.id))
  const now = new Date().toISOString()
  return {
    ...course,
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
    cards: course.cards.filter(card => nodeIds.has(card.nodeId)).map(card => ({
      id: randomUUID(),
      nodeId: card.nodeId,
      front: String(card.front || '').slice(0, 1200),
      back: String(card.back || '').slice(0, 3000),
      fsrs: null,
      due: null,
      createdAt: now,
    })),
  }
}

export async function openStudyStore(ctx) {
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
              if (attempt.questionId === question.id) return attempt.outcome !== 'correct'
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

  function courseForAi(courseId) {
    return clone(courseOf(state, courseId))
  }

  return {
    snapshot, createCourse, updateCourse, deleteCourse, setQuestionActive, startSession,
    answer, selfAssess, endSession, sessionResult, review, courseForAi,
  }
}

function buildSessionResult(course, session) {
  const attempts = course.attempts.filter(attempt => attempt.sessionId === session.id)
  const byQuestion = new Map(attempts.map(attempt => [attempt.questionId, attempt]))
  const items = session.questionIds.map(questionId => {
    const question = course.questions.find(item => item.id === questionId)
    const attempt = byQuestion.get(questionId)
    const referencedChunks = question.sourceIds.map(id => course.chunks.find(chunk => chunk.id === id)).filter(Boolean)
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
      sourceNames: referencedChunks.map(chunk => `${course.sources.find(source => source.id === chunk.sourceId)?.name ?? ''} · ${chunk.id}`),
      nodeTitle: course.nodes.find(node => node.id === question.nodeId)?.title ?? '',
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
