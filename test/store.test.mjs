import test from 'node:test'
import assert from 'node:assert/strict'
import { openStudyStore } from '../lib/store.js'
import { prepareGeneration } from '../lib/course.js'
import { makePublicState } from '../lib/domain.js'

function storageContext(memory) {
  return {
    storageDomain: {
      open: async () => ({
        table: () => ({
          get: key => memory[key] === undefined ? undefined : JSON.parse(JSON.stringify(memory[key])),
          put: async (key, value) => { memory[key] = JSON.parse(JSON.stringify(value)) },
        }),
        close() {},
      }),
    },
    effect() {},
  }
}

function draft() {
  const raw = {
    title: 'Memory', description: 'A course', nodes: [{ key: 'n', parentKey: null, title: 'Retrieval', summary: 'Recall helps.', sourceIds: ['src-1-c0'], flashcard: { front: 'Why recall?', back: 'It strengthens access.' },
      questions: [
        { type: 'single', prompt: 'Recall or reread?', options: ['Reread', 'Recall'], answer: 1, explanation: 'Retrieval helps.', sourceIds: ['src-1-c0'] },
        { type: 'multi', prompt: 'Good habits', options: ['Recall', 'Space', 'Cram'], answer: [0, 1], explanation: 'Retrieve and space.' },
        { type: 'short', prompt: 'Explain.', answer: 'Try to recall before looking.' },
      ] }],
  }
  return prepareGeneration(JSON.stringify(raw), { sources: [{ name: 'notes.md', text: 'Active recall helps memory. Spacing reviews out improves retention.' }] })
}

async function create(memory) {
  const store = await openStudyStore(storageContext(memory))
  const snapshot = await store.createCourse(draft())
  return { store, snapshot, courseId: snapshot.createdCourseId }
}

test('saving creates a private question projection and a revisioned course', async () => {
  const memory = {}
  const { snapshot, courseId, store } = await create(memory)
  assert.equal(snapshot.courses.length, 1)
  const course = snapshot.courses[0]
  assert.equal(course.id, courseId)
  assert.equal(course.revision, 1)
  assert.equal(course.questions[0].answer, undefined)
  assert.equal(course.questions[0].explanation, undefined)
  assert.equal(course.stats.totalPoints, 1)
  assert.equal(course.stats.new, 1)
  assert.equal(course.cards.length, 1)
  assert.equal(memory.state.courses[0].questions[0].answer, 'b')
  assert.equal(store.courseForAi(courseId).questions[0].answer, 'b')
})

test('answers are graded once, short answers await self assessment, and sessions end with a review', async () => {
  const memory = {}
  const { store, courseId, snapshot } = await create(memory)
  const node = snapshot.courses[0].nodes[0]
  const started = await store.startSession({ courseId, mode: 'quiz', nodeId: node.id, count: 10 })
  assert.equal(started.session.questionIds.length, 3)
  const questions = snapshot.courses[0].questions
  const single = questions.find(question => question.type === 'single')
  const multi = questions.find(question => question.type === 'multi')
  const short = questions.find(question => question.type === 'short')
  const sessionId = started.sessionId
  const first = await store.answer({ courseId, sessionId, questionId: single.id, response: 'b', submissionId: 'same' })
  assert.equal(first.result.outcome, 'correct')
  const replay = await store.answer({ courseId, sessionId, questionId: single.id, response: 'b', submissionId: 'same' })
  assert.equal(replay.result.attemptId, first.result.attemptId)
  assert.equal(replay.courses[0].mastery[node.id].attempts, 1)
  await assert.rejects(() => store.answer({ courseId, sessionId, questionId: single.id, response: 'a', submissionId: 'other' }), error => error.code === 'already-answered')
  await store.answer({ courseId, sessionId, questionId: multi.id, response: ['b', 'a'], submissionId: 'multi' })
  const pending = await store.answer({ courseId, sessionId, questionId: short.id, response: 'My own explanation', submissionId: 'short' })
  assert.equal(pending.result.outcome, 'pending')
  assert.equal(pending.result.requiresSelfAssessment, true)
  const assessed = await store.selfAssess({ courseId, attemptId: pending.result.attemptId, rating: 'partial' })
  assert.equal(assessed.courses[0].mastery[node.id].status, 'weak')
  await assert.rejects(() => store.selfAssess({ courseId, attemptId: pending.result.attemptId, rating: 'got' }), error => error.code === 'not-awaiting-self-assessment')
  const ended = await store.endSession({ courseId, sessionId })
  assert.equal(ended.result.total, 3)
  assert.equal(ended.result.answered, 3)
  assert.equal(ended.result.correct, 2)
  assert.equal(ended.result.incorrect, 1)
  assert.equal(ended.result.unanswered, 0)
  const saved = store.sessionResult({ courseId, sessionId: ended.result.id })
  assert.equal(saved.items.find(item => item.question.type === 'single').attempt.correct, true)
})

test('FSRS review updates due state and survives reopening; a stale edit conflicts', async () => {
  const memory = {}
  const { store, courseId, snapshot } = await create(memory)
  const card = snapshot.courses[0].cards[0]
  assert.equal(card.due, null)
  const rated = await store.review({ courseId, cardId: card.id, rating: 'good' })
  assert.ok(rated.nextDue > new Date().toISOString())
  assert.equal(rated.courses[0].cards[0].fsrs.reps, 1)
  assert.equal(rated.courses[0].weeklyActivity.at(-1).reviews, 1)
  const updated = await store.updateCourse({ courseId, title: 'Better title', weeklyGoal: 5, expectedRevision: rated.courses[0].revision })
  assert.equal(updated.courses[0].title, 'Better title')
  assert.equal(updated.courses[0].weeklyGoal, 5)
  await assert.rejects(() => store.updateCourse({ courseId, title: 'Old tab', expectedRevision: snapshot.courses[0].revision }), error => error.code === 'conflict')
  const reopened = await openStudyStore(storageContext(memory))
  assert.equal(reopened.snapshot().courses[0].title, 'Better title')
  assert.equal(reopened.snapshot().courses[0].cards[0].fsrs.reps, 1)
  const again = await reopened.review({ courseId, cardId: card.id, rating: 'again' })
  assert.equal(again.courses[0].cards[0].fsrs.reps, 2)
  assert.ok(again.courses[0].cards[0].due < rated.nextDue)
})

test('a learner retries only questions whose latest outcome was not correct', async () => {
  const memory = {}
  const { store, courseId, snapshot } = await create(memory)
  const node = snapshot.courses[0].nodes[0]
  const first = await store.startSession({ courseId, mode: 'quiz', nodeId: node.id, count: 10 })
  const questions = snapshot.courses[0].questions
  await store.answer({ courseId, sessionId: first.sessionId, questionId: questions[0].id, response: 'a', submissionId: 'wrong' })
  await store.endSession({ courseId, sessionId: first.sessionId })
  const retry = await store.startSession({ courseId, mode: 'weak', nodeId: node.id, count: 10 })
  assert.deepEqual(retry.session.questionIds, [questions[0].id])
  await store.answer({ courseId, sessionId: retry.sessionId, questionId: questions[0].id, response: 'b', submissionId: 'right' })
  await store.endSession({ courseId, sessionId: retry.sessionId })
  await assert.rejects(() => store.startSession({ courseId, mode: 'weak', nodeId: node.id }), error => error.code === 'nothing-to-retry')
})

test('deleting removes content, attempts, and schedules together', async () => {
  const memory = {}
  const { store, courseId } = await create(memory)
  const next = await store.deleteCourse({ courseId, expectedRevision: 1 })
  assert.equal(next.courses.length, 0)
  assert.equal(memory.state.courses.length, 0)
  assert.deepEqual(makePublicState({ courses: [] }).courses, [])
})
