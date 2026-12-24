    function retellDate(value, language) {
      try { return new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' }).format(new Date(value)) }
      catch { return String(value ?? '').slice(0, 16) }
    }

    function retellDraftKey(courseId, sessionId) {
      return `dsh.study-buddy.retell-draft.v1.${courseId}.${sessionId}`
    }

    function retellActionPhase({ attemptCount = 0, latestStatus = '', busy = null, ratingOpen = false, inputAllowed = false }) {
      if (ratingOpen) return 'rating'
      if (busy === 'evaluate') return 'evaluating'
      if (latestStatus === 'waiting') return 'waiting'
      if (latestStatus === 'failed') return 'failed'
      if (inputAllowed) return 'compose'
      return attemptCount > 0 ? 'end' : 'idle'
    }

    function retellPromptCopy(t, { nodeTitle = '', thinkPrompt = '', variant = false } = {}) {
      if (variant) return { title:t('retell.variantAskTitle'), body:t('retell.variantAskBody') }
      const title = String(nodeTitle ?? '').trim()
      const question = String(thinkPrompt ?? '').trim()
      if (question) return { title:question, body:title ? t('retell.promptBodyFor', { title }) : t('retell.promptBody') }
      if (title) return { title:t('retell.promptTitleFor', { title }), body:t('retell.promptBody') }
      return { title:t('retell.promptTitle'), body:t('retell.promptBody') }
    }

    function RetellFeedback({ course, attempt, t, editable, gapBusy, onGap, onCite, examiner = null, hideFollowUp = false }) {
      const evaluation = attempt.evaluation
      const styled = useExaminerVoice(course.id, attempt, examiner)
      if (!evaluation) return null
      const neutralBasis = h(React.Fragment, null,
        h('div', { className:'sb-retellVerdict' }, t(`retell.verdict.${evaluation.verdict}`)),
        h('p', { className:'sb-prose', style:{ margin:'8px 0 0' } }, evaluation.overview),
        evaluation.strengths.length > 0 ? h('div', { className:'sb-retellSection' },
          h('h4', null, t('retell.strengths')),
          h('ul', { className:'sb-bullets' }, evaluation.strengths.map((item, index) => h('li', { key:index }, item)))) : null,
        h('div', { className:'sb-retellSection' },
          h('h4', null, t('retell.gaps')),
          evaluation.gaps.length === 0 ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('retell.noGaps')) :
            h('div', { className:'sb-stack', style:{ gap:'8px' } }, evaluation.gaps.map(gap => h('div', { key:gap.id, className:'sb-retellGap' },
              h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'7px' } },
                h('span', { className:'sb-retellKind' }, t(`retell.kind.${gap.kind}`)),
                gap.learnerVerdict === 'accepted' ? h('span', { className:'sb-retellGapState' }, gap.learnerVerifiedAt ? t('retell.verifiedGap') : gap.modelStatus === 'resolved' ? t('retell.awaitingCheckGap') : t('retell.stillOpen')) : null),
              h('p', { className:'sb-prose', style:{ margin:'5px 0' } }, gap.point),
              h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'6px' } },
                h(CitationButtons, { sourceIds:gap.sourceIds, course, onCite, t }),
                h('span', { className:'sb-small sb-muted' }, gap.learnerVerdict === 'accepted' ? t('retell.accepted') : gap.learnerVerdict === 'dismissed' ? t('retell.dismissed') : t('retell.unreviewed'))),
              editable ? h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'6px', marginTop:'5px' } },
                gap.learnerVerdict === 'unreviewed' ? h(React.Fragment, null,
                  h(Btn, { small:true, variant:'primary', disabled:Boolean(gapBusy), onClick:() => onGap(attempt.id, gap.id, 'accepted') }, t('retell.accept')),
                  h(Btn, { small:true, variant:'ghost', disabled:Boolean(gapBusy), onClick:() => onGap(attempt.id, gap.id, 'dismissed') }, t('retell.dismiss'))) :
                  h(Btn, { small:true, variant:'ghost', disabled:Boolean(gapBusy), onClick:() => onGap(attempt.id, gap.id, 'unreviewed') }, t('retell.undo'))) : null))),
          h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('retell.sourcesNote'))),
        h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('retell.evidenceNote')))
      return h('div', { className:'sb-retellFeedback' },
        h('div', { className:'sb-retellExaminer' },
          examiner ? h(PersonaAvatar, { persona:examiner, size:24 }) : null,
          h('span', { className:'sb-small sb-muted' }, t('retell.examinerReference', { name:examiner?.name || t('role.examinerNeutral') })),
          styled ? h('span', { className:'sb-voiceBadge' }, t('retell.examinerVoiceBadge')) : null),
        styled ? h('div', { className:'sb-examinerSpeech' }, h('p', null, styled.remarks)) : null,
        styled ? h('details', { className:'sb-examinerNeutral', open:true },
          h('summary', null, t('retell.neutralOriginal')),
          neutralBasis,
          evaluation.followUp && !hideFollowUp ? h('p', { className:'sb-small sb-muted', style:{ marginTop:'8px' } }, evaluation.followUp) : null) : neutralBasis)
    }

    function RetellAttemptView({ course, attempt, t, active, editable, busy, gapBusy, onRetry, onCancel, onGap, onCite, examiner = null }) {
      const waiting = attempt.status === 'waiting'
      const failed = attempt.status === 'failed'
      return h('article', { className:'sb-retellAttempt' },
        h('div', { className:'sb-retellAttemptHead' },
          h('strong', null, t('retell.answerN', { n:attempt.index + 1 })),
          h('span', { className:'sb-small sb-muted' }, retellDate(attempt.createdAt, course.language))),
        h('div', { className:'sb-small sb-muted' }, t('retell.yourExplanation')),
        h('p', { className:'sb-prose sb-retellAnswer' }, attempt.text),
        attempt.status === 'assessed' ? h(RetellFeedback, { course, attempt, t, editable:active && editable, gapBusy, onGap, onCite, examiner }) : null,
        waiting ? h('div', { className:'sb-retellWaiting' },
          active && busy === 'evaluate' ? h(React.Fragment, null,
            h(Spinner, { label:t('retell.evaluating') }),
            h(Btn, { small:true, variant:'ghost', onClick:onCancel }, t('common.stop'))) :
            h(React.Fragment, null,
              h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('retell.waiting')),
              active ? h(Btn, { small:true, variant:'primary', disabled:Boolean(busy), onClick:onRetry }, t('retell.retry')) : null)) : null,
        failed ? h('div', { className:'sb-retellWaiting' },
          h('p', { className:'sb-small sb-warn', style:{ margin:0 } }, t('retell.failed')),
          active ? h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'8px' } },
            h(Btn, { small:true, variant:'primary', disabled:Boolean(busy), onClick:onRetry }, t('retell.retry'))) : null) : null)
    }

    function RetellHistory({ course, session, attempts, t, language, onBack, onCite, readOnly = false, editable = false, gapBusy = false, onGap = null, busy = null, onRetry = null, onCancel = null, examiner = null, onRehearse = null }) {
      return h('div', { className:'sb-retellWrap' },
        h('div', { className:'sb-retellHomeBar' },
          readOnly ? h(Btn, { variant:'ghost', small:true, onClick:onBack }, `← ${t('common.back')}`) : null,
          h('div', null,
            h('div', { className:'sb-small sb-muted' }, t('retell.historyTitle')),
            h('h2', { style:{ margin:'3px 0 0' } }, session.prompt))),
        readOnly && onRehearse ? h('div', { className:'sb-rehearsalEntry' },
          h('div', null, h('strong', null, t('rehearsal.entryTitle')), h('p', null, t('rehearsal.entryHint'))),
          h(Btn, { small:true, variant:'primary', onClick:onRehearse }, t('rehearsal.entryButton'))) : null,
        attempts.length === 0 ? h('p', { className:'sb-muted' }, t('retell.historyEmpty')) :
          h('div', { className:'sb-retellHistory' }, attempts.map(attempt => h(RetellAttemptView, {
            key:attempt.id, course, attempt, t, active:editable, editable, busy:attempt.id === attempts.at(-1)?.id ? busy : null, gapBusy,
            onRetry:attempt.id === attempts.at(-1)?.id ? onRetry : null, onCancel, onGap, onCite, examiner,
          }))),
        readOnly ? h('div', { className:'sb-retellEndBar' }, h(Btn, { onClick:onBack }, t('common.back'))) : null)
    }

    function RetellPromptCard({ t, nodeTitle = '', thinkPrompt = '', variant = false }) {
      const copy = retellPromptCopy(t, { nodeTitle, thinkPrompt, variant })
      return h('div', { className:'sb-retellPrompt' },
        h('h3', null, copy.title),
        h('p', { className:'sb-prose sb-muted' }, copy.body),
        h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('retell.draftNote')))
    }

    function RetellFollowUpCard({ t, followUp, current = false }) {
      return h('div', { className:'sb-retellFollowUp' },
        h('div', { className:'sb-retellEyebrow' }, t(current ? 'retell.currentFollowUp' : 'retell.followUp')),
        h('p', { className:'sb-prose', style:{ margin:'5px 0 0', fontSize:'16px' } }, followUp),
        h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('retell.followUpHint')))
    }

    function RetellLearnerTurn({ attempt, t, language, anchorRef = null }) {
      return h('article', { ref:anchorRef, className:'sb-retellTurn sb-retellTurnLearner' },
        h('div', { className:'sb-retellTurnHead' },
          h('span', { className:'sb-retellSpeaker' }, t('role.you')),
          h('span', { className:'sb-small sb-muted' }, t('retell.answerN', { n:attempt.index + 1 })),
          h('span', { className:'sb-small sb-muted' }, retellDate(attempt.createdAt, language))),
        h('p', { className:'sb-prose sb-retellTurnText' }, attempt.text))
    }

    function RetellRound({ course, session, attempts, t, language, isHidden, onSnapshot, onCite, onOpenReference, onRated, onAbandoned, examiner = null, layout = 'compact' }) {
      const key = retellDraftKey(course.id, session.id)
      const [draft, setDraftState] = useState(() => {
        try { return JSON.parse(window.localStorage.getItem(key) || '{}').text || '' } catch { return '' }
      })
      const [busy, setBusy] = useState(null)
      const [error, setError] = useState(null)
      const [ratingOpen, setRatingOpen] = useState(false)
      const [gapBusy, setGapBusy] = useState(false)
      const abortRef = useRef(null)
      const pendingRef = useRef(null)
      const examinerScrollRef = useRef(null)
      const learnerScrollRef = useRef(null)
      const conversationScrollRef = useRef(null)
      const latestFeedbackRef = useRef(null)
      const currentFollowUpRef = useRef(null)
      const latestAnswerRef = useRef(null)
      const latest = attempts.at(-1) ?? null
      const styledLatest = useExaminerVoice(course.id, latest, examiner)
      const canMore = attempts.length < LIMITS.maxRetellAttempts
      const node = course.nodes.find(item => item.id === session.nodeId) ?? null
      const nodeTitle = node?.title ?? session.prompt

      function updateDraft(value) {
        setDraftState(value)
        try {
          if (value) window.localStorage.setItem(key, JSON.stringify({ text:value }))
          else window.localStorage.removeItem(key)
        } catch { /* local draft storage is optional */ }
      }
      function clearDraft() {
        try { window.localStorage.removeItem(key) } catch { /* local draft storage is optional */ }
      }
      async function refresh() {
        try { onSnapshot(await studyApi.state()) } catch { /* keep the last snapshot */ }
      }
      useEffect(() => () => { abortRef.current?.abort() }, [])
      useEffect(() => {
        if (layout !== 'wide') return
        const lane = examinerScrollRef.current
        const target = latestFeedbackRef.current
        if (lane && target && latest?.status === 'assessed') lane.scrollTop = Math.max(0, target.offsetTop - 8)
      }, [layout, attempts.length, latest?.id, latest?.status, latest?.evaluation?.generatedAt])
      useEffect(() => {
        if (layout !== 'wide') return
        const lane = learnerScrollRef.current
        const target = latestAnswerRef.current
        if (lane && target) lane.scrollTop = Math.max(0, target.offsetTop - 8)
      }, [layout, attempts.length, latest?.status, latest?.evaluation?.generatedAt])
      useEffect(() => {
        if (layout === 'wide') return
        const container = conversationScrollRef.current
        if (!container) return
        const target = currentFollowUpRef.current
        container.scrollTop = target ? Math.max(0, target.offsetTop) : container.scrollHeight
      }, [layout, attempts.length, latest?.id, latest?.status, latest?.evaluation?.generatedAt, latest?.evaluation?.followUp, styledLatest?.followUp])

      async function evaluate(attemptId) {
        setBusy('evaluate')
        setError(null)
        const controller = new AbortController()
        abortRef.current = controller
        try {
          const data = await studyApi.evaluateRetell({ courseId:course.id, attemptId }, controller.signal)
          onSnapshot(data)
        } catch (err) {
          setError(err?.code === 'ai-cancelled' ? t('retell.failed') : studyError(t, err))
          await refresh()
        } finally {
          if (abortRef.current === controller) abortRef.current = null
          setBusy(null)
        }
      }
      async function submit() {
        const text = draft.trim()
        if (!text) { setError(t('retell.error.retell-answer-required')); return }
        if (text.length > LIMITS.maxRetellAnswer) { setError(t('retell.error.retell-answer-too-long', { max:LIMITS.maxRetellAnswer })); return }
        const submissionId = pendingRef.current?.text === text ? pendingRef.current.id : newSubmissionId()
        pendingRef.current = { text, id:submissionId }
        setBusy('saving')
        setError(null)
        let data
        try {
          data = await studyApi.answerRetell({ courseId:course.id, sessionId:session.id, text, submissionId })
          onSnapshot(data)
          pendingRef.current = null
          updateDraft('')
        } catch (err) {
          setBusy(null)
          setError(studyError(t, err))
          await refresh()
          return
        }
        if (data.retellAttempt.status === 'assessed') { setBusy(null); return }
        await evaluate(data.retellAttempt.id)
      }
      async function changeGap(attemptId, gapId, verdict) {
        setGapBusy(true)
        setError(null)
        try { onSnapshot(await studyApi.gapRetell({ courseId:course.id, attemptId, gapId, verdict })) }
        catch (err) { setError(studyError(t, err)); await refresh() }
        finally { setGapBusy(false) }
      }
      async function rate(rating) {
        setBusy('rate')
        setError(null)
        try {
          const data = await studyApi.rateRetell({ courseId:course.id, sessionId:session.id, rating })
          onSnapshot(data)
          clearDraft()
          setRatingOpen(false)
          onRated({ courseId:course.id, sessionId:session.id, due:data.nextRetellDue })
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }
      async function abandon() {
        if (!window.confirm(t('retell.abandonConfirm'))) return
        setBusy('abandon')
        setError(null)
        try {
          const data = await studyApi.abandonRetell({ courseId:course.id, sessionId:session.id })
          onSnapshot(data)
          clearDraft()
          onAbandoned()
        } catch (err) {
          setError(studyError(t, err))
          await refresh()
        } finally { setBusy(null) }
      }

      const waiting = latest?.status === 'waiting'
      const failed = latest?.status === 'failed'
      const assessed = latest?.status === 'assessed'
      const followUp = assessed && canMore ? (styledLatest?.followUp || latest.evaluation?.followUp || '') : ''
      const inputAllowed = !waiting && (attempts.length === 0 || (assessed && canMore && Boolean(followUp)))
      const focusItems = session.mode === 'targeted'
        ? (session.focusGapIds ?? []).map(id => (course.misconceptions?.items ?? []).find(item => item.id === id)).filter(Boolean)
        : []
      const variant = session.mode === 'variant'
      const wide = layout === 'wide'
      const phase = retellActionPhase({
        attemptCount: attempts.length, latestStatus: latest?.status ?? '', busy, ratingOpen, inputAllowed,
      })
      const learnerTurn = attempt => h(RetellLearnerTurn, { key:`answer-${attempt.id}`, attempt, t, language, anchorRef:attempt.id === latest?.id ? latestAnswerRef : null })
      const feedbackTurn = attempt => h('div', { key:`feedback-${attempt.id}`, className:'sb-retellTurn sb-retellTurnExaminer', ref:attempt.id === latest?.id ? latestFeedbackRef : null },
        h(RetellFeedback, { course, attempt, t, editable:true, gapBusy, onGap:changeGap, onCite, examiner, hideFollowUp:true }))
      const promptTurn = attempts.length === 0
        ? h('div', { key:'prompt', className:'sb-retellTurn sb-retellTurnExaminer' }, h(RetellPromptCard, { t, nodeTitle, thinkPrompt:node?.thinkPrompt ?? '', variant }))
        : null
      const followUpFor = (attempt, latestAttempt = false) => {
        if (attempt?.status !== 'assessed' || !attempt.evaluation?.followUp) return ''
        if (latestAttempt && !canMore) return ''
        return latestAttempt ? (styledLatest?.followUp || attempt.evaluation.followUp) : attempt.evaluation.followUp
      }
      const followUpTurn = (attempt, latestAttempt = false) => {
        const text = followUpFor(attempt, latestAttempt)
        return text
          ? h('div', { key:`follow-up-${attempt.id}`, className:'sb-retellTurn sb-retellTurnExaminer', ref:attempt.id === latest?.id ? currentFollowUpRef : null }, h(RetellFollowUpCard, { t, followUp:text, current:latestAttempt }))
          : null
      }
      const learnerTurns = attempts.map(learnerTurn)
      const examinerContent = attempts.length === 0
        ? [promptTurn]
        : attempts.flatMap(attempt => {
          if (attempt.status !== 'assessed' || !attempt.evaluation) return []
          const turn = attempt.id === latest?.id ? null : followUpTurn(attempt, false)
          return turn ? [feedbackTurn(attempt), turn] : [feedbackTurn(attempt)]
        })
      const conversationItems = []
      if (promptTurn) conversationItems.push(promptTurn)
      for (const attempt of attempts) {
        conversationItems.push(learnerTurn(attempt))
        if (attempt.status === 'assessed' && attempt.evaluation) {
          conversationItems.push(feedbackTurn(attempt))
          const turn = followUpTurn(attempt, attempt.id === latest?.id)
          if (turn) conversationItems.push(turn)
        }
      }

      const ratingPanel = h('div', { className:'sb-retellRating' },
        h('h3', null, t('retell.rateTitle')),
        h('p', { className:'sb-small sb-muted', style:{ marginTop:0 } }, t('retell.rateHint')),
        failed ? h('p', { className:'sb-small sb-warn' }, t('retell.noFeedback')) : null,
        h('div', { className:'sb-retellRatings' }, [
          ['again', 'retell.rateAgain'], ['hard', 'retell.rateHard'], ['good', 'retell.rateGood'], ['easy', 'retell.rateEasy'],
        ].map(([rating, label]) => h(Btn, { key:rating, disabled:Boolean(busy), onClick:() => rate(rating) }, t(label)))),
        h(Btn, { variant:'ghost', small:true, disabled:Boolean(busy), onClick:() => setRatingOpen(false) }, t('retell.rateLater')))
      const retryLatest = () => { if (latest) void evaluate(latest.id) }
      const composePanel = h('div', { className:'sb-retellCompose' },
        h('label', { className:'sb-small sb-muted', htmlFor:`sb-retell-input-${session.id}` }, attempts.length === 0 ? t('retell.promptLabelFor', { title:nodeTitle }) : t('retell.yourExplanation')),
        h('textarea', {
          id:`sb-retell-input-${session.id}`, className:'sb-textarea sb-retellTextarea', value:draft,
          maxLength:LIMITS.maxRetellAnswer, placeholder:attempts.length === 0 ? t('retell.placeholder') : t('retell.followUpPlaceholder'),
          disabled:Boolean(busy), onChange:event => { updateDraft(event.target.value); if (error) setError(null) },
        }),
        h('div', { className:'sb-retellComposeBar' },
          h('span', { className:'sb-small sb-muted' }, t('retell.charCount', { n:draft.length, max:LIMITS.maxRetellAnswer })),
          h('div', { className:'sb-row', style:{ gap:'8px', flexWrap:'wrap' } },
            h(Btn, { variant:'primary', disabled:Boolean(busy) || !draft.trim(), onClick:submit },
              busy === 'saving' ? t('retell.saving') : busy === 'evaluate' ? t('retell.evaluating') : (attempts.length === 0 ? t('retell.submit') : t('retell.sendFollowUp'))))))
      const statusPanel = phase === 'evaluating'
        ? h('div', { className:'sb-retellWaiting' },
          h(Spinner, { label:t('retell.evaluating') }),
          h(Btn, { small:true, variant:'ghost', onClick:() => abortRef.current?.abort() }, t('common.stop')))
        : phase === 'waiting'
          ? h('div', { className:'sb-retellWaiting' },
            h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('retell.waiting')),
            h(Btn, { small:true, variant:'primary', disabled:Boolean(busy), onClick:retryLatest }, t('retell.retry')))
          : phase === 'failed'
            ? h('div', { className:'sb-retellWaiting' },
              h('p', { className:'sb-small sb-warn', style:{ margin:0 } }, t('retell.failed')),
              h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'8px' } },
                h(Btn, { small:true, variant:'primary', disabled:Boolean(busy), onClick:retryLatest }, t('retell.retry')),
                h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy), onClick:() => onOpenReference(session.nodeId) }, t('retell.openReference'))))
            : phase === 'compose' ? composePanel
              : phase === 'rating' ? ratingPanel : null
      const endBar = attempts.length > 0 && !waiting && !busy && !ratingOpen
        ? h('div', { className:'sb-retellEndBar' },
          h(Btn, { variant:'ghost', onClick:() => setRatingOpen(true) }, t('retell.endRound')),
          !assessed ? h('span', { className:'sb-small sb-muted' }, t('retell.selfRate')) : null)
        : null
      const actionDock = statusPanel || endBar
        ? h('div', { className:'sb-retellActionDock' }, statusPanel, endBar)
        : null
      const roundHead = h('div', { className:'sb-retellRoundHead' },
        h('div', { className:'sb-retellTop' },
          h('div', null,
            h('div', { className:'sb-retellEyebrow' }, t('retell.heading')),
            h('h2', { className:'sb-retellTitle' }, nodeTitle)),
          h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'7px', justifyContent:'flex-end' } },
            h('span', { className:'sb-retellPill' }, t('retell.turns', { n:attempts.length, max:LIMITS.maxRetellAttempts })),
            h(Btn, { small:true, variant:'ghost', disabled:Boolean(busy), onClick:abandon }, t('retell.abandon')))),
        session.mode === 'targeted' ? h('div', { className:'sb-retellTargeted' },
          h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'8px' } },
            h('strong', null, t('retell.targetedTitle')),
            h('span', { className:'sb-retellTargetedBadge' }, t('retell.targetedBadge'))),
          h('p', { className:'sb-small', style:{ margin:'3px 0 8px' } }, t('retell.targetedHint')),
          h('div', { className:'sb-stack', style:{ gap:'8px' } }, focusItems.map(item => h('div', { key:item.id, className:'sb-retellFocus' },
            h('span', { className:'sb-retellKind' }, t(`retell.kind.${item.kind}`)),
            h('p', { className:'sb-prose', style:{ margin:'4px 0' } }, item.point),
            h(CitationButtons, { sourceIds:item.sourceIds, course, onCite, t }))))) :
          variant ? h('div', { className:'sb-retellTargeted sb-retellVariant' },
            h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'8px' } },
              h('strong', null, t('retell.variantBanner')),
              h('span', { className:'sb-retellTargetedBadge' }, t('retell.variantBadge'))),
            h('p', { className:'sb-small', style:{ margin:'3px 0 8px' } }, t('retell.variantHint')),
            h('p', { className:'sb-prose sb-retellVariantCue' }, session.variantCue)) :
          h('div', { className:'sb-retellClosed' },
            h('strong', null, t('retell.closedBook')),
            h('span', null, t('retell.tagline'))),
        error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null)

      return h('div', {
        className:classNames('sb-retellWrap', 'sb-retellRound', wide ? 'sb-retellRoundWide' : 'sb-retellRoundCompact'),
        'data-retell-layout':wide ? 'wide' : 'compact',
      },
        roundHead,
        wide
          ? h('div', { className:'sb-retellRoundBody sb-retellRoundBodyWide' },
            h('section', { className:'sb-retellLane sb-retellLaneExaminer', 'aria-label':t('retell.laneExaminer') },
              h('div', { className:'sb-retellLaneHead' }, t('retell.laneExaminer')),
              followUp ? h('div', { className:'sb-retellCurrentPrompt' }, h(RetellFollowUpCard, { t, followUp, current:true })) : null,
              h('div', { className:'sb-retellLaneScroll', ref:examinerScrollRef },
                ...examinerContent,
                examinerContent.length === 0 ? h('p', { className:'sb-retellLaneEmpty' }, t('retell.examinerLaneEmpty')) : null)),
            h('section', { className:'sb-retellLane sb-retellLaneLearner', 'aria-label':t('retell.laneYou') },
              h('div', { className:'sb-retellLaneHead' }, t('retell.laneYou')),
              h('div', { className:'sb-retellLaneScroll', ref:learnerScrollRef }, ...learnerTurns),
              actionDock))
          : h('div', { className:'sb-retellRoundBody sb-retellRoundBodyCompact' },
            h('div', { className:'sb-retellConversation', ref:conversationScrollRef, role:'log', 'aria-live':'polite' }, ...conversationItems),
            actionDock))
    }

    function RetellPane({ course, t, language, onSnapshot, onCite, onOpenReference, initialNodeId, examiner = null, layout = 'compact' }) {
      const points = course.nodes.filter(node => course.questions.some(question => question.nodeId === node.id))
      const schedules = course.retellSchedules ?? {}
      const nowIso = new Date().toISOString()
      const due = points.filter(node => schedules[node.id]?.due && schedules[node.id].due <= nowIso)
      const rest = points.filter(node => !due.some(item => item.id === node.id))
      const active = (course.retellSessions ?? []).find(session => session.status === 'active') ?? null
      const initialPoint = points.find(node => node.id === initialNodeId)
      const [selectedNodeId, setSelectedNodeId] = useState((initialPoint ?? due[0] ?? rest[0])?.id ?? null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [finished, setFinished] = useState(null)
      const [historyId, setHistoryId] = useState(null)
      const [rehearsalId, setRehearsalId] = useState(null)
      const recent = (course.retellSessions ?? [])
        .filter(session => session.status !== 'active' && (course.retellAttempts ?? []).some(attempt => attempt.sessionId === session.id && attempt.status === 'assessed'))
        .slice().sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, 6)
      const selectedHistory = historyId ? (course.retellSessions ?? []).find(session => session.id === historyId) : null
      const selectedAttempts = selectedHistory ? (course.retellAttempts ?? []).filter(attempt => attempt.sessionId === selectedHistory.id).sort((a, b) => a.index - b.index) : []
      const selectedRehearsal = rehearsalId ? (course.retellSessions ?? []).find(session => session.id === rehearsalId) : null
      useEffect(() => {
        if (active || !initialNodeId) return
        if (points.some(node => node.id === initialNodeId)) setSelectedNodeId(initialNodeId)
      }, [initialNodeId, course.id])

      async function start(nodeId) {
        setBusy(true)
        setError(null)
        setFinished(null)
        setHistoryId(null)
        setRehearsalId(null)
        try { onSnapshot(await studyApi.startRetell({ courseId:course.id, nodeId })); setSelectedNodeId(nodeId) }
        catch (err) { setError(studyError(t, err)) }
        finally { setBusy(false) }
      }
      if (active) {
        const attempts = (course.retellAttempts ?? []).filter(attempt => attempt.sessionId === active.id).sort((a, b) => a.index - b.index)
        return h(RetellRound, { key:active.id, course, session:active, attempts, t, language, onSnapshot, onCite, onOpenReference, examiner, layout,
          onRated:info => { setSelectedNodeId(active.nodeId); setFinished({ ...info, nodeId:active.nodeId }) },
          onAbandoned:() => { setFinished(null); setHistoryId(null) } })
      }
      if (selectedRehearsal && rehearsalEligibleSession(course, selectedRehearsal)) return h(RehearsalPane, {
        key:`rehearsal-${selectedRehearsal.id}`, course, session:selectedRehearsal, t, language, examiner,
        onBack:() => { setRehearsalId(null); setHistoryId(selectedRehearsal.id) },
      })
      if (selectedHistory) return h(RetellHistory, {
        course, session:selectedHistory, attempts:selectedAttempts, t, language, onCite, readOnly:true, examiner,
        onBack:() => { setHistoryId(null); setRehearsalId(null) },
        onRehearse:rehearsalEligibleSession(course, selectedHistory) ? () => setRehearsalId(selectedHistory.id) : null,
      })
      const dueLabel = t('retell.dueTitle')
      const pointButton = (node, isDue) => h('button', { key:node.id, type:'button', className:'sb-retellPoint', disabled:busy, onClick:() => start(node.id) },
        h('span', { style:{ minWidth:0 } },
          h('strong', null, node.title),
          h('span', { className:'sb-retellPointMeta' }, isDue ? t('retell.dueBadge') : schedules[node.id]?.due ? t('retell.nextDue', { date:retellDate(schedules[node.id].due, language) }) : t('retell.newBadge'))),
        h(ArrowIcon, { direction:'right' }))
      return h('div', { className:'sb-retellWrap sb-retellHome' },
        h('div', { className:'sb-retellHero' },
          h('div', { className:'sb-retellEyebrow' }, t('app.local')),
          h('h2', { className:'sb-retellHeroTitle' }, t('retell.heading')),
          h('p', { className:'sb-retellHeroLead' }, t('retell.tagline')),
          h('p', { className:'sb-prose sb-muted' }, t('retell.intro'))),
        error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
        finished ? h('div', { className:'sb-retellDone' },
          h('h3', null, t('retell.roundDone')),
          h('p', null, t('retell.roundDoneBody')),
          finished.due ? h('p', { className:'sb-retellNextDue' }, t('retell.nextDue', { date:retellDate(finished.due, language) })) : null,
          h('div', { className:'sb-row', style:{ flexWrap:'wrap', gap:'8px' } },
            h(Btn, { variant:'primary', disabled:busy, onClick:() => start(finished.nodeId ?? selectedNodeId) }, t('retell.newRound')),
            h(Btn, { variant:'ghost', onClick:() => { setFinished(null); setHistoryId(finished.sessionId) } }, t('retell.viewRound')),
            h(Btn, { variant:'ghost', onClick:() => setFinished(null) }, t('retell.chooseAnother')))) : null,
        h('div', { className:'sb-retellStats' },
          h('span', null, t('retell.practicedCount', { n:course.stats.retellPracticed ?? 0 })),
          h('span', null, t('retell.acceptedCount', { n:course.stats.misconceptionsPending ?? 0 })),
          h('span', null, t('retell.chooseHint'))),
        points.length === 0 ? h('p', { className:'sb-muted' }, t('retell.empty')) : h(React.Fragment, null,
          due.length > 0 ? h('section', { className:'sb-retellList' },
            h('h3', null, dueLabel),
            h('div', { className:'sb-retellPoints' }, due.map(node => pointButton(node, true)))) : null,
          h('section', { className:'sb-retellList' },
            h('h3', null, t('retell.allPoints')),
            h('div', { className:'sb-retellPoints' }, rest.map(node => pointButton(node, false))))),
        recent.length > 0 ? h('section', { className:'sb-retellList' },
          h('h3', null, t('retell.recentRounds')),
          h('div', { className:'sb-retellRecent' }, recent.map(session => h('button', { key:session.id, type:'button', className:'sb-retellRecentRow', onClick:() => { setHistoryId(session.id); setRehearsalId(null) } },
            h('span', null, h('strong', null, session.prompt), h('span', { className:'sb-small sb-muted' }, ` · ${retellDate(session.startedAt, language)}`)),
            h('span', { className:'sb-small sb-muted' }, t('retell.viewRound')))))) : null)
    }
