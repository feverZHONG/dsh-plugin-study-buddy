import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { openStudyStore } from '../lib/store.js'
import { prepareGeneration } from '../lib/course.js'
import { canonicalJson, parseArchive, summarizeState } from '../lib/archive.js'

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
        { type: 'short', prompt: 'Explain.', answer: 'Try to recall before looking.' },
      ] }],
  }
  return prepareGeneration(JSON.stringify(raw), { sources: [{ name: 'notes.md', text: 'Active recall helps memory. Spacing reviews out improves retention.' }] })
}

function gap(id = 'gap-archive-1') {
  return { id, kind: 'missing', point: 'Explain why retrieval comes before checking the notes.', sourceIds: ['src-1-c0'] }
}

function evaluation(id) {
  return {
    verdict: 'partial', overview: 'Some explanation is present.', strengths: ['Named the first step.'],
    gaps: [gap(id)], gapUpdates: [], followUp: 'What evidence would show that this was retrieved from memory?',
    generatedAt: new Date().toISOString(),
  }
}

function resign(archive) {
  archive.integrity.digest = createHash('sha256').update(canonicalJson(archive.payload), 'utf8').digest('hex')
  return archive
}

async function richStore(memory, options) {
  const store = await openStudyStore(storageContext(memory), options)
  let snapshot = await store.syncBuiltin({ locale: 'zh' })
  const builtin = snapshot.courses.find(course => course.origin === 'builtin')
  const created = await store.createCourse(draft())
  const userId = created.createdCourseId
  const node = builtin.nodes.find(item => item.id === 'node-cycle')
  const question = builtin.questions.find(item => item.nodeId === node.id && item.type === 'single')

  const quiz = await store.startSession({ courseId: builtin.id, mode: 'quiz', nodeId: node.id, count: 12 })
  await store.answer({ courseId: builtin.id, sessionId: quiz.sessionId, questionId: question.id, response: 'b', submissionId: 'archive-quiz' })
  await store.endSession({ courseId: builtin.id, sessionId: quiz.sessionId })
  await store.review({ courseId: builtin.id, cardId: builtin.cards.find(card => card.nodeId === node.id).id, rating: 'good' })

  const first = await store.startRetell({ courseId: builtin.id, nodeId: node.id })
  const firstAnswer = await store.submitRetell({ courseId: builtin.id, sessionId: first.retellSession.id, text: 'First explanation saved for the archive.', submissionId: 'archive-retell-1' })
  await store.saveRetellEvaluation({ courseId: builtin.id, attemptId: firstAnswer.retellAttempt.id, evaluation: evaluation('gap-archive-1') })
  await store.setRetellGapVerdict({ courseId: builtin.id, attemptId: firstAnswer.retellAttempt.id, gapId: 'gap-archive-1', verdict: 'accepted' })
  await store.rateRetell({ courseId: builtin.id, sessionId: first.retellSession.id, rating: 'good' })

  const second = await store.startRetell({ courseId: builtin.id, nodeId: node.id })
  const secondAnswer = await store.submitRetell({ courseId: builtin.id, sessionId: second.retellSession.id, text: 'Second cold explanation with more detail and an example.', submissionId: 'archive-retell-2' })
  await store.saveRetellEvaluation({ courseId: builtin.id, attemptId: secondAnswer.retellAttempt.id, evaluation: { ...evaluation('gap-archive-new'), gaps: [], gapUpdates: [{ gapId: 'gap-archive-1', status: 'resolved' }] } })
  await store.verifyRetellGap({ courseId: builtin.id, attemptId: firstAnswer.retellAttempt.id, gapId: 'gap-archive-1', verified: true })
  await store.rateRetell({ courseId: builtin.id, sessionId: second.retellSession.id, rating: 'easy' })

  // Keep a real unfinished round in the archive. Restore must preserve that status,
  // never convert its waiting attempt into evidence or silently finish it.
  const open = await store.startRetell({ courseId: builtin.id, nodeId: node.id })
  await store.submitRetell({ courseId: builtin.id, sessionId: open.retellSession.id, text: 'A unfinished third explanation kept as waiting.', submissionId: 'archive-retell-3' })
  snapshot = store.snapshot()
  return { store, builtinId: builtin.id, userId, nodeId: node.id }
}

test('archive is self-describing, checksummed, tolerant of formatting, and restores an exact rich state', async () => {
  const memory = {}
  const { store, builtinId, userId, nodeId } = await richStore(memory)
  const before = store.snapshot()
  assert.equal(before.courses.length, 2)
  assert.equal(before.courses.find(course => course.id === builtinId).stats.misconceptionsVerified, 1)
  const archive = store.exportArchive()
  assert.equal(archive.format, 'study-buddy.archive')
  assert.equal(archive.formatVersion, 2)
  assert.equal(archive.payload.schemaVersion, 5)
  assert.equal(archive.createdBy.package, '@feverZHONG/dsh-plugin-study-buddy')
  assert.match(archive.integrity.digest, /^[a-f0-9]{64}$/)
  assert.equal(archive.payload.courses.find(course => course.id === userId).title, 'Memory')
  const compact = JSON.stringify(archive)
  assert.deepEqual(parseArchive(compact), archive)
  assert.deepEqual(parseArchive(JSON.stringify(archive, null, 2)), archive)
  const summary = summarizeState(archive.payload)
  assert.equal(summary.totals.courses, 2)
  assert.equal(summary.totals.userCourses, 1)
  assert.equal(summary.totals.builtinCourses, 1)
  assert.equal(summary.totals.pendingMisconceptions, 0)
  assert.equal(summary.totals.verifiedMisconceptions, 1)
  assert.equal(summary.totals.activeRetell, 1)
  assert.equal(summary.totals.retellAnswers, 3)
  assert.equal(summary.courses.find(course => course.id === userId).title, 'Memory')

  // Change the current store before restoring, so replacing rather than merging is visible.
  await store.updateCourse({ courseId: userId, title: 'Changed after export' })
  const cleared = await store.resetBuiltin({ courseId: builtinId })
  assert.equal(memory.state.courses.find(course => course.id === builtinId).retellAttempts.length, 0)
  assert.equal(memory.state.courses.find(course => course.id === userId).title, 'Changed after export')
  const preview = store.previewArchive(Buffer.from(compact, 'utf8'))
  assert.equal(preview.summary.totals.verifiedMisconceptions, 1)
  assert.equal(preview.summary.totals.activeRetell, 1)
  assert.equal(preview.current.totals.pendingMisconceptions, 0)
  assert.equal(preview.current.courses.find(course => course.id === userId).title, 'Changed after export')
  assert.equal(preview.undo, null)

  const restored = await store.restoreArchive({ token: preview.token })
  assert.equal(restored.courses.length, 2)
  assert.equal(restored.archiveRestore.summary.totals.retellAnswers, 3)
  assert.deepEqual(memory.state, archive.payload)
  assert.equal(restored.courses.find(course => course.id === builtinId).stats.misconceptionsVerified, 1)
  const unfinished = restored.courses.find(course => course.id === builtinId).retellSessions.find(session => session.status === 'active')
  assert.ok(unfinished)
  const waiting = memory.state.courses.find(course => course.id === builtinId).retellAttempts.find(attempt => attempt.sessionId === unfinished.id)
  assert.equal(waiting.status, 'waiting')
  assert.equal(waiting.evaluation, undefined)
  const status = store.archiveStatus()
  assert.equal(status.undo.available, true)
  assert.ok(status.undo.savedAt)

  // The same preview cannot replay, and a restored store survives reopening.
  await assert.rejects(() => store.restoreArchive({ token: preview.token }), error => error.code === 'archive-preview-invalid')
  const reopened = await openStudyStore(storageContext(memory))
  assert.equal(reopened.snapshot().courses.find(course => course.id === builtinId).stats.misconceptionsVerified, 1)
  assert.equal(reopened.archiveStatus().undo.available, true)
  assert.equal(reopened.archiveStatus().stateFingerprint, status.stateFingerprint)
})

test('undo restores the exact pre-restore records once, and later changes disable stale undo', async () => {
  const memory = {}
  const { store, builtinId, userId, nodeId } = await richStore(memory)
  const archive = store.exportArchive()
  await store.deleteCourse({ courseId: userId })
  await store.resetBuiltin({ courseId: builtinId })
  const preRestore = JSON.parse(JSON.stringify(memory.state))
  const preview = store.previewArchive(JSON.stringify(archive))
  await store.restoreArchive({ token: preview.token })
  assert.equal(store.snapshot().courses.length, 2)
  const status = store.archiveStatus()
  assert.equal(status.undo.available, true)
  const undone = await store.undoArchiveRestore({ expectedStateFingerprint: status.stateFingerprint })
  assert.equal(undone.archiveUndoResult.undoneAt.length > 0, true)
  assert.deepEqual(memory.state, preRestore)
  assert.equal(store.archiveStatus().undo, null)
  await assert.rejects(() => store.undoArchiveRestore({ expectedStateFingerprint: status.stateFingerprint }), error => error.code === 'archive-undo-missing')

  // Restore again, then perform normal work: the old undo slot must no longer apply.
  const secondPreview = store.previewArchive(JSON.stringify(archive))
  await store.restoreArchive({ token: secondPreview.token })
  await store.updateCourse({ courseId: userId, title: 'Work after restore' })
  assert.equal(store.archiveStatus().undo.available, false)
  await assert.rejects(() => store.undoArchiveRestore({ expectedStateFingerprint: store.archiveStatus().stateFingerprint }), error => error.code === 'archive-undo-unavailable')
  assert.equal(store.snapshot().courses.find(course => course.id === userId).title, 'Work after restore')
  assert.equal(store.snapshot().courses.find(course => course.id === builtinId).stats.misconceptionsVerified, 1)
  const reopened = await openStudyStore(storageContext(memory))
  assert.equal(reopened.archiveStatus().undo.available, false)
  assert.equal(reopened.snapshot().courses.find(course => course.id === userId).title, 'Work after restore')
})

test('preview is bound to current state and cannot restore over a concurrent change', async () => {
  const memory = {}
  const { store, userId } = await richStore(memory)
  const archive = store.exportArchive()
  const preview = store.previewArchive(JSON.stringify(archive))
  await store.updateCourse({ courseId: userId, title: 'Changed while preview open' })
  await assert.rejects(() => store.restoreArchive({ token: preview.token }), error => error.code === 'archive-state-changed')
  assert.equal(store.snapshot().courses.find(course => course.id === userId).title, 'Changed while preview open')
  await assert.rejects(() => store.restoreArchive({ token: 'missing-token' }), error => error.code === 'archive-preview-invalid')
})

test('host writes a new local archive file without overwriting earlier exports', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'study-buddy-archive-'))
  try {
    const memory = {}
    const { store } = await richStore(memory, { archiveDirectory:directory })
    const first = await store.writeArchiveFile()
    assert.equal(dirname(first.path), directory)
    assert.match(first.name, /^study-buddy-.*\.json$/)
    assert.equal(first.formatVersion, 2)
    assert.equal(first.courses, 2)
    const firstOnDisk = JSON.parse(readFileSync(first.path, 'utf8'))
    assert.equal(firstOnDisk.format, 'study-buddy.archive')
    assert.equal(firstOnDisk.payload.courses.length, 2)
    assert.equal(statSync(first.path).size, first.bytes)
    assert.deepEqual(parseArchive(readFileSync(first.path, 'utf8')), firstOnDisk)
    const second = await store.writeArchiveFile()
    assert.notEqual(second.path, first.path)
    assert.equal(readFileSync(second.path, 'utf8').length > 0, true)
    assert.equal(JSON.parse(readFileSync(first.path, 'utf8')).integrity.digest, firstOnDisk.integrity.digest)
  } finally { rmSync(directory, { recursive:true, force:true }) }
})

test('corrupt, mismatched, future, and structurally unsafe archives are rejected without writing', async () => {
  const memory = {}
  const { store } = await richStore(memory)
  const original = store.exportArchive()
  const before = JSON.stringify(memory.state)

  const tampered = JSON.parse(JSON.stringify(original))
  tampered.payload.courses[0].title = 'Tampered title'
  assert.throws(() => parseArchive(JSON.stringify(tampered)), error => error.code === 'archive-integrity-failed')

  const future = JSON.parse(JSON.stringify(original))
  future.formatVersion = 99
  assert.throws(() => parseArchive(JSON.stringify(future)), error => error.code === 'unsupported-archive-version')

  const foreign = JSON.parse(JSON.stringify(original))
  foreign.format = 'something.else'
  assert.throws(() => parseArchive(JSON.stringify(foreign)), error => error.code === 'invalid-archive')

  const extra = JSON.parse(JSON.stringify(original))
  extra.payload.courses[0].unexpected = true
  assert.throws(() => parseArchive(JSON.stringify(resign(extra))), error => error.code === 'invalid-archive')

  const polluted = JSON.parse(JSON.stringify(original))
  polluted.payload.courses[0].retired.nodes = [JSON.parse('{"id":"retired-node","__proto__":{"polluted":true}}')]
  assert.throws(() => parseArchive(JSON.stringify(resign(polluted))), error => error.code === 'invalid-archive')

  const badRef = JSON.parse(JSON.stringify(original))
  badRef.payload.courses[0].questions[0].nodeId = 'missing-node'
  assert.throws(() => parseArchive(JSON.stringify(resign(badRef))), error => error.code === 'invalid-archive')

  const missingArray = JSON.parse(JSON.stringify(original))
  delete missingArray.payload.courses[0].retellAttempts
  assert.throws(() => parseArchive(JSON.stringify(resign(missingArray))), error => error.code === 'invalid-archive')

  const badFormat = JSON.parse(JSON.stringify(original))
  badFormat.payload.schemaVersion = 6
  assert.throws(() => parseArchive(JSON.stringify(resign(badFormat))), error => error.code === 'invalid-archive')

  assert.throws(() => parseArchive('{not json'), error => error.code === 'invalid-archive')
  assert.throws(() => parseArchive('[]'), error => error.code === 'invalid-archive')
  const legacy = JSON.parse(JSON.stringify(original))
  delete legacy.payload.courses[0].retired
  delete legacy.payload.courses[0].questions[0].semanticVersion
  const preview = store.previewArchive(JSON.stringify(resign(legacy)))
  assert.equal(preview.summary.totals.courses, 2)
  assert.equal(JSON.stringify(memory.state), before)
})

test('v0.5 archive format 1 (schema 4) is accepted and migrated to schema 5 without losing records', async () => {
  const memory = {}
  const { store, builtinId, userId } = await richStore(memory)
  const current = store.exportArchive()
  const old = JSON.parse(JSON.stringify(current))
  old.formatVersion = 1
  old.createdBy.version = '0.5.0'
  old.payload.schemaVersion = 4
  for (const course of old.payload.courses) {
    for (const session of course.retellSessions) {
      delete session.verifiedGapIds
      delete session.variantCue
      delete session.variantSource
    }
    for (const attempt of course.retellAttempts) {
      for (const gap of attempt.evaluation?.gaps ?? []) {
        delete gap.learnerVerifiedRevision
        delete gap.learnerDelayedVerifiedAt
        delete gap.delayedVerifiedBySessionId
        delete gap.delayedVerifiedByAttemptId
        delete gap.delayedExaminerStatus
        delete gap.delayedExaminerAt
        delete gap.delayedExaminerSessionId
      }
    }
  }
  const text = JSON.stringify(resign(old))
  assert.equal(parseArchive(text).formatVersion, 1)
  const preview = store.previewArchive(text)
  assert.equal(preview.migratedFromVersion, 1)
  assert.equal(preview.summary.totals.courses, 2)
  assert.equal(preview.summary.totals.verifiedMisconceptions, 1)
  const restored = await store.restoreArchive({ token:preview.token })
  assert.equal(memory.state.schemaVersion, 5)
  assert.equal(restored.courses.find(course => course.id === builtinId).stats.misconceptionsVerified, 1)
  assert.equal(restored.courses.find(course => course.id === userId).title, 'Memory')
  const migratedGap = memory.state.courses.find(course => course.id === builtinId).retellAttempts.flatMap(attempt => attempt.evaluation?.gaps ?? []).find(gap => gap.learnerVerifiedAt)
  assert.equal(migratedGap.learnerVerifiedRevision, 0)
  assert.equal(memory.state.courses.find(course => course.id === builtinId).retellSessions.every(session => Array.isArray(session.verifiedGapIds)), true)
})
