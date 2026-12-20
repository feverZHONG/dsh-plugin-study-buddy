import { DELAYED_VARIANT_MS, MASTERY, FORMAT } from '../shared/contract.js'

export function descendants(nodes, rootId) {
  const result = new Set([rootId])
  let changed = true
  while (changed) {
    changed = false
    for (const node of nodes) {
      if (node.parentId !== null && result.has(node.parentId) && !result.has(node.id)) {
        result.add(node.id)
        changed = true
      }
    }
  }
  return result
}

export function leafNodeIds(nodes) {
  const parents = new Set(nodes.map(node => node.parentId).filter(Boolean))
  return nodes.filter(node => !parents.has(node.id)).map(node => node.id)
}

function latestAttemptFor(attempts, questionId, version = 1) {
  for (let i = attempts.length - 1; i >= 0; i -= 1) {
    if (attempts[i].questionId === questionId
      && (attempts[i].questionVersion ?? 1) === version
      && attempts[i].outcome !== 'pending') return attempts[i]
  }
  return null
}

export function nodeMastery(course, nodeId) {
  const questions = course.questions.filter(question => question.nodeId === nodeId)
  const byId = new Map(questions.map(question => [question.id, question]))
  const nodeAttempts = course.attempts.filter(attempt => attempt.nodeId === nodeId
    && byId.has(attempt.questionId)
    && (attempt.questionVersion ?? 1) === (byId.get(attempt.questionId).semanticVersion ?? 1))
  const latest = nodeAttempts.at(-1) ?? null
  const questionIds = [...new Set(questions.map(question => question.id))]
  const correctQuestionIds = questionIds.filter(id => {
    const question = byId.get(id)
    return latestAttemptFor(course.attempts, id, question.semanticVersion ?? 1)?.outcome === 'correct'
  })
  const lastOutcome = latest?.outcome ?? null
  let status = MASTERY.new
  if (lastOutcome === 'incorrect' || lastOutcome === 'partial') status = MASTERY.weak
  else if (nodeAttempts.length > 0) status = MASTERY.practicing
  if (correctQuestionIds.length >= 2 && lastOutcome === 'correct') status = MASTERY.mastered
  return {
    status,
    attempts: nodeAttempts.length,
    correctQuestions: correctQuestionIds.length,
    questionCount: questionIds.length,
    lastAttemptAt: latest?.at ?? null,
    criterion: { neededCorrectQuestions: 2, latestMustBeCorrect: true },
  }
}

export function deriveCourse(course, nowIso = new Date().toISOString()) {
  const leaves = leafNodeIds(course.nodes)
  const leafSet = new Set(leaves)
  const mastery = {}
  for (const node of course.nodes) {
    if (leafSet.has(node.id)) mastery[node.id] = nodeMastery(course, node.id)
  }
  const statuses = {}
  for (const node of course.nodes) {
    if (!leafSet.has(node.id)) continue
    statuses[node.id] = mastery[node.id].status
  }
  const childrenOf = new Map()
  for (const node of course.nodes) {
    if (node.parentId === null) continue
    if (!childrenOf.has(node.parentId)) childrenOf.set(node.parentId, [])
    childrenOf.get(node.parentId).push(node)
  }
  const aggregate = (node) => {
    if (leafSet.has(node.id)) return statuses[node.id]
    const children = childrenOf.get(node.id) ?? []
    const childStatuses = children.map(aggregate)
    if (childStatuses.length > 0 && childStatuses.every(status => status === MASTERY.mastered)) return MASTERY.mastered
    if (childStatuses.some(status => status === MASTERY.weak)) return MASTERY.weak
    if (childStatuses.some(status => status === MASTERY.practicing || status === MASTERY.mastered)) return MASTERY.practicing
    return MASTERY.new
  }
  for (const node of course.nodes) statuses[node.id] = aggregate(node)
  const counts = { new: 0, practicing: 0, weak: 0, mastered: 0 }
  for (const id of leaves) counts[statuses[id]] += 1
  const due = course.cards.filter(card => !card.suspended && (card.due === null || card.due <= nowIso)).length
  const retellSchedules = isRecord(course.retellSchedules) ? course.retellSchedules : {}
  const retellDue = leaves.filter(id => {
    const schedule = retellSchedules[id]
    return schedule && typeof schedule.due === 'string' && schedule.due <= nowIso
  }).length
  const retellPracticed = new Set((course.retellAttempts ?? [])
    .filter(attempt => attempt.status === 'assessed')
    .map(attempt => attempt.nodeId)).size
  const misconceptions = deriveMisconceptions(course)
  const pendingMisconceptions = misconceptions.counts.needsWork + misconceptions.counts.awaitingCheck
  const stats = {
    ...counts,
    totalPoints: leaves.length,
    totalQuestions: course.questions.filter(question => question.active).length,
    due,
    retellDue,
    retellPracticed,
    openMisconceptions: pendingMisconceptions,
    misconceptionsPending: pendingMisconceptions,
    misconceptionsNeedsWork: misconceptions.counts.needsWork,
    misconceptionsAwaitingCheck: misconceptions.counts.awaitingCheck,
    misconceptionsVerified: misconceptions.counts.verified,
    misconceptionsWithEvidence: misconceptions.counts.withEvidence,
    misconceptionsDelayedVerified: misconceptions.counts.delayedVerified,
    misconceptionsDelayedAwaitingCheck: misconceptions.counts.delayedAwaitingCheck,
    misconceptionsDelayedReady: misconceptions.counts.delayedReady,
    masteredPercent: leaves.length === 0 ? 0 : Math.round((counts.mastered / leaves.length) * 100),
  }
  const sessions = course.sessions.map(session => {
    const attempts = course.attempts.filter(attempt => attempt.sessionId === session.id)
    return {
      id: session.id,
      mode: session.mode,
      nodeId: session.nodeId,
      total: session.questionIds.length,
      answered: new Set(attempts.map(attempt => attempt.questionId)).size,
      correct: attempts.filter(attempt => attempt.outcome === 'correct').length,
      startedAt: session.createdAt,
      endedAt: session.endedAt,
    }
  })
  return { statuses, mastery, stats, sessions, misconceptions }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * A confirmed gap stays actionable until the learner verifies it. Only a later
 * cold round can supply evidence; an examiner saying "resolved" is advisory.
 */
export function deriveMisconceptions(course) {
  return deriveMisconceptionsAt(course, new Date().toISOString())
}

export function deriveMisconceptionsAt(course, nowIso) {
  const nowMs = Date.parse(nowIso)
  const nodes = new Map((course.nodes ?? []).map(node => [node.id, node]))
  const sessions = new Map((course.retellSessions ?? []).map(session => [session.id, session]))
  const attempts = course.retellAttempts ?? []
  const items = []
  for (const attempt of attempts) {
    const node = nodes.get(attempt.nodeId)
    if (!node || (attempt.nodeVersion ?? 1) !== (node.retellVersion ?? 1)) continue
    for (const gap of attempt.evaluation?.gaps ?? []) {
      if (gap.learnerVerdict !== 'accepted') continue
      let evidence = null
      if (Number.isInteger(gap.learnerVerdictRevision)) {
        const candidates = (course.retellSessions ?? [])
          .filter(session => session.nodeId === attempt.nodeId
            && (session.nodeVersion ?? 1) === (attempt.nodeVersion ?? 1)
            && session.mode === 'cold'
            && Number.isInteger(session.startRevision)
            && session.startRevision > gap.learnerVerdictRevision)
          .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
        for (const session of candidates) {
          const checked = attempts
            .filter(item => item.sessionId === session.id && item.status === 'assessed')
            .sort((a, b) => String(b.evaluatedAt ?? b.createdAt).localeCompare(String(a.evaluatedAt ?? a.createdAt)))[0]
          if (checked) {
            evidence = {
              sessionId: session.id,
              sessionMode: session.mode === 'targeted' ? 'targeted' : 'cold',
              attemptId: checked.id,
              assessedAt: checked.evaluatedAt ?? checked.createdAt,
              answer: checked.text,
            }
            break
          }
        }
      }
      const verifiedAt = gap.learnerVerifiedAt ?? null
      const verifiedMs = verifiedAt ? Date.parse(verifiedAt) : NaN
      const eligibleAtMs = Number.isFinite(verifiedMs) ? verifiedMs + DELAYED_VARIANT_MS : null
      const delayedVerifiedAt = gap.learnerDelayedVerifiedAt ?? null
      let delayedEvidence = null
      if (verifiedAt && Number.isFinite(verifiedMs)) {
        const candidates = (course.retellSessions ?? [])
          .filter(session => session.nodeId === attempt.nodeId
            && (session.nodeVersion ?? 1) === (attempt.nodeVersion ?? 1)
            && session.mode === 'variant'
            && Array.isArray(session.verifiedGapIds) && session.verifiedGapIds.includes(gap.id)
            && Number.isInteger(session.startRevision)
            && session.startRevision > (Number.isInteger(gap.learnerVerifiedRevision) ? gap.learnerVerifiedRevision : 0)
            && Date.parse(session.startedAt) - verifiedMs >= DELAYED_VARIANT_MS)
          .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
        for (const session of candidates) {
          const checked = attempts
            .filter(item => item.sessionId === session.id && item.status === 'assessed')
            .sort((a, b) => String(b.evaluatedAt ?? b.createdAt).localeCompare(String(a.evaluatedAt ?? a.createdAt)))[0]
          const delayMs = checked ? Date.parse(checked.createdAt) - verifiedMs : NaN
          if (!checked || !(delayMs >= DELAYED_VARIANT_MS)) continue
          const update = (checked.evaluation?.gapUpdates ?? []).find(item => item.gapId === gap.id)
          delayedEvidence = {
            sessionId: session.id,
            sessionMode: 'variant',
            attemptId: checked.id,
            assessedAt: checked.evaluatedAt ?? checked.createdAt,
            answer: checked.text,
            cue: session.variantCue ?? '',
            cueSource: session.variantSource === 'authored' ? 'authored' : 'derived',
            delayMs,
            examinerStatus: update?.status === 'resolved' ? 'resolved' : update?.status === 'open' ? 'open' : 'not-reported',
          }
          break
        }
      }
      const status = verifiedAt ? 'verified' : gap.modelStatus === 'resolved' ? 'awaiting-check' : 'needs-work'
      const delayedStatus = delayedVerifiedAt ? 'verified' : delayedEvidence ? 'awaiting-check' : verifiedAt
        ? (nowMs >= eligibleAtMs ? 'ready' : 'waiting') : 'unavailable'
      items.push({
        id: gap.id, attemptId: attempt.id, sessionId: attempt.sessionId, nodeId: attempt.nodeId,
        nodeTitle: node.title, nodeVersion: attempt.nodeVersion ?? 1, kind: gap.kind, point: gap.point,
        sourceIds: gap.sourceIds ?? [], status, examinerStatus: gap.modelStatus === 'resolved' ? 'resolved' : 'open',
        acceptedAt: gap.learnerVerdictAt ?? null, originAt: attempt.evaluatedAt ?? attempt.createdAt,
        originAnswer: attempt.text, verifiedAt: gap.learnerVerifiedAt ?? null,
        verifiedBySessionId: verifiedAt ? gap.verifiedBySessionId ?? null : null,
        evidence: verifiedAt ? null : evidence,
        canVerify: !verifiedAt && Boolean(evidence),
        evidenceLevel: delayedVerifiedAt ? 'delayed' : verifiedAt ? 'immediate' : evidence ? 'immediate-pending' : 'none',
        delayedVerifiedAt,
        delayedVerifiedBySessionId: delayedVerifiedAt ? gap.delayedVerifiedBySessionId ?? null : null,
        delayedVerifiedByAttemptId: delayedVerifiedAt ? gap.delayedVerifiedByAttemptId ?? null : null,
        delayedEligibleAt: eligibleAtMs === null ? null : new Date(eligibleAtMs).toISOString(),
        delayedStatus,
        canStartVariant: status === 'verified' && delayedStatus === 'ready',
        canVerifyDelayed: Boolean(verifiedAt && delayedEvidence && !delayedVerifiedAt),
        delayedEvidence,
      })
    }
  }
  const rank = { 'needs-work':0, 'awaiting-check':1, 'verified':2 }
  items.sort((a, b) => rank[a.status] - rank[b.status] || String(b.acceptedAt ?? b.originAt).localeCompare(String(a.acceptedAt ?? a.originAt)))
  const counts = {
    needsWork: items.filter(item => item.status === 'needs-work').length,
    awaitingCheck: items.filter(item => item.status === 'awaiting-check').length,
    verified: items.filter(item => item.status === 'verified').length,
    withEvidence: items.filter(item => item.canVerify).length,
    delayedVerified: items.filter(item => item.delayedVerifiedAt).length,
    delayedAwaitingCheck: items.filter(item => item.canVerifyDelayed).length,
    delayedReady: items.filter(item => item.canStartVariant).length,
  }
  return { items, counts }
}

export function publicCourse(course, nowIso = new Date().toISOString()) {
  const derived = deriveCourse(course, nowIso)
  const { attempts, reviews, sessions, retired, ...content } = course
  void attempts
  void reviews
  void sessions
  void retired
  return {
    ...content,
    questions: course.questions.map(question => ({
      id: question.id,
      nodeId: question.nodeId,
      type: question.type,
      prompt: question.prompt,
      options: question.options.map(option => ({ ...option })),
      order: question.order,
      active: question.active,
      semanticVersion: question.semanticVersion ?? 1,
    })),
    cards: course.cards.map(card => ({ ...card })),
    ...derived,
    weeklyActivity: weeklyActivity(course),
  }
}

function localDateKey(date) {
  return date.toISOString().slice(0, 10)
}

/** UTC buckets keep persisted statistics unambiguous; UI labels use the viewer's own wording for "this week". */
export function weeklyActivity(course) {
  const byDay = new Map()
  const add = (iso, kind) => {
    if (!iso) return
    const key = localDateKey(new Date(iso))
    const current = byDay.get(key) ?? { date: key, answers: 0, reviews: 0, correct: 0 }
    if (kind === 'answer') {
      current.answers += 1
      if (course.attempts.find(attempt => attempt.at === iso)?.outcome === 'correct') current.correct += 1
    } else current.reviews += 1
    byDay.set(key, current)
  }
  for (const attempt of course.attempts) add(attempt.at, 'answer')
  for (const review of course.reviews) add(review.at, 'review')
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-28)
}

export function makePublicState(state, nowIso = new Date().toISOString()) {
  return {
    format: FORMAT,
    now: nowIso,
    courses: state.courses.map(course => publicCourse(course, nowIso)),
  }
}
