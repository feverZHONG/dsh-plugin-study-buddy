import test from 'node:test'
import assert from 'node:assert/strict'
import { openStudyStore } from '../lib/store.js'
import { buildRetellExamination, trackedRetellGaps } from '../lib/retell.js'
import { deriveMisconceptionsAt } from '../lib/domain.js'
import { prepareGeneration } from '../lib/course.js'
import { parseArchive } from '../lib/archive.js'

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
    verdict:'partial', overview:'First explanation evaluated.', strengths:['Named part of the idea.'],
    gaps:[{ id:'gap-delay-1', kind:'missing', point:'Explain why retrieval should happen before checking notes.', sourceIds:['src-1-c0'] }],
    gapUpdates:[], followUp:'What evidence shows you retrieved it without notes?', generatedAt:new Date().toISOString(), ...overrides,
  }
}

async function immediateVerified(memory) {
  const store = await openStudyStore(storageContext(memory))
  let snapshot = await store.syncBuiltin({ locale:'zh' })
  const courseId = snapshot.courses.find(course => course.origin === 'builtin').id
  let started = await store.startRetell({ courseId, nodeId:'node-cycle' })
  let answer = (await store.submitRetell({ courseId, sessionId:started.retellSession.id, text:'First explanation.', submissionId:'delay-1' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId:answer.id, evaluation:evaluation() })
  await store.setRetellGapVerdict({ courseId, attemptId:answer.id, gapId:'gap-delay-1', verdict:'accepted' })
  await store.rateRetell({ courseId, sessionId:started.retellSession.id, rating:'good' })
  started = await store.startRetell({ courseId, nodeId:'node-cycle' })
  answer = (await store.submitRetell({ courseId, sessionId:started.retellSession.id, text:'A later cold explanation.', submissionId:'delay-2' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId:answer.id, evaluation:evaluation({ verdict:'clear', overview:'Clear cold answer.', gaps:[], gapUpdates:[{ gapId:'gap-delay-1', status:'resolved' }] }) })
  await store.verifyRetellGap({ courseId, gapId:'gap-delay-1', verified:true })
  await store.rateRetell({ courseId, sessionId:started.retellSession.id, rating:'hard' })
  return { store, courseId }
}

function gapIn(memory, courseId) {
  return memory.state.courses.find(course => course.id === courseId).retellAttempts
    .flatMap(attempt => attempt.evaluation?.gaps ?? []).find(gap => gap.id === 'gap-delay-1')
}

test('delayed variant needs 24 hours from learnerVerifiedAt, tracks the verified gap, and user confirmation stays separate from examiner opinion', async () => {
  const memory = {}
  let { store, courseId } = await immediateVerified(memory)
  let item = store.snapshot().courses.find(course => course.id === courseId).misconceptions.items[0]
  assert.equal(item.status, 'verified')
  assert.equal(item.evidenceLevel, 'immediate')
  assert.equal(item.delayedStatus, 'waiting')
  assert.equal(item.delayedVerifiedAt, null)
  assert.equal(item.canStartVariant, false)
  const verifiedAt = gapIn(memory, courseId).learnerVerifiedAt
  assert.ok(Number.isInteger(gapIn(memory, courseId).learnerVerifiedRevision))
  assert.equal(item.delayedEligibleAt, new Date(Date.parse(verifiedAt) + 24 * 60 * 60 * 1000).toISOString())
  await assert.rejects(() => store.startRetell({ courseId, nodeId:'node-cycle', mode:'variant' }), error => error.code === 'retell-variant-not-ready')

  // Backdate only the learner confirmation anchor, then reopen. Publishing the
  // round itself happened already; the FSRS hard due time stays in the future.
  gapIn(memory, courseId).learnerVerifiedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
  store = await openStudyStore(storageContext(memory))
  item = store.snapshot().courses.find(course => course.id === courseId).misconceptions.items[0]
  assert.equal(item.delayedStatus, 'ready')
  assert.equal(item.canStartVariant, true)
  let started = await store.startRetell({ courseId, nodeId:'node-cycle', mode:'variant' })
  const session = started.retellSession
  assert.equal(session.mode, 'variant')
  assert.deepEqual(session.verifiedGapIds, ['gap-delay-1'])
  assert.equal(session.variantSource, 'authored')
  assert.match(session.variantCue, /同学说 AI 讲得很清楚/)

  let rawCourse = memory.state.courses.find(course => course.id === courseId)
  assert.deepEqual(trackedRetellGaps(rawCourse, session.id).map(gap => [gap.id, gap.status]), [['gap-delay-1', 'previously-verified']])
  const variantAnswer = (await store.submitRetell({ courseId, sessionId:session.id, text:'I would first try to recall the four steps, then use a question to check, and notice that local reading and cards still work offline.', submissionId:'delay-variant-1' })).retellAttempt
  rawCourse = memory.state.courses.find(course => course.id === courseId)
  const packet = buildRetellExamination(rawCourse, session.id, variantAnswer.id)
  assert.match(packet.prompt, /<retell-task>/)
  assert.match(packet.prompt, /同学说 AI 讲得很清楚/)
  assert.deepEqual(packet.trackedGapIds, ['gap-delay-1'])
  assert.doesNotMatch(packet.prompt, /A later cold explanation/)

  // The real examiner is allowed to disagree; it never gates the learner's confirm button.
  await store.saveRetellEvaluation({ courseId, attemptId:variantAnswer.id, evaluation:evaluation({ gaps:[], gapUpdates:[{ gapId:'gap-delay-1', status:'open' }] }) })
  let derived = store.snapshot().courses.find(course => course.id === courseId)
  item = derived.misconceptions.items[0]
  assert.equal(item.delayedStatus, 'awaiting-check')
  assert.equal(item.canVerifyDelayed, true)
  assert.equal(item.delayedVerifiedAt, null)
  assert.equal(item.delayedEvidence.examinerStatus, 'open')
  assert.equal(item.delayedEvidence.sessionMode, 'variant')
  assert.equal(item.delayedEvidence.cueSource, 'authored')
  assert.ok(item.delayedEvidence.delayMs >= 24 * 60 * 60 * 1000)
  assert.equal(item.delayedEvidence.answer, 'I would first try to recall the four steps, then use a question to check, and notice that local reading and cards still work offline.')
  assert.equal(derived.stats.misconceptionsDelayedAwaitingCheck, 1)
  assert.equal(derived.stats.misconceptionsDelayedVerified, 0)

  const confirmed = await store.verifyDelayedRetellGap({ courseId, gapId:'gap-delay-1', verified:true, expectedRevision:derived.revision })
  item = confirmed.courses.find(course => course.id === courseId).misconceptions.items[0]
  assert.equal(item.status, 'verified')
  assert.equal(item.evidenceLevel, 'delayed')
  assert.equal(item.delayedStatus, 'verified')
  assert.ok(item.delayedVerifiedAt)
  assert.equal(item.delayedVerifiedBySessionId, session.id)
  assert.equal(item.delayedVerifiedByAttemptId, variantAnswer.id)
  assert.equal(item.delayedEvidence.examinerStatus, 'open', 'delayed evidence preserves the examiner reservation; user decision is separate')
  assert.equal(confirmed.courses.find(course => course.id === courseId).stats.misconceptionsDelayedVerified, 1)
  await store.rateRetell({ courseId, sessionId:session.id, rating:'easy' })

  const undoneDelayed = await store.verifyDelayedRetellGap({ courseId, gapId:'gap-delay-1', verified:false })
  item = undoneDelayed.courses.find(course => course.id === courseId).misconceptions.items[0]
  assert.equal(item.status, 'verified')
  assert.equal(item.evidenceLevel, 'immediate')
  assert.equal(item.learnerDelayedVerifiedAt, undefined)
  assert.equal(item.canVerifyDelayed, true, 'the variant answer stays available after undoing only the delayed confirmation')
  assert.equal(undoneDelayed.courses.find(course => course.id === courseId).stats.misconceptionsDelayedVerified, 0)

  const resetAll = await store.verifyRetellGap({ courseId, gapId:'gap-delay-1', verified:false })
  item = resetAll.courses.find(course => course.id === courseId).misconceptions.items[0]
  assert.equal(gapIn(memory, courseId).learnerVerifiedAt, undefined)
  assert.equal(gapIn(memory, courseId).learnerDelayedVerifiedAt, undefined)
  assert.equal(item.canVerifyDelayed, false)
  assert.equal(gapIn(memory, courseId).learnerVerifiedRevision, undefined)
})

test('a user-owned course without authored variants gets a generic new-situation cue, never model-generated content', async () => {
  const memory = {}
  let store = await openStudyStore(storageContext(memory))
  const raw = {
    title:'Memory', description:'A course', nodes:[{ key:'n', parentKey:null, title:'Retrieval', summary:'Recall helps.', sourceIds:['src-1-c0'], flashcard:{ front:'Why recall?', back:'It strengthens access.' }, questions:[{ type:'short', prompt:'Explain retrieval.', answer:'Try to recall before looking.' }] }],
  }
  const draft = prepareGeneration(JSON.stringify(raw), { sources:[{ name:'notes.md', text:'Active recall helps memory. Spacing reviews out improves retention.' }] })
  const snapshot = await store.createCourse(draft)
  const courseId = snapshot.createdCourseId
  const nodeId = snapshot.courses[0].nodes[0].id
  let started = await store.startRetell({ courseId, nodeId })
  let answer = (await store.submitRetell({ courseId, sessionId:started.retellSession.id, text:'Retrieve from memory first.', submissionId:'u1' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId:answer.id, evaluation:evaluation({ gaps:[{ id:'gap-user', kind:'missing', point:'Explain why recall before reading helps.', sourceIds:[draft.chunks[0].id] }], followUp:'Why?' }) })
  await store.setRetellGapVerdict({ courseId, attemptId:answer.id, gapId:'gap-user', verdict:'accepted' })
  await store.rateRetell({ courseId, sessionId:started.retellSession.id, rating:'good' })
  started = await store.startRetell({ courseId, nodeId })
  answer = (await store.submitRetell({ courseId, sessionId:started.retellSession.id, text:'Trying to recall strengthens access to memory, then I can check.', submissionId:'u2' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId:answer.id, evaluation:evaluation({ verdict:'clear', gaps:[], gapUpdates:[{ gapId:'gap-user', status:'resolved' }], followUp:'' }) })
  await store.verifyRetellGap({ courseId, gapId:'gap-user', verified:true })
  await store.rateRetell({ courseId, sessionId:started.retellSession.id, rating:'good' })
  const gap = memory.state.courses[0].retellAttempts.flatMap(attempt => attempt.evaluation?.gaps ?? []).find(item => item.id === 'gap-user')
  gap.learnerVerifiedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
  store = await openStudyStore(storageContext(memory))
  const variant = (await store.startRetell({ courseId, nodeId, mode:'variant' })).retellSession
  assert.equal(variant.mode, 'variant')
  assert.deepEqual(variant.verifiedGapIds, ['gap-user'])
  assert.equal(variant.variantSource, 'derived')
  assert.match(variant.variantCue, /换到一个你自己的新情境/)
  assert.deepEqual(deriveMisconceptionsAt(memory.state.courses[0], new Date().toISOString()).items.map(item => item.id), ['gap-user'])
})

test('archive v2 preserves delayed variant sessions, cue metadata and separate learner confirmations through reset and restore', async () => {
  const memory = {}
  let { store, courseId } = await immediateVerified(memory)
  gapIn(memory, courseId).learnerVerifiedAt = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()
  store = await openStudyStore(storageContext(memory))
  let started = await store.startRetell({ courseId, nodeId:'node-cycle', mode:'variant' })
  const sessionId = started.retellSession.id
  const answer = (await store.submitRetell({ courseId, sessionId, text:'A different cue, answered again from memory.', submissionId:'variant-archive' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId:answer.id, evaluation:evaluation({ verdict:'clear', overview:'This different cue is still explained clearly.', gaps:[], gapUpdates:[{ gapId:'gap-delay-1', status:'resolved' }], followUp:'' }) })
  await store.rateRetell({ courseId, sessionId, rating:'good' })
  await store.verifyDelayedRetellGap({ courseId, gapId:'gap-delay-1', verified:true })
  const archive = store.exportArchive()
  assert.equal(archive.formatVersion, 2)
  assert.equal(archive.payload.schemaVersion, 5)
  assert.deepEqual(parseArchive(JSON.stringify(archive)), archive)
  const storedCourse = archive.payload.courses[0]
  const variant = storedCourse.retellSessions.find(session => session.mode === 'variant')
  assert.equal(variant.variantSource, 'authored')
  assert.deepEqual(variant.verifiedGapIds, ['gap-delay-1'])
  const gap = storedCourse.retellAttempts.flatMap(attempt => attempt.evaluation?.gaps ?? []).find(item => item.id === 'gap-delay-1')
  assert.ok(gap.learnerDelayedVerifiedAt)
  assert.ok(gap.learnerVerifiedAt)
  await store.resetBuiltin({ courseId })
  assert.equal(store.snapshot().courses[0].misconceptions.items.length, 0)
  const preview = store.previewArchive(JSON.stringify(archive))
  await store.restoreArchive({ token:preview.token })
  let item = store.snapshot().courses[0].misconceptions.items[0]
  assert.equal(item.evidenceLevel, 'delayed')
  assert.equal(item.delayedEvidence.examinerStatus, 'resolved')
  assert.equal(item.delayedEvidence.cueSource, 'authored')
  assert.equal(item.delayedEvidence.sessionId, sessionId)
  await store.verifyDelayedRetellGap({ courseId, gapId:'gap-delay-1', verified:false })
  item = store.snapshot().courses[0].misconceptions.items[0]
  assert.equal(item.evidenceLevel, 'immediate')
  assert.equal(item.delayedStatus, 'awaiting-check')
})
