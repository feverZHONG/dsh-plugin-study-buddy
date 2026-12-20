    function MisconceptionsPane({ course, t, language, onSnapshot, onCite, onStarted }) {
      const notebook = course.misconceptions ?? { items:[], counts:{} }
      const pending = notebook.items.filter(item => item.status === 'needs-work' || item.status === 'awaiting-check')
      const verified = notebook.items.filter(item => item.status === 'verified')
      const [error, setError] = useState(null)
      const [busy, setBusy] = useState(null)
      const active = (course.retellSessions ?? []).find(session => session.status === 'active') ?? null
      const groups = []
      for (const item of pending) {
        let group = groups.find(candidate => candidate.nodeId === item.nodeId)
        if (!group) { group = { nodeId:item.nodeId, title:item.nodeTitle, items:[] }; groups.push(group) }
        group.items.push(item)
      }

      async function refresh() {
        try { onSnapshot(await studyApi.state()) } catch { /* keep last snapshot */ }
      }
      async function start(nodeId, mode, focusGapIds, key) {
        setBusy(key)
        setError(null)
        try {
          const data = await studyApi.startRetell({ courseId:course.id, nodeId, mode, focusGapIds })
          onSnapshot(data)
          onStarted()
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }
      async function verify(item, value) {
        setBusy(`verify-${item.id}`)
        setError(null)
        try {
          onSnapshot(await studyApi.verifyRetellGap({ courseId:course.id, gapId:item.id, verified:value, expectedRevision:course.revision }))
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }
      async function verifyDelayed(item, value) {
        setBusy(`verify-delayed-${item.id}`)
        setError(null)
        try {
          onSnapshot(await studyApi.verifyDelayedRetellGap({ courseId:course.id, gapId:item.id, verified:value, expectedRevision:course.revision }))
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }
      async function stopTracking(item) {
        if (!window.confirm(t('misconceptions.removeConfirm'))) return
        setBusy(`stop-${item.id}`)
        setError(null)
        try {
          onSnapshot(await studyApi.gapRetell({ courseId:course.id, attemptId:item.attemptId, gapId:item.id, verdict:'dismissed' }))
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }

      function gapCard(item) {
        const evidence = item.evidence
        const statusLabel = item.delayedVerifiedAt ? t('misconceptions.delayedVerified') : item.status === 'verified' ? t('misconceptions.verified') : item.status === 'awaiting-check' ? t('misconceptions.awaiting') : t('misconceptions.needsWork')
        return h('article', { key:item.id, className:`sb-misCard ${item.status}` },
          h('div', { className:'sb-misCardHead' },
            h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'6px' } },
              h('span', { className:'sb-retellKind' }, t(`retell.kind.${item.kind}`)),
              h('span', { className:`sb-misStatus ${item.status}` }, statusLabel)),
            h('span', { className:'sb-small sb-muted' }, item.acceptedAt ? t('misconceptions.acceptedAt', { date:retellDate(item.acceptedAt, language) }) : retellDate(item.originAt, language))),
          h('p', { className:'sb-prose sb-misPoint' }, item.point),
          h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'6px' } },
            h(CitationButtons, { sourceIds:item.sourceIds, course, onCite, t }),
            h('span', { className:'sb-small sb-muted' }, t('misconceptions.sourcesNote'))),
          h('details', { className:'sb-misDetails' },
            h('summary', null, t('misconceptions.originAnswer')),
            h('p', { className:'sb-prose sb-misAnswer' }, item.originAnswer),
            h('span', { className:'sb-small sb-muted' }, retellDate(item.originAt, language))),
          item.status !== 'verified' ? h('div', { className:'sb-misExaminer' },
            h('span', { className:`sb-dot ${item.examinerStatus === 'resolved' ? 'mastered' : 'weak'}`, 'aria-hidden':'true' }),
            h('span', null, item.examinerStatus === 'resolved' ? t('misconceptions.examinerResolved') : t('misconceptions.examinerStillOpen'))) : null,
          item.status === 'verified' ? h(React.Fragment, null,
            h('div', { className:'sb-misVerifiedMeta' },
              h('div', { className:'sb-row', style:{ gap:'7px' } },
                h('span', { className:`sb-misBadge ${item.delayedVerifiedAt ? 'sb-misDelayedBadge' : ''}` }, item.delayedVerifiedAt ? t('misconceptions.delayedLevel') : t('misconceptions.immediateLevel')),
                h('strong', null, t('misconceptions.verifiedAt', { date:retellDate(item.verifiedAt, language) }))),
              h('span', { className:'sb-small sb-muted' }, item.delayedVerifiedAt
                ? t('misconceptions.delayedVerifiedHint', { date:retellDate(item.delayedVerifiedAt, language) })
                : t('misconceptions.verifiedHint'))),
            item.delayedEvidence ? h('div', { className:'sb-misEvidence sb-misDelayedEvidence' },
              h('div', { className:'sb-misEvidenceHead' },
                h('strong', null, t('misconceptions.delayedEvidenceTitle')),
                h('span', { className:'sb-misBadge sb-misDelayedBadge' }, item.delayedVerifiedAt ? t('misconceptions.delayedEvidenceConfirmed') : t('misconceptions.delayedEvidenceReadyBadge'))),
              h('p', { className:'sb-small sb-muted', style:{ margin:'4px 0' } }, t('misconceptions.delayedEvidenceReady', { hours:Math.round(item.delayedEvidence.delayMs / 3600000), source:t(item.delayedEvidence.cueSource === 'authored' ? 'misconceptions.cueAuthored' : 'misconceptions.cueDerived') })),
              h('span', { className:'sb-small sb-muted' }, t('misconceptions.cueLabel')),
              h('p', { className:'sb-prose sb-misAnswer' }, item.delayedEvidence.cue),
              h('span', { className:'sb-small sb-muted' }, `${t('misconceptions.delayedAnswerLabel')} · ${retellDate(item.delayedEvidence.assessedAt, language)}`),
              h('p', { className:'sb-prose sb-misAnswer' }, item.delayedEvidence.answer),
              h('div', { className:'sb-misExaminer' },
                h('span', { className:`sb-dot ${item.delayedEvidence.examinerStatus === 'resolved' ? 'mastered' : 'weak'}`, 'aria-hidden':'true' }),
                h('span', null, item.delayedEvidence.examinerStatus === 'resolved' ? t('misconceptions.delayedExaminerResolved') : item.delayedEvidence.examinerStatus === 'open' ? t('misconceptions.delayedExaminerOpen') : t('misconceptions.delayedExaminerUnknown'))),
              item.canVerifyDelayed ? h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, item.delayedEvidence.examinerStatus === 'open' ? t('misconceptions.confirmDelayedOpenHint') : t('misconceptions.confirmDelayedHint')) : null) : !item.delayedVerifiedAt ? h('div', { className:'sb-misEvidence sb-misNoEvidence' },
                h('span', { className:'sb-misBadge' }, item.delayedStatus === 'ready' ? t('misconceptions.delayedReadyBadge') : t('misconceptions.delayedWaitingBadge')),
                h('p', { className:'sb-small sb-muted', style:{ margin:'5px 0 0' } }, item.delayedStatus === 'ready'
                  ? t('misconceptions.delayedReadyHint')
                  : t('misconceptions.delayedWaitingHint', { date:retellDate(item.delayedEligibleAt, language) }))) : null) : null,
          item.status !== 'verified' && evidence ? h('div', { className:'sb-misEvidence' },
            h('div', { className:'sb-misEvidenceHead' },
              h('strong', null, t('misconceptions.evidenceTitle')),
              h('span', { className:'sb-misBadge' }, t('misconceptions.evidenceBadge'))),
            h('p', { className:'sb-small sb-muted', style:{ margin:'4px 0' } }, t('misconceptions.evidenceReady')),
            h('span', { className:'sb-small sb-muted' }, `${t('misconceptions.evidenceAnswer')} · ${retellDate(evidence.assessedAt, language)}`),
            h('p', { className:'sb-prose sb-misAnswer' }, evidence.answer),
            item.canVerify ? h('p', { className:'sb-small sb-muted', style:{ marginBottom:'6px' } }, item.examinerStatus === 'open' ? t('misconceptions.confirmOpenHint') : t('misconceptions.confirmHint')) :
              h('p', { className:'sb-small sb-muted', style:{ marginBottom:'6px' } }, t('misconceptions.confirmHint'))) : null,
          item.status !== 'verified' && !evidence ? h('div', { className:'sb-misEvidence sb-misNoEvidence' },
            h('span', { className:'sb-misBadge' }, t('misconceptions.noEvidenceBadge')),
            h('p', { className:'sb-small sb-muted', style:{ margin:'5px 0 0' } }, t('misconceptions.evidenceMissing'))) : null,
          item.status !== 'verified' ? h('div', { className:'sb-misActions' },
            item.canVerify ? h(Btn, { variant:'primary', disabled:Boolean(busy), onClick:() => verify(item, true) }, busy === `verify-${item.id}` ? t('common.loading') : t('misconceptions.confirm')) : null,
            item.status !== 'verified' ? h(Btn, { small:true, disabled:Boolean(busy) || Boolean(active), onClick:() => start(item.nodeId, 'targeted', [item.id], `repair-${item.id}`) }, busy === `repair-${item.id}` ? t('common.loading') : t('misconceptions.repairOne')) : null,
            h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy) || Boolean(active), onClick:() => start(item.nodeId, 'cold', [], `cold-${item.id}`) }, busy === `cold-${item.id}` ? t('common.loading') : t('misconceptions.rechallenge')),
            h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy), onClick:() => stopTracking(item) }, busy === `stop-${item.id}` ? t('common.loading') : t('misconceptions.stopTracking'))) :
            h('div', { className:'sb-misActions' },
              item.canVerifyDelayed ? h(Btn, { variant:'primary', disabled:Boolean(busy), onClick:() => verifyDelayed(item, true) }, busy === `verify-delayed-${item.id}` ? t('common.loading') : t('misconceptions.confirmDelayed')) : null,
              item.delayedStatus === 'ready' && !item.delayedVerifiedAt ? h(Btn, { small:true, variant:'primary', disabled:Boolean(busy) || Boolean(active), onClick:() => start(item.nodeId, 'variant', [], `variant-${item.id}`) }, busy === `variant-${item.id}` ? t('common.loading') : t('misconceptions.startDelayed')) : null,
              item.delayedVerifiedAt ? h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy), onClick:() => verifyDelayed(item, false) }, busy === `verify-delayed-${item.id}` ? t('common.loading') : t('misconceptions.undoDelayedVerify')) : null,
              h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy), onClick:() => verify(item, false) }, busy === `verify-${item.id}` ? t('common.loading') : t('misconceptions.undoVerify')),
              h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy) || Boolean(active), onClick:() => start(item.nodeId, 'cold', [], `cold-${item.id}`) }, busy === `cold-${item.id}` ? t('common.loading') : t('misconceptions.rechallenge'))))
      }

      return h('div', { className:'sb-retellWrap sb-misWrap' },
        h('div', { className:'sb-retellHero' },
          h('div', { className:'sb-retellEyebrow' }, t('app.local')),
          h('h2', { className:'sb-retellHeroTitle' }, t('misconceptions.title')),
          h('p', { className:'sb-retellHeroLead' }, t('misconceptions.tagline')),
          h('p', { className:'sb-prose sb-muted', style:{ marginBottom:0 } }, t('misconceptions.intro'))),
        error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
        active ? h(Banner, { tone:'info' }, t('misconceptions.finishActive')) : null,
        h('div', { className:'sb-misCounts' },
          h('span', { className:'sb-misCount needs-work' }, `${t('misconceptions.needsWork')} ${notebook.counts.needsWork ?? 0}`),
          h('span', { className:'sb-misCount awaiting-check' }, `${t('misconceptions.awaiting')} ${notebook.counts.awaitingCheck ?? 0}`),
          h('span', { className:'sb-misCount verified' }, `${t('misconceptions.verified')} ${notebook.counts.verified ?? 0}`)),
        notebook.items.length === 0 ? h('div', { className:'sb-misEmpty' },
          h('h3', null, t('misconceptions.emptyTitle')),
          h('p', { className:'sb-muted' }, t('misconceptions.emptyBody'))) :
          h(React.Fragment, null,
            pending.length === 0 ? h('p', { className:'sb-muted' }, t('misconceptions.emptyPending')) : null,
            groups.map(group => h('section', { key:group.nodeId, className:'sb-misGroup' },
              h('div', { className:'sb-misGroupHead' },
                h('div', null,
                  h('h3', null, group.title),
                  h('div', { className:'sb-small sb-muted' }, group.items.some(item => item.status === 'awaiting-check') ? t('misconceptions.awaitingHint') : t('misconceptions.needsWorkHint'))),
                h(Btn, { small:true, disabled:Boolean(busy) || Boolean(active), onClick:() => start(group.nodeId, 'targeted', group.items.map(item => item.id), `repair-all-${group.nodeId}`) },
                  busy === `repair-all-${group.nodeId}` ? t('common.loading') : t('misconceptions.repairAll', { n:group.items.length }))),
              h('div', { className:'sb-misCards' }, group.items.map(gapCard)))),
            verified.length > 0 ? h('details', { className:'sb-misArchive' },
              h('summary', null, `${t('misconceptions.verified')} · ${verified.length}`),
              h('p', { className:'sb-small sb-muted' }, t('misconceptions.verifiedHint')),
              h('div', { className:'sb-misCards' }, verified.map(gapCard))) : null))
    }
