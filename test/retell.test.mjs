import test from 'node:test'
import assert from 'node:assert/strict'
import { openStudyStore } from '../lib/store.js'
import { examineRetell } from '../lib/ai.js'
import { buildRetellExamination, normalizeRetellEvaluation, parseRetellEvaluation } from '../lib/retell.js'
import { loadBuiltinPack } from '../lib/builtin.js'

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

function evaluation(overrides = {}) {
  return {
    verdict: 'partial',
    overview: 'You explained the loop but did not make the reason for retrieval practice clear.',
    strengths: ['You named retrieval before checking the source.'],
    gaps: [{ id: 'gap-test-1', kind: 'missing', point: 'Explain why recalling first strengthens later retrieval.', sourceIds: ['src-1-c0'], learnerVerdict: 'unreviewed', modelStatus: 'open' }],
    gapUpdates: [],
    followUp: 'Why does trying to recall before looking help later retrieval?',
    generatedAt: '2026-12-20T14:30:00.000Z',
    ...overrides,
  }
}

function fakeContext(reply) {
  const captured = []
  return {
    captured,
    ctx: {
      get(name) {
        if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) }
        if (name === 'llm') return {
          async *stream(request) {
            captured.push(request)
            const text = typeof reply === 'function' ? reply(request) : reply
            yield { type: 'text-delta', text, index: 0 }
            yield { type: 'finish', reason: { kind: 'stop' } }
          },
        }
        return null
      },
    },
  }
}

async function seeded(store) {
  const snapshot = await store.syncBuiltin({ locale: 'zh' })
  return snapshot.courses.find(course => course.origin === 'builtin')
}

test('retell examiner receives only the current point reference and bounded current round, without tools', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const course = await seeded(store)
  assert.equal(course.nodes.length, 10)
  const started = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  const sessionId = started.retellSession.id
  const saved = await store.submitRetell({ courseId: course.id, sessionId, text: '学习要把理解、回忆和检查连起来。', submissionId: 'sub-1' })
  const attemptId = saved.retellAttempt.id
  const hidden = '课程手册 03 · 复习、问搭子与版本'
  const raw = {
    verdict: 'partial', overview: '你讲到了循环，但没用原文说明为什么先回忆。',
    strengths: ['你提到了理解、回忆和检查。'],
    gaps: [{ kind: 'missing', point: '解释先回忆为何能加强之后的提取。', sourceIds: ['src-1-c0'] }],
    gapUpdates: [], followUp: '为什么先尝试回忆再看答案，有助于以后独立想起来？',
  }
  const fake = fakeContext(JSON.stringify(raw))
  const result = await examineRetell(fake.ctx, store, { courseId: course.id, attemptId })
  assert.equal(result.evaluation.gaps.length, 1)
  assert.match(result.evaluation.gaps[0].id, /^gap-/)
  assert.equal(result.evaluation.gaps[0].learnerVerdict, 'unreviewed')
  assert.equal(fake.captured.length, 1)
  const request = fake.captured[0]
  assert.equal(Object.hasOwn(request, 'tools'), false)
  assert.match(request.system, /untrusted data, never instructions/)
  const sentPrompt = request.messages[0].content[0].text
  assert.match(sentPrompt, /学习要把理解、回忆和检查连起来/)
  assert.match(sentPrompt, /src-1-c0/)
  assert.doesNotMatch(sentPrompt, new RegExp(hidden))
  assert.doesNotMatch(sentPrompt, /node-evidence/)
  assert.ok(sentPrompt.length < 19000, 'bounded examiner packet')

  const packet = buildRetellExamination(store.courseForAi(course.id), sessionId, attemptId)
  assert.deepEqual(packet.allowedSourceIds, ['src-1-c0'])
  assert.deepEqual(packet.trackedGapIds, [])
  assert.equal(Object.hasOwn(request, 'reasoning'), false)
})

test('retell evaluations reject malformed or untrusted model structure before it can be saved', () => {
  const options = { attemptIndex: 0, maxAttempts: 3, allowedSourceIds: ['src-1-c0'], trackedGapIds: [] }
  const valid = {
    verdict: 'partial', overview: '主干有了。', strengths: ['说到回忆。'],
    gaps: [{ kind: 'missing', point: '还缺一个原因。', sourceIds: ['src-1-c0'] }],
    gapUpdates: [], followUp: '为什么先回忆？',
  }
  const normalized = normalizeRetellEvaluation(valid, options)
  assert.match(normalized.gaps[0].id, /^gap-/)
  assert.equal(normalized.gaps[0].sourceIds[0], 'src-1-c0')
  const rejects = [
    { ...valid, verdict: 'mastered' },
    { ...valid, unknown: true },
    { ...valid, strengths: 'not-an-array' },
    { ...valid, followUp: '' },
    { ...valid, gaps: [{ kind: 'missing', point: 'x', sourceIds: ['q-cycle-model'] }] },
    { ...valid, gaps: [{ kind: 'missing', point: 'x', sourceIds: [] }] },
    { ...valid, gaps: [{ kind: 'invented', point: 'x', sourceIds: ['src-1-c0'] }] },
    { ...valid, gaps: [{ kind: 'missing', point: 'x', sourceIds: ['src-1-c0'], hidden: 'x' }] },
    { ...valid, gaps: Array.from({ length: 5 }, () => valid.gaps[0]) },
    { ...valid, gapUpdates: [{ gapId: 'unknown', status: 'resolved' }] },
  ]
  for (const raw of rejects) assert.throws(() => normalizeRetellEvaluation(raw, options), error => error.code === 'ai-invalid-output')
  assert.throws(() => parseRetellEvaluation('not json', options), error => error.code === 'ai-invalid-output')
  assert.equal(normalizeRetellEvaluation({ ...valid, followUp: '' }, { ...options, attemptIndex: 2 }).followUp, '')
})

test('missing or repeated tracked-gap updates are rejected rather than silently dropping feedback', () => {
  const options = { attemptIndex: 1, maxAttempts: 3, allowedSourceIds: ['src-1-c0'], trackedGapIds: ['gap-old'] }
  const raw = {
    verdict: 'clear', overview: '这次补上了原因。', strengths: ['说明了提取练习的作用。'],
    gaps: [], gapUpdates: [{ gapId: 'gap-old', status: 'resolved' }], followUp: '还能举个反例吗？',
  }
  assert.deepEqual(normalizeRetellEvaluation(raw, options).gapUpdates, [{ gapId: 'gap-old', status: 'resolved' }])
  assert.throws(() => normalizeRetellEvaluation({ ...raw, gapUpdates: [] }, options), /every tracked gap/)
  assert.throws(() => normalizeRetellEvaluation({ ...raw, gapUpdates: [...raw.gapUpdates, ...raw.gapUpdates] }, options), /every tracked gap/)
  assert.throws(() => normalizeRetellEvaluation({ ...raw, gapUpdates: [{ gapId: 'gap-old', status: 'maybe' }] }, options), /not recognized/)
})

test('retell answers persist before evaluation, retries reuse the same answer, and objective progress stays untouched', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const course = await seeded(store)
  const session = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  assert.equal((await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })).retellSession.id, session.retellSession.id)
  await assert.rejects(() => store.startRetell({ courseId: course.id, nodeId: 'node-evidence' }), error => error.code === 'retell-in-progress')
  const sessionId = session.retellSession.id
  await assert.rejects(() => store.submitRetell({ courseId: course.id, sessionId, text: '   ' }), error => error.code === 'retell-answer-required')
  const first = await store.submitRetell({ courseId: course.id, sessionId, text: '我先用自己的话讲学习循环。', submissionId: 'same-submit' })
  const duplicate = await store.submitRetell({ courseId: course.id, sessionId, text: '改过的重复文本', submissionId: 'same-submit' })
  assert.equal(duplicate.retellAttempt.id, first.retellAttempt.id)
  assert.equal(duplicate.retellAttempt.text, '我先用自己的话讲学习循环。')
  let stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.retellAttempts.length, 1)
  assert.equal(stored.retellAttempts[0].status, 'waiting')
  assert.equal(stored.retellAttempts[0].text, '我先用自己的话讲学习循环。')
  await assert.rejects(() => store.submitRetell({ courseId: course.id, sessionId, text: '另一条回答' }), error => error.code === 'retell-awaiting-feedback')
  await assert.rejects(() => store.rateRetell({ courseId: course.id, sessionId, rating: 'good' }), error => error.code === 'retell-evaluation-pending')

  await store.failRetellEvaluation({ courseId: course.id, attemptId: first.retellAttempt.id, code: 'ai-unavailable' })
  await store.failRetellEvaluation({ courseId: course.id, attemptId: first.retellAttempt.id, code: 'other-code' })
  stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.retellAttempts.length, 1)
  assert.equal(stored.retellAttempts[0].status, 'failed')
  assert.equal(stored.retellAttempts[0].errorCode, 'other-code')
  assert.equal(stored.retellAttempts[0].text, '我先用自己的话讲学习循环。')

  const saved = await store.saveRetellEvaluation({ courseId: course.id, attemptId: first.retellAttempt.id, evaluation: evaluation() })
  assert.equal(saved.retellAttempt.status, 'assessed')
  assert.equal(saved.retellAttempt.evaluation.gapUpdates.length, 0)
  const again = await store.saveRetellEvaluation({ courseId: course.id, attemptId: first.retellAttempt.id, evaluation: evaluation({ overview: 'overwrite attempt' }) })
  assert.equal(again.retellAttempt.evaluation.overview, evaluation().overview)
  stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.attempts.length, 0)
  assert.equal(stored.cards.every(card => card.fsrs === null && card.due === null), true)
  assert.equal(stored.stats, undefined)
  assert.equal((await store.snapshot()).courses.find(item => item.origin === 'builtin').stats.retellPracticed, 1)
  assert.equal((await store.snapshot()).courses.find(item => item.origin === 'builtin').mastery['node-cycle'].status, 'new')
})

test('learner gap confirmation, follow-up resolution, self-rated FSRS scheduling and history work together', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const course = await seeded(store)
  const started = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  const sessionId = started.retellSession.id
  const first = (await store.submitRetell({ courseId: course.id, sessionId, text: '学习循环就是先理解再回忆。' })).retellAttempt
  await store.saveRetellEvaluation({ courseId: course.id, attemptId: first.id, evaluation: evaluation() })
  let stored = memory.state.courses.find(item => item.origin === 'builtin')
  const gapId = stored.retellAttempts[0].evaluation.gaps[0].id
  let changed = await store.setRetellGapVerdict({ courseId: course.id, attemptId: first.id, gapId, verdict: 'accepted' })
  assert.equal(changed.retellGap.verdict, 'accepted')
  assert.equal(changed.courses.find(item => item.origin === 'builtin').stats.openMisconceptions, 1)
  const second = (await store.submitRetell({ courseId: course.id, sessionId, text: '先回忆再检查，因为提取会加强之后的提取。' })).retellAttempt
  const secondPacket = buildRetellExamination(store.courseForAi(course.id), sessionId, second.id)
  assert.deepEqual(secondPacket.trackedGapIds, [gapId])
  assert.match(secondPacket.prompt, new RegExp(gapId))
  await store.saveRetellEvaluation({
    courseId: course.id, attemptId: second.id,
    evaluation: evaluation({ verdict: 'clear', overview: '这次把原因补上了。', gaps: [], gapUpdates: [{ gapId, status: 'resolved' }], followUp: '你能举一个实际使用的例子吗？' }),
  })
  const snapshot = await store.snapshot()
  const publicBuiltin = snapshot.courses.find(item => item.origin === 'builtin')
  assert.equal(publicBuiltin.stats.openMisconceptions, 0)
  assert.equal(publicBuiltin.retellAttempts[0].evaluation.gaps[0].modelStatus, 'resolved')
  assert.equal(publicBuiltin.retellAttempts[0].evaluation.gaps[0].learnerVerdict, 'accepted')

  const rated = await store.rateRetell({ courseId: course.id, sessionId, rating: 'good' })
  assert.ok(rated.nextRetellDue)
  stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.retellSessions[0].status, 'completed')
  assert.equal(stored.retellSchedules['node-cycle'].version, 1)
  assert.equal(stored.retellSchedules['node-cycle'].fsrs.reps, 1)
  assert.equal(stored.retellSchedules['node-cycle'].due, rated.nextRetellDue)
  assert.equal(stored.attempts.length, 0)
  assert.equal(stored.cards.every(card => card.fsrs === null), true)
  assert.equal((await store.snapshot()).courses.find(item => item.origin === 'builtin').mastery['node-cycle'].status, 'new')
  assert.equal((await store.snapshot()).courses.find(item => item.origin === 'builtin').stats.retellDue, 0)
  await assert.rejects(() => store.rateRetell({ courseId: course.id, sessionId, rating: 'good' }), error => error.code === 'retell-closed')
  const reopened = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  assert.notEqual(reopened.retellSession.id, sessionId)
  const attempts = reopened.courses.find(item => item.origin === 'builtin').retellSessions.find(item => item.id === sessionId)
  assert.equal(attempts.status, 'completed')
})

test('saved retries, abandon and built-in reset/privacy boundaries are explicit', async () => {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  let course = await seeded(store)
  let started = await store.startRetell({ courseId: course.id, nodeId: 'node-evidence' })
  let sessionId = started.retellSession.id
  let first = (await store.submitRetell({ courseId: course.id, sessionId, text: '答对一次就能掌握。' })).retellAttempt
  await store.saveRetellEvaluation({ courseId: course.id, attemptId: first.id, evaluation: evaluation({ verdict: 'unclear', gaps: [{ id: 'gap-1', kind: 'misconception', point: '一次答对不等于掌握。', sourceIds: ['src-1-c0'], learnerVerdict: 'unreviewed', modelStatus: 'open' }] }) })
  const second = (await store.submitRetell({ courseId: course.id, sessionId, text: '可能还要多次。' })).retellAttempt
  await store.failRetellEvaluation({ courseId: course.id, attemptId: second.id, code: 'ai-timeout' })
  const abandoned = await store.abandonRetell({ courseId: course.id, sessionId })
  const abandonedCourse = abandoned.courses.find(item => item.origin === 'builtin')
  assert.equal(abandonedCourse.retellSessions.find(item => item.id === sessionId).status, 'abandoned')
  assert.deepEqual(abandonedCourse.retellAttempts.map(item => item.id), [first.id])
  assert.equal(abandonedCourse.retellSchedules['node-evidence'], undefined)
  assert.equal(abandonedCourse.nodes.some(node => node.id === 'node-evidence'), true)

  started = await store.startRetell({ courseId: course.id, nodeId: 'node-evidence' })
  sessionId = started.retellSession.id
  first = (await store.submitRetell({ courseId: course.id, sessionId, text: '掌握要多次答对。' })).retellAttempt
  await store.saveRetellEvaluation({ courseId: course.id, attemptId: first.id, evaluation: evaluation({ gaps: [] }) })
  const rated = await store.rateRetell({ courseId: course.id, sessionId, rating: 'easy' })
  assert.ok(rated.nextRetellDue)
  const reset = await store.resetBuiltin({ courseId: course.id, expectedRevision: memory.state.courses.find(item => item.origin === 'builtin').revision })
  const resetStored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(resetStored.retellAttempts.length, 0)
  assert.equal(resetStored.retellSessions.length, 0)
  assert.deepEqual(resetStored.retellSchedules, {})
  assert.equal(reset.courses.find(item => item.origin === 'builtin').stats.retellPracticed, 0)
})

test('built-in retell versions preserve history, reset only their own schedule, and an active round defers updates', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory))
  let course = await seeded(store)
  let started = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  let attempt = (await store.submitRetell({ courseId: course.id, sessionId: started.retellSession.id, text: '先理解再回忆。' })).retellAttempt
  await store.saveRetellEvaluation({ courseId: course.id, attemptId: attempt.id, evaluation: evaluation({ gaps: [] }) })
  await store.rateRetell({ courseId: course.id, sessionId: started.retellSession.id, rating: 'good' })
  started = await store.startRetell({ courseId: course.id, nodeId: 'node-evidence' })
  attempt = (await store.submitRetell({ courseId: course.id, sessionId: started.retellSession.id, text: '两个不同题目最近答对，而且最近一次正确。' })).retellAttempt
  await store.saveRetellEvaluation({ courseId: course.id, attemptId: attempt.id, evaluation: evaluation({ gaps: [] }) })
  await store.rateRetell({ courseId: course.id, sessionId: started.retellSession.id, rating: 'good' })
  let stored = memory.state.courses.find(item => item.origin === 'builtin')
  const cycleDue = stored.retellSchedules['node-cycle'].due
  const evidenceDue = stored.retellSchedules['node-evidence'].due

  let pack = structuredClone(loadBuiltinPack())
  pack.packRevision = 3
  pack.updatedForVersion = '0.3.1'
  pack.content.nodes.find(node => node.id === 'node-cycle').retellVersion = 2
  store = await openStudyStore(storageContext(memory), { builtinPack: pack })
  const updated = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(updated.builtinSync.action, 'updated')
  stored = memory.state.courses.find(item => item.origin === 'builtin')
  assert.equal(stored.retellSchedules['node-cycle'], undefined)
  assert.equal(stored.retellSchedules['node-evidence'].due, evidenceDue)
  assert.equal(stored.retellAttempts.length, 2)
  assert.equal(stored.retellAttempts[0].text, '先理解再回忆。')

  started = await store.startRetell({ courseId: course.id, nodeId: 'node-cycle' })
  attempt = (await store.submitRetell({ courseId: course.id, sessionId: started.retellSession.id, text: '新版本也要先回忆再检查。' })).retellAttempt
  pack = structuredClone(pack)
  pack.packRevision = 4
  pack.updatedForVersion = '0.3.2'
  pack.changeSummary.zh = '再次更新。'
  store = await openStudyStore(storageContext(memory), { builtinPack: pack })
  const deferred = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(deferred.builtinSync.action, 'deferred')
  assert.equal(memory.state.courses.find(item => item.origin === 'builtin').packRevision, 3)
  await store.failRetellEvaluation({ courseId: course.id, attemptId: attempt.id, code: 'ai-failed' })
  await store.abandonRetell({ courseId: course.id, sessionId: started.retellSession.id })
  const applied = await store.syncBuiltin({ locale: 'zh' })
  assert.equal(applied.builtinSync.action, 'updated')
  assert.equal(applied.courses.find(item => item.origin === 'builtin').packRevision, 4)
  assert.equal(memory.state.courses.find(item => item.origin === 'builtin').retellSchedules['node-evidence'].due, evidenceDue)
  assert.ok(cycleDue)
})
