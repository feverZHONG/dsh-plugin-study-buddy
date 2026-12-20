import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStudyStore } from '../lib/store.js'
import { buildArchive } from '../lib/archive.js'
import {
  CalibrationError, GAP_RATINGS, prepareCalibration, renderCalibrationReport, scoreCalibration, writeCalibrationKit,
} from '../scripts/examiner-calibration.mjs'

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

function evaluation(gaps, overrides = {}) {
  return {
    verdict: 'partial', overview: 'OVERVIEW-SHOULD-NOT-REACH-THE-RATER', strengths: ['STRENGTH-SHOULD-NOT-REACH-THE-RATER'],
    gaps, gapUpdates: [], followUp: 'What evidence shows you retrieved it without notes?', generatedAt: '2026-12-20T08:00:00.000Z', ...overrides,
  }
}

function gap(id, kind, point) {
  return { id, kind, point, sourceIds: ['src-1-c0'] }
}

async function calibrationArchiveText() {
  const memory = {}
  const store = await openStudyStore(storageContext(memory))
  const snapshot = await store.syncBuiltin({ locale: 'zh' })
  const courseId = snapshot.courses.find(course => course.origin === 'builtin').id

  // One session with two evaluated attempts: the second one must show the first
  // answer as prior context, but never the earlier examiner feedback.
  let started = await store.startRetell({ courseId, nodeId: 'node-cycle' })
  let answer = (await store.submitRetell({ courseId, sessionId: started.retellSession.id, text: 'FIRST-ANSWER-MARKER with only part of the idea.', submissionId: 'cal-1' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId: answer.id, evaluation: evaluation([
    gap('gap-cal-missing', 'missing', 'GAP-CLAIM-MISSING-UNIQUE'),
    gap('gap-cal-misconception', 'misconception', 'GAP-CLAIM-MISCONCEPTION-UNIQUE'),
  ]) })
  await store.setRetellGapVerdict({ courseId, attemptId: answer.id, gapId: 'gap-cal-missing', verdict: 'accepted' })
  await store.setRetellGapVerdict({ courseId, attemptId: answer.id, gapId: 'gap-cal-misconception', verdict: 'dismissed' })
  answer = (await store.submitRetell({ courseId, sessionId: started.retellSession.id, text: 'SECOND-ANSWER-MARKER adds an example.', submissionId: 'cal-2' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId: answer.id, evaluation: evaluation([
    gap('gap-cal-imprecise', 'imprecise', 'GAP-CLAIM-IMPRECISE-UNIQUE'),
  ], { verdict: 'clear', overview: 'SECOND-OVERVIEW-SHOULD-NOT-REACH-THE-RATER', strengths: [] }) })
  await store.rateRetell({ courseId, sessionId: started.retellSession.id, rating: 'good' })

  started = await store.startRetell({ courseId, nodeId: 'node-cycle' })
  answer = (await store.submitRetell({ courseId, sessionId: started.retellSession.id, text: 'THIRD-ANSWER-MARKER is from a later cold round.', submissionId: 'cal-3' })).retellAttempt
  await store.saveRetellEvaluation({ courseId, attemptId: answer.id, evaluation: evaluation([
    gap('gap-cal-unsupported', 'unsupported', 'GAP-CLAIM-UNSUPPORTED-UNIQUE'),
  ], { verdict: 'unclear', overview: 'THIRD-OVERVIEW-SHOULD-NOT-REACH-THE-RATER', strengths: [] }) })

  return { text: `${JSON.stringify(buildArchive(memory.state, { now: '2026-12-20T09:00:00.000Z' }), null, 2)}\n`, memory }
}

function filledRatings(kit, rater, labelsByGapId, { missed = 'none' } = {}) {
  const ratings = JSON.parse(kit.files['ratings.template.json'])
  ratings.rater = rater
  for (const item of kit.key.items) {
    for (const claim of item.claims) ratings.items[item.itemId].gaps[claim.claimId] = labelsByGapId[claim.gapId]
    ratings.items[item.itemId].independentGaps = `Independent note for ${rater}`
    ratings.items[item.itemId].missed = missed
    ratings.items[item.itemId].notes = ''
  }
  return ratings
}

test('calibration kit is deterministic for a seed, keeps examiner labels in the key only, and never edits the archive', async () => {
  const { text } = await calibrationArchiveText()
  const before = JSON.parse(text)
  const now = '2026-12-21T01:00:00.000Z'
  const kit = prepareCalibration(text, { limit: 10, seed: 'pilot-seed-1', now })
  assert.equal(kit.key.format, 'study-buddy-examiner-calibration-key')
  assert.equal(kit.key.version, 1)
  assert.equal(kit.key.pluginVersion, '0.6.0')
  assert.equal(kit.key.archive.formatVersion, 2)
  assert.equal(kit.key.archive.createdAt, '2026-12-20T09:00:00.000Z')
  assert.equal(kit.key.assessedAttempts, 3)
  assert.equal(kit.key.eligibleAttempts, 3)
  assert.equal(kit.key.skippedWithoutContext, 0)
  assert.equal(kit.key.selectedAttempts, 3)
  assert.equal(kit.key.claims, 4)
  assert.match(kit.key.packetDigest, /^[a-f0-9]{64}$/)
  assert.equal(kit.key.createdAt, now)

  const context = kit.files['01-context.md']
  const claims = kit.files['02-claims.md']
  assert.match(context, /FIRST-ANSWER-MARKER/)
  assert.match(context, /SECOND-ANSWER-MARKER/)
  assert.match(context, /THIRD-ANSWER-MARKER/)
  assert.doesNotMatch(context, /GAP-CLAIM-/, 'the independent-reading file must not contain the examiner claims')
  assert.match(claims, /GAP-CLAIM-MISSING-UNIQUE/)
  assert.match(claims, /GAP-CLAIM-MISCONCEPTION-UNIQUE/)
  assert.match(claims, /GAP-CLAIM-IMPRECISE-UNIQUE/)
  assert.match(claims, /GAP-CLAIM-UNSUPPORTED-UNIQUE/)
  assert.match(claims, /missed/)
  assert.doesNotMatch(context, /OVERVIEW-SHOULD-NOT-REACH-THE-RATER|STRENGTH-SHOULD-NOT-REACH-THE-RATER/)
  assert.doesNotMatch(claims, /OVERVIEW-SHOULD-NOT-REACH-THE-RATER|STRENGTH-SHOULD-NOT-REACH-THE-RATER/)
  assert.doesNotMatch(context + claims, /学习者已忽略|学习者已记下|学习者尚未处理/, 'learner verdict labels stay out of the blinded packet')
  for (const item of kit.key.items) {
    assert.ok(!context.includes(item.courseId), 'raw course ids stay out of the rater packet')
    for (const claim of item.claims) {
      assert.ok(!context.includes(claim.gapId) && !claims.includes(claim.gapId), 'raw gap ids stay out of the rater packet')
      assert.ok(!context.includes(item.nodeId) && !claims.includes(item.nodeId), 'raw node ids stay out of the rater packet')
    }
  }
  // The second attempt's context includes the first learner answer from its
  // session, but not the first attempt's examiner feedback.
  const contextItems = context.split(/^## R-\d+$/m).slice(1)
  assert.equal(contextItems.length, 3)
  const withPrior = contextItems.find(section => section.includes('SECOND-ANSWER-MARKER'))
  assert.ok(withPrior)
  assert.match(withPrior, /FIRST-ANSWER-MARKER/)
  assert.doesNotMatch(withPrior, /GAP-CLAIM-|OVERVIEW-SHOULD/)
  const firstOnly = contextItems.find(section => section.includes('FIRST-ANSWER-MARKER') && !section.includes('SECOND-ANSWER-MARKER'))
  assert.ok(firstOnly)
  assert.doesNotMatch(firstOnly, /本轮此前回答/)

  const template = JSON.parse(kit.files['ratings.template.json'])
  assert.equal(template.format, 'study-buddy-examiner-calibration-ratings')
  assert.equal(template.packetDigest, kit.key.packetDigest)
  assert.equal(template.rater, '填写评审者代号')
  for (const item of kit.key.items) {
    assert.deepEqual(Object.keys(template.items[item.itemId].gaps), item.claims.map(claim => claim.claimId))
    for (const value of Object.values(template.items[item.itemId].gaps)) assert.equal(value, '')
  }
  const keyItemGapIds = kit.key.items.flatMap(item => item.claims.map(claim => claim.gapId)).sort()
  assert.deepEqual(keyItemGapIds, ['gap-cal-imprecise', 'gap-cal-misconception', 'gap-cal-missing', 'gap-cal-unsupported'])
  assert.equal(kit.key.items.find(item => item.attemptIndex === 1).claims.length, 1, 'second attempt in the same session is present')
  assert.equal(kit.key.items.find(item => item.claims.some(claim => claim.gapId === 'gap-cal-imprecise')).mode, 'cold')

  const again = prepareCalibration(text, { limit: 10, seed: 'pilot-seed-1', now })
  assert.equal(again.key.packetDigest, kit.key.packetDigest)
  assert.deepEqual(again.files, kit.files)
  assert.equal(JSON.stringify(JSON.parse(text)), JSON.stringify(before), 'preparing the kit must not edit the archive')
  assert.deepEqual(JSON.parse(kit.files['key.json']), kit.key)

  const one = prepareCalibration(text, { limit: 1, seed: 'pilot-seed-1' })
  assert.equal(one.key.selectedAttempts, 1)
  assert.equal(one.key.eligibleAttempts, 3)
  assert.ok(one.key.claims >= 1 && one.key.claims <= 2)
  assert.notEqual(one.key.packetDigest, kit.key.packetDigest)
})

test('calibration kit writes only into a new or empty directory and refuses to overwrite an earlier sheet', async () => {
  const { text } = await calibrationArchiveText()
  const root = mkdtempSync(join(tmpdir(), 'study-buddy-calibration-'))
  try {
    const archive = join(root, 'archive.json')
    writeFileSync(archive, text, 'utf8')
    const out = join(root, 'kit')
    const written = writeCalibrationKit(archive, out, { limit: 3, seed: 'write-test', now: '2026-12-21T02:00:00.000Z' })
    assert.equal(written.outDir, out)
    for (const name of ['01-context.md', '02-claims.md', 'ratings.template.json', 'key.json', 'README.md']) {
      assert.ok(readFileSync(join(out, name), 'utf8').length > 0, `${name} should be written`)
    }
    const key = JSON.parse(readFileSync(join(out, 'key.json'), 'utf8'))
    assert.equal(key.selectedAttempts, 3)
    assert.match(readFileSync(join(out, 'README.md'), 'utf8'), /不是学习效果/)
    assert.throws(() => writeCalibrationKit(archive, out, { limit: 3, seed: 'write-test' }), error => error instanceof CalibrationError && /不是空的|拒绝覆盖/.test(error.message))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('calibration scoring validates labels and digest, reports distributions, and computes descriptive inter-rater agreement', async () => {
  const { text } = await calibrationArchiveText()
  const kit = prepareCalibration(text, { limit: 10, seed: 'score-seed', now: '2026-12-21T03:00:00.000Z' })
  const labelsA = { 'gap-cal-missing': 'supported', 'gap-cal-misconception': 'overstated', 'gap-cal-imprecise': 'unsupported', 'gap-cal-unsupported': 'supported' }
  const a = filledRatings(kit, 'rater-a', labelsA)

  const template = JSON.parse(kit.files['ratings.template.json'])
  assert.throws(() => scoreCalibration(kit.key, [template]), error => error instanceof CalibrationError && /未通过检查|必须填写|rater/.test(error.message))
  const wrongDigest = structuredClone(a)
  wrongDigest.packetDigest = '0'.repeat(64)
  assert.throws(() => scoreCalibration(kit.key, [wrongDigest]), error => error instanceof CalibrationError && /packetDigest/.test(error.message))
  const missingClaim = structuredClone(a)
  const firstItem = kit.key.items[0]
  delete missingClaim.items[firstItem.itemId].gaps[firstItem.claims[0].claimId]
  assert.throws(() => scoreCalibration(kit.key, [missingClaim]), error => error instanceof CalibrationError && /必须填写/.test(error.message))
  const badLabel = structuredClone(a)
  badLabel.items[firstItem.itemId].gaps[firstItem.claims[0].claimId] = 'looks fine'
  assert.throws(() => scoreCalibration(kit.key, [badLabel]), error => error instanceof CalibrationError && /supported、overstated/.test(error.message))
  const extraField = structuredClone(a)
  extraField.items[firstItem.itemId].verdict = 'clear'
  assert.throws(() => scoreCalibration(kit.key, [extraField]), error => error instanceof CalibrationError && /未知字段/.test(error.message))
  const secondA = structuredClone(a)
  assert.throws(() => scoreCalibration(kit.key, [a, secondA]), error => error instanceof CalibrationError && /代号重复/.test(error.message))

  const single = scoreCalibration(kit.key, [a])
  assert.equal(single.totalClaims, 4)
  assert.equal(single.expectedRatings, 4)
  assert.deepEqual(single.overall.counts, { supported: 2, overstated: 1, unsupported: 1, unsure: 0 })
  assert.equal(single.overall.decisive, 4)
  assert.equal(single.overall.supportedShareOfAll, 0.5)
  assert.equal(single.overall.supportedShareOfDecisive, 0.5)
  assert.deepEqual(single.byKind.missing, { supported: 1, overstated: 0, unsupported: 0, unsure: 0 })
  assert.deepEqual(single.byKind.misconception, { supported: 0, overstated: 1, unsupported: 0, unsure: 0 })
  assert.deepEqual(single.byKind.unsupported, { supported: 1, overstated: 0, unsupported: 0, unsure: 0 })
  assert.equal(single.missed.none, 3)
  assert.equal(single.perRater[0].counts.supported, 2)
  assert.deepEqual(single.interRater, [])

  const labelsB = { 'gap-cal-missing': 'supported', 'gap-cal-misconception': 'unsupported', 'gap-cal-imprecise': 'unsupported', 'gap-cal-unsupported': 'unsupported' }
  const b = filledRatings(kit, 'rater-b', labelsB, { missed: 'possible' })
  const pair = scoreCalibration(kit.key, [a, b])
  assert.equal(pair.overall.total, 8)
  assert.deepEqual(pair.overall.counts, { supported: 3, overstated: 1, unsupported: 4, unsure: 0 })
  assert.equal(pair.interRater.length, 1)
  assert.equal(pair.interRater[0].commonClaims, 4)
  assert.equal(pair.interRater[0].exactAgreementCount, 2)
  assert.equal(pair.interRater[0].exactAgreementRate, 0.5)
  assert.equal(pair.interRater[0].decisivePairs, 4)
  assert.equal(pair.interRater[0].binaryAgreementCount, 3)
  assert.equal(pair.interRater[0].binaryAgreementRate, 0.75)
  assert.ok(Math.abs(pair.interRater[0].kappa - 0.5) < 1e-12)
  assert.equal(pair.missed.none, 3)
  assert.equal(pair.missed.possible, 3)
  assert.equal(pair.missed.clear, 0)
  const markdown = renderCalibrationReport(pair)
  assert.match(markdown, /考官缺口人工校准汇总/)
  assert.match(markdown, /0\.500/)
  assert.match(markdown, /不是“考官可靠”的证明|不是“考官可靠”的证明|不是.*证明/)
  assert.match(markdown, /没有预设通过线/)
  assert.equal(GAP_RATINGS.length, 4)
})
