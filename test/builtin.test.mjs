import test from 'node:test'
import assert from 'node:assert/strict'
import { openStudyStore } from '../lib/store.js'
import { loadBuiltinPack, materializeBuiltinPack, validateBuiltinPack } from '../lib/builtin.js'
import { prepareGeneration } from '../lib/course.js'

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

function userDraft() {
  return prepareGeneration(JSON.stringify({
    title: 'My private course',
    description: 'User-owned.',
    nodes: [{
      key: 'n', parentKey: null, title: 'User point', summary: 'Mine.', sourceIds: ['src-1-c0'],
      flashcard: { front: 'Mine?', back: 'Yes.' },
      questions: [{ type: 'truefalse', prompt: 'Mine?', answer: true, explanation: 'Yes.' }],
    }],
  }), { sources: [{ name: 'mine.txt', text: 'My own source material.' }] })
}

function updatedPack() {
  const pack = structuredClone(loadBuiltinPack())
  pack.packRevision = 7
  pack.updatedForVersion = '1.7.10'
  pack.changeSummary = { zh: '测试更新：修正措辞并调整一道题。', en: 'Test update: clarify wording and change one question.' }
  const source = pack.content.questions.find(question => question.id === 'q-cycle-source')
  source.prompt.zh = '第一次打开学习搭子时，这门内置课程从哪里来？（措辞修订）'
  source.prompt.en = 'Where does this built-in course come from the first time you open Study Buddy? (clarified)'
  const changed = pack.content.questions.find(question => question.id === 'q-cycle-model')
  changed.semanticVersion = 2
  changed.prompt.zh = '版本变化后：即使模型暂时不可用，已有课程仍可答题和复习。'
  changed.prompt.en = 'After the semantic change: even without a model, an existing course can still be answered and reviewed.'
  changed.answer = 'true'
  changed.explanation.zh = '新版本的题意已经变成正确陈述。'
  changed.explanation.en = 'The new version states a true claim.'
  pack.content.nodes.find(node => node.id === 'node-cycle').flashcardVersion = 2
  pack.content.nodes.find(node => node.id === 'node-cycle').flashcard.back.zh = '不会自动阻止（新版本表述）。'
  pack.content.nodes.find(node => node.id === 'node-cycle').flashcard.back.en = 'No automatic blocking (new wording).'
  const removed = new Set(['node-review', 'q-review-fsrs', 'q-review-scope'])
  pack.content.nodes = pack.content.nodes.filter(node => !removed.has(node.id))
  pack.content.questions = pack.content.questions.filter(question => !removed.has(question.id))
  pack.content.nodes.push({
    id: 'node-added',
    parentId: 'chapter-grow',
    title: { zh: '新增知识点', en: 'Newly added point' },
    summary: { zh: '版本更新带来的新内容。', en: 'New content delivered by an update.' },
    thinkPrompt: { zh: '新增内容的进度从哪里开始？', en: 'Where does progress for new content start?' },
    explanation: [{ type: 'text', text: { zh: '新增知识点从未学习状态开始。', en: 'A new point starts in the not-started state.' } }],
    sourceIds: ['src-3-c0'],
    order: 9,
    flashcardVersion: 1,
    semanticVersion: 1,
    flashcard: { front: { zh: '新增知识点带着旧进度吗？', en: 'Does a new point carry old progress?' }, back: { zh: '不会。', en: 'No.' } },
  })
  pack.content.questions.push({
    id: 'q-added',
    nodeId: 'node-added',
    type: 'truefalse',
    order: 12,
    semanticVersion: 1,
    prompt: { zh: '新增知识点从待学习开始。', en: 'A new point starts as not started.' },
    answer: 'true',
    explanation: { zh: '新 ID 没有作答记录。', en: 'A new id has no answer records.' },
    sourceIds: ['src-3-c0'],
  })
  return pack
}

function packBeforeGapLessons() {
  const pack = structuredClone(loadBuiltinPack())
  pack.packRevision = 5
  pack.updatedForVersion = '1.0.0'
  const addedNodes = new Set([
    'chapter-gaps', 'node-misconceptions', 'node-delayed',
    'chapter-roles', 'node-roles', 'node-rehearsal',
  ])
  pack.content.nodes = pack.content.nodes.filter(node => !addedNodes.has(node.id))
  pack.content.questions = pack.content.questions.filter(question => !addedNodes.has(question.nodeId))
  pack.content.sources = pack.content.sources.filter(source => !['src-5', 'src-6'].includes(source.id))
  pack.changeSummary = { zh: 'r5 基线', en: 'r5 baseline' }
  return pack
}

test('bundled foundations pack is bilingual, structurally stable, and within limits', () => {
  const pack = loadBuiltinPack()
  assert.equal(pack.packId, 'study-buddy-foundations')
  assert.equal(pack.packRevision, 6)
  assert.equal(pack.updatedForVersion, '1.7.9')
  const { zh, en } = validateBuiltinPack(pack)
  assert.equal(zh.title, '用好学习搭子：从资料到掌握')
  assert.equal(en.title, 'Getting the most from Study Buddy: sources to mastery')
  assert.equal(zh.nodes.length, 16)
  assert.equal(zh.questions.length, 22)
  assert.equal(zh.cards.length, 11)
  assert.deepEqual([...new Set(zh.questions.map(question => question.type))].sort(), ['fill', 'multi', 'short', 'single', 'truefalse'])
  assert.equal(zh.attempts.length, 0)
  assert.equal(en.nodes.some(node => node.title.includes('学习')), false)
  assert.deepEqual(zh.chunks.map(chunk => chunk.id), ['src-1-c0', 'src-2-c0', 'src-3-c0', 'src-4-c0', 'src-5-c0', 'src-6-c0'])
  assert.equal(zh.nodes.find(node => node.id === 'node-retell').retellVersion, 1)
  assert.equal(zh.nodes.every(node => node.retellVersion === 1), true)
  assert.deepEqual(zh.nodes.filter(node => node.parentId === null).map(node => node.id), [
    'chapter-start', 'chapter-work', 'chapter-grow', 'chapter-gaps', 'chapter-roles',
  ])
  assert.equal(zh.questions.filter(question => question.semanticVersion === 2).map(question => question.id).join(','), 'q-review-scope')
  assert.equal(zh.cards.filter(card => card.semanticVersion === 2).map(card => card.id).join(','), 'card-node-review')
  for (const id of ['node-misconceptions', 'node-delayed', 'node-roles', 'node-rehearsal']) {
    const node = zh.nodes.find(candidate => candidate.id === id)
    assert.ok(node, `missing ${id}`)
    assert.equal(node.retellVariants.length, 1, `${id} needs an authored variant cue`)
    assert.equal(node.retellVersion, 1)
    assert.equal(node.flashcardVersion, 1)
  }
  for (const question of zh.questions) {
    for (const sourceId of question.sourceIds) assert.ok(zh.chunks.some(chunk => chunk.id === sourceId))
    assert.equal(typeof question.answer === 'string' || Array.isArray(question.answer), true)
  }
  assert.equal(zh.questions.every(question => question.sourceIds.length > 0), true)
})

test('first sync seeds one built-in course without touching user courses and repeats idempotently', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const privateBefore = await store.createCourse(userDraft())
  assert.equal(privateBefore.courses.length, 1)
  assert.equal(privateBefore.courses[0].origin, 'user')
  const seeded = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(seeded.builtinSync.action, 'seeded')
  assert.equal(seeded.courses.length, 2)
  const builtin = seeded.courses.find(course => course.origin === 'builtin')
  const user = seeded.courses.find(course => course.origin === 'user')
  assert.equal(builtin.id, 'builtin-study-buddy-foundations')
  assert.equal(builtin.packRevision, 6)
  assert.equal(builtin.updatedForVersion, '1.7.9')
  assert.equal(builtin.contentLocale, 'zh')
  assert.equal(builtin.title, '用好学习搭子：从资料到掌握')
  assert.equal(builtin.nodes.length, 16)
  assert.equal(user.title, 'My private course')
  assert.equal(memory.state.courses.find(course => course.origin === 'user').attempts.length, 0)
  assert.equal(seeded.courses.some(course => 'retired' in course), false)
  assert.equal(builtin.questions.every(question => question.answer === undefined), true)
  const again = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(again.builtinSync.action, 'none')
  assert.equal(again.courses.filter(course => course.origin === 'builtin').length, 1)
  assert.equal(again.courses.length, 2)
  assert.equal(memory.state.schemaVersion, 5)
  assert.equal(memory.state.courses.filter(course => course.origin === 'builtin').length, 1)
})

test('locale switching preserves answers, mastery, and FSRS schedule while replacing content text', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const seeded = await store.syncBuiltin({ locale: 'zh' })
  const course = seeded.courses.find(item => item.origin === 'builtin')
  const cycle = course.nodes.find(node => node.id === 'node-cycle')
  assert.ok(cycle)
  let session = await store.startSession({ courseId: course.id, mode: 'quiz', nodeId: cycle.id, count: 10 })
  assert.equal(session.session.questionIds.length, 2)
  await store.answer({ courseId: course.id, sessionId: session.sessionId, questionId: 'q-cycle-source', response: 'b' })
  const secondQuestion = memory.state.courses.find(item => item.origin === 'builtin').questions.find(question => question.id === 'q-cycle-model')
  await store.answer({ courseId: course.id, sessionId: session.sessionId, questionId: secondQuestion.id, response: 'false' })
  let snapshot = await store.endSession({ courseId: course.id, sessionId: session.sessionId })
  let builtin = snapshot.courses.find(item => item.origin === 'builtin')
  assert.equal(builtin.mastery[cycle.id].status, 'mastered')
  assert.equal(builtin.mastery[cycle.id].correctQuestions, 2)
  const reviewed = await store.review({ courseId: course.id, cardId: 'card-node-cycle', rating: 'good' })
  const dueBefore = reviewed.courses.find(item => item.origin === 'builtin').cards.find(card => card.id === 'card-node-cycle').due
  assert.ok(dueBefore)
  const localized = await store.syncBuiltin({ locale: 'en' })
  assert.equal(localized.builtinSync.action, 'localized')
  builtin = localized.courses.find(item => item.origin === 'builtin')
  assert.equal(builtin.id, course.id)
  assert.equal(builtin.contentLocale, 'en')
  assert.equal(builtin.title, 'Getting the most from Study Buddy: sources to mastery')
  assert.equal(builtin.nodes.find(node => node.id === 'node-cycle').title, 'The learning loop and local-first study')
  assert.equal(builtin.questions.find(question => question.id === 'q-cycle-model').prompt, 'An unavailable model also blocks answering and reviewing an existing course.')
  const stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.attempts.length, 2)
  assert.equal(stored.sessions.length, 1)
  assert.equal(builtin.mastery[cycle.id].status, 'mastered')
  assert.equal(builtin.mastery[cycle.id].attempts, 2)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-cycle').due, dueBefore)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-cycle').fsrs.reps, 1)
  assert.equal(stored.reviews.length, 1)
})

test('pack revision keeps harmless edits, archives changed items, resets only affected progress, and adds new items empty', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory))
  let snapshot = await store.syncBuiltin({ locale: 'zh' })
  const courseId = snapshot.courses.find(item => item.origin === 'builtin').id
  const session = await store.startSession({ courseId, mode: 'quiz', nodeId: 'node-cycle', count: 10 })
  await store.answer({ courseId, sessionId: session.sessionId, questionId: 'q-cycle-source', response: 'b' })
  const modelQuestion = memory.state.courses.find(item => item.origin === 'builtin').questions.find(question => question.id === 'q-cycle-model')
  await store.answer({ courseId, sessionId: session.sessionId, questionId: modelQuestion.id, response: 'false' })
  await store.endSession({ courseId, sessionId: session.sessionId })
  await store.review({ courseId, cardId: 'card-node-cycle', rating: 'good' })
  snapshot = await store.review({ courseId, cardId: 'card-node-evidence', rating: 'good' })
  const oldStored = structuredClone(memory.state.courses.find(item => item.origin === 'builtin'))
  const preservedDue = oldStored.cards.find(card => card.id === 'card-node-evidence').due
  const oldCard = snapshot.courses.find(item => item.origin === 'builtin').cards.find(card => card.id === 'card-node-cycle')
  assert.ok(oldCard.fsrs)

  store = await openStudyStore(storageContext(memory), { builtinPack: updatedPack() })
  const updated = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(updated.builtinSync.action, 'updated')
  assert.equal(updated.builtinSync.previousRevision, 6)
  assert.equal(updated.builtinSync.packRevision, 7)
  const builtin = updated.courses.find(item => item.origin === 'builtin')
  assert.equal(builtin.id, courseId)
  assert.equal(builtin.packRevision, 7)
  assert.equal(builtin.updatedForVersion, '1.7.10')
  assert.equal(builtin.changeSummary, '测试更新：修正措辞并调整一道题。')
  assert.equal(builtin.questions.find(question => question.id === 'q-cycle-source').prompt, '第一次打开学习搭子时，这门内置课程从哪里来？（措辞修订）')
  assert.equal(builtin.questions.find(question => question.id === 'q-cycle-model').semanticVersion, 2)
  assert.equal(builtin.questions.find(question => question.id === 'q-cycle-model').answer, undefined)
  assert.equal(builtin.nodes.some(node => node.id === 'node-review'), false)
  assert.equal(builtin.questions.some(question => question.id === 'q-review-fsrs'), false)
  assert.equal(builtin.nodes.some(node => node.id === 'node-added'), true)
  assert.equal(builtin.mastery['node-added'].status, 'new')
  assert.equal(builtin.mastery['node-added'].attempts, 0)
  // The first question was only reworded and keeps its evidence. The second
  // became a new semantic version, so its old wrong answer is historical only.
  assert.equal(builtin.mastery['node-cycle'].attempts, 1)
  assert.equal(builtin.mastery['node-cycle'].correctQuestions, 1)
  assert.notEqual(builtin.mastery['node-cycle'].status, 'mastered')
  const stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.attempts.length, 2)
  assert.equal(stored.questions.find(question => question.id === 'q-cycle-model').answer, 'true')
  assert.equal(stored.retired.questions.some(question => question.id === 'q-cycle-model' && question.semanticVersion === 1), true)
  assert.equal(stored.retired.questions.some(question => question.id === 'q-cycle-source'), false)
  assert.equal(stored.retired.nodes.some(node => node.id === 'node-review'), true)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-cycle').fsrs, null)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-cycle').due, null)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-evidence').due, preservedDue)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-added').due, null)
  // A historical ended session still resolves the old question text and answer.
  const historical = await store.sessionResult({ courseId, sessionId: stored.sessions[0].id })
  assert.equal(historical.items.find(item => item.question.id === 'q-cycle-model').question.answer, 'false')
  assert.match(historical.items.find(item => item.question.id === 'q-cycle-source').question.prompt, /措辞修订/)
})

test('r5 to r6 adds the gap and role lessons empty while preserving existing built-in progress', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory), { builtinPack: packBeforeGapLessons() })
  let snapshot = await store.syncBuiltin({ locale: 'zh' })
  const old = snapshot.courses.find(item => item.origin === 'builtin')
  assert.equal(old.packRevision, 5)
  assert.equal(old.nodes.length, 10)
  assert.equal(old.questions.length, 14)
  const session = await store.startSession({ courseId: old.id, mode: 'quiz', nodeId: 'node-cycle', count: 10 })
  await store.answer({ courseId: old.id, sessionId: session.sessionId, questionId: 'q-cycle-source', response: 'b' })
  await store.answer({ courseId: old.id, sessionId: session.sessionId, questionId: 'q-cycle-model', response: 'false' })
  await store.endSession({ courseId: old.id, sessionId: session.sessionId })
  snapshot = await store.review({ courseId: old.id, cardId: 'card-node-cycle', rating: 'good' })
  const due = snapshot.courses.find(item => item.origin === 'builtin').cards.find(card => card.id === 'card-node-cycle').due
  assert.ok(due)

  store = await openStudyStore(storageContext(memory))
  const updated = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(updated.builtinSync.action, 'updated')
  assert.equal(updated.builtinSync.previousRevision, 5)
  assert.equal(updated.builtinSync.packRevision, 6)
  const builtin = updated.courses.find(item => item.origin === 'builtin')
  assert.equal(builtin.packRevision, 6)
  assert.equal(builtin.updatedForVersion, '1.7.9')
  assert.equal(builtin.nodes.length, 16)
  assert.equal(builtin.questions.length, 22)
  assert.equal(builtin.mastery['node-cycle'].status, 'mastered')
  assert.equal(builtin.mastery['node-cycle'].attempts, 2)
  assert.equal(builtin.cards.find(card => card.id === 'card-node-cycle').due, due)
  for (const id of ['node-misconceptions', 'node-delayed', 'node-roles', 'node-rehearsal']) {
    assert.equal(builtin.nodes.some(node => node.id === id), true)
    assert.equal(builtin.mastery[id].status, 'new')
    assert.equal(builtin.mastery[id].attempts, 0)
  }
  const stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.attempts.length, 2)
  assert.equal(stored.sessions.length, 1)
})

test('an unfinished session defers content updates; reset clears progress without touching user courses', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory))
  let snapshot = await store.syncBuiltin({ locale: 'zh' })
  await store.createCourse(userDraft())
  const builtin = snapshot.courses.find(item => item.origin === 'builtin')
  const session = await store.startSession({ courseId: builtin.id, mode: 'quiz', nodeId: 'node-cycle', count: 10 })
  await store.answer({ courseId: builtin.id, sessionId: session.sessionId, questionId: 'q-cycle-source', response: 'b' })
  store = await openStudyStore(storageContext(memory), { builtinPack: updatedPack() })
  const deferred = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(deferred.builtinSync.action, 'deferred')
  assert.equal(deferred.builtinSync.packRevision, 6)
  assert.equal(deferred.courses.find(item => item.origin === 'builtin').packRevision, 6)
  await store.endSession({ courseId: builtin.id, sessionId: session.sessionId })
  const applied = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(applied.builtinSync.action, 'updated')
  assert.equal(applied.courses.find(item => item.origin === 'builtin').packRevision, 7)
  const goal = await store.updateCourse({ courseId: builtin.id, weeklyGoal: 5, expectedRevision: memory.state.courses.find(item => item.origin === 'builtin').revision })
  assert.equal(goal.courses.find(item => item.origin === 'builtin').weeklyGoal, 5)
  await assert.rejects(() => store.updateCourse({ courseId: builtin.id, title: 'Renamed', expectedRevision: memory.state.courses.find(item => item.origin === 'builtin').revision }), error => error.code === 'builtin-course-readonly')
  await assert.rejects(() => store.deleteCourse({ courseId: builtin.id }), error => error.code === 'builtin-course-readonly')
  const reset = await store.resetBuiltin({ courseId: builtin.id, expectedRevision: memory.state.courses.find(item => item.origin === 'builtin').revision })
  const resetCourse = reset.courses.find(item => item.origin === 'builtin')
  const resetStored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(resetStored.attempts.length, 0)
  assert.equal(resetStored.sessions.length, 0)
  assert.equal(resetStored.reviews.length, 0)
  assert.equal(resetCourse.cards.every(card => card.fsrs === null && card.due === null), true)
  assert.equal(resetCourse.nodes.some(node => node.id === 'node-added'), true)
  assert.equal(reset.courses.find(item => item.origin === 'user').title, 'My private course')
})

test('unaffected active quiz and retell rounds continue when a built-in pack update applies', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory))
  const seeded = await store.syncBuiltin({ locale: 'zh' })
  const courseId = seeded.courses.find(item => item.origin === 'builtin').id
  const quiz = await store.startSession({ courseId, mode: 'quiz', nodeId: 'node-evidence', count: 10 })
  await store.answer({ courseId, sessionId: quiz.sessionId, questionId: 'q-evidence-fill', response: '不会' })
  const retell = await store.startRetell({ courseId, nodeId: 'node-cycle' })
  const answer = await store.submitRetell({ courseId, sessionId: retell.retellSession.id, text: '先理解，再回忆，然后用题目检查。' })

  store = await openStudyStore(storageContext(memory), { builtinPack: updatedPack() })
  const updated = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(updated.builtinSync.action, 'updated')
  const builtin = updated.courses.find(item => item.origin === 'builtin')
  assert.equal(builtin.packRevision, 7)
  assert.equal(builtin.nodes.some(node => node.id === 'node-added'), true)
  assert.equal(builtin.nodes.some(node => node.id === 'node-review'), false)
  assert.equal(builtin.sessions.some(session => session.id === quiz.sessionId && !session.endedAt), true)
  assert.equal(builtin.retellSessions.some(session => session.id === retell.retellSession.id && session.status === 'active'), true)
  assert.equal(builtin.retellAttempts.some(attempt => attempt.id === answer.retellAttempt.id), true)
  const stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.sessions.some(session => session.id === quiz.sessionId && !session.endedAt), true)
  assert.equal(stored.retellSessions.some(session => session.id === retell.retellSession.id && session.status === 'active'), true)
  const next = await store.answer({ courseId, sessionId: quiz.sessionId, questionId: 'q-evidence-two', response: ['a', 'b'] })
  assert.equal(next.result.outcome, 'correct')
})

test('legacy storage migrates its courses to user origin and a bad pack leaves old courses usable', async () => {
  const legacyUser = {
    id: 'legacy-user', title: 'Legacy', description: '', goal: '', language: 'en', weeklyGoal: 3,
    revision: 1, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    sources: [], chunks: [], nodes: [], questions: [], cards: [], sessions: [], attempts: [], reviews: [],
  }
  const memory = { state: { schemaVersion: 1, courses: [legacyUser] } }
  let store = await openStudyStore(storageContext(memory))
  let snapshot = store.snapshot()
  assert.equal(snapshot.courses[0].origin, 'user')
  snapshot = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(snapshot.courses.length, 2)
  const original = console.error
  let logged = ''
  console.error = (...args) => { logged += args.join(' ') }
  try {
    store = await openStudyStore(storageContext(memory), { builtinPack: { schemaVersion: 1, packId: 'broken', content: {} } })
    const failed = await store.syncBuiltin({ locale: 'zh' })
    assert.equal(failed.builtinSync.action, 'error')
    assert.equal(failed.courses.length, 2)
    assert.equal(failed.courses.filter(course => course.origin === 'builtin').length, 1)
    assert.equal(failed.courses.find(course => course.origin === 'user').title, 'Legacy')
    assert.match(logged, /invalid/i)
  } finally {
    console.error = original
  }
})
