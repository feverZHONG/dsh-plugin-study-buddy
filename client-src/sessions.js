    function newSubmissionId() {
      try { return crypto.randomUUID() } catch { return `sub-${Date.now()}-${Math.random().toString(36).slice(2)}` }
    }

    function answerForDisplay(response, question) {
      if (Array.isArray(response)) return question.options.filter(option => response.includes(option.id)).map(option => option.text).join('\n')
      if (question.type === 'truefalse') return response === 'true' || response === true ? 'true' : response === 'false' || response === false ? 'false' : String(response ?? '')
      if (question.type === 'single') return question.options.find(option => option.id === response)?.text ?? String(response ?? '')
      return String(response ?? '')
    }

    function PracticePane({ course, t, language, onSnapshot, request, selectedNodeId, onCite, onBackToLearn, onOpenNode }) {
      const [session, setSession] = useState(null)
      const [index, setIndex] = useState(0)
      const [response, setResponse] = useState('')
      const [result, setResult] = useState(null)
      const [summary, setSummary] = useState(null)
      const [busy, setBusy] = useState(false)
      const [starting, setStarting] = useState(false)
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const requestSeen = useRef(0)
      const courseId = course.id
      const leafSelected = course.nodes.find(node => node.id === selectedNodeId)
      const selectedOwnCount = course.questions.filter(question => question.active && question.nodeId === selectedNodeId).length

      useEffect(() => {
        if (request && request.nonce !== requestSeen.current) {
          requestSeen.current = request.nonce
          void start(request.mode, request.nodeId)
        }
      }, [request?.nonce])

      useEffect(() => { setResponse(''); setResult(null); setNotice(null) }, [index, session?.id])

      async function start(mode, nodeId) {
        setError(null)
        setNotice(null)
        setStarting(true)
        try {
          const data = await studyApi.startSession({ courseId, mode, nodeId, count:LIMITS.sessionDefaultCount })
          onSnapshot(data)
          setSession(data.session)
          setIndex(0)
          setResult(null)
          setSummary(null)
          setResponse('')
        } catch (err) {
          if (err.code === 'nothing-to-retry') setNotice(t('practice.weakNone'))
          else setError(studyError(t, err))
        } finally {
          setStarting(false)
        }
      }

      const currentQuestion = session ? course.questions.find(question => question.id === session.questionIds[index]) : null

      async function submit() {
        if (!currentQuestion || busy) return
        let payload = response
        if (currentQuestion.type === 'multi') payload = Array.isArray(response) ? response : []
        if (currentQuestion.type === 'single' || currentQuestion.type === 'fill' || currentQuestion.type === 'short') payload = typeof response === 'string' ? response : ''
        if (currentQuestion.type === 'truefalse') payload = response === 'true' ? 'true' : response === 'false' ? 'false' : ''
        if (payload === '' || (Array.isArray(payload) && payload.length === 0)) return
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.answer({ courseId, sessionId:session.id, questionId:currentQuestion.id, response:payload, submissionId:newSubmissionId() })
          onSnapshot(data)
          setResult(data.result)
        } catch (err) {
          if (err.code === 'conflict' || err.code === 'already-answered') {
            setError(studyError(t, err))
          } else setError(studyError(t, err))
        } finally {
          setBusy(false)
        }
      }

      async function selfAssess(rating) {
        if (!result || busy) return
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.selfAssess({ courseId, attemptId:result.attemptId, rating })
          onSnapshot(data)
          const mapped = rating === 'got' ? 'correct' : rating === 'partial' ? 'partial' : 'incorrect'
          setResult(current => current ? { ...current, outcome:mapped, correct:rating === 'got', requiresSelfAssessment:false } : current)
        } catch (err) {
          setError(studyError(t, err))
        } finally {
          setBusy(false)
        }
      }

      async function finish() {
        if (!session) return
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.endSession({ courseId, sessionId:session.id })
          onSnapshot(data)
          setSummary(data.result)
          setResult(null)
        } catch (err) {
          setError(studyError(t, err))
        } finally {
          setBusy(false)
        }
      }

      async function next() {
        if (!session) return
        if (index + 1 >= session.questionIds.length) await finish()
        else setIndex(value => value + 1)
      }

      function modeLabel(mode) {
        if (mode === 'chapter') return t('workspace.chapterTest')
        if (mode === 'weak') return t('practice.retryWeak')
        return t('workspace.startPointQuiz')
      }

      if (summary) {
        const wrong = summary.incorrect + summary.pending
        const canRetry = summary.incorrect + summary.pending + summary.unanswered > 0
        const reviewItems = summary.items.map((item, i) => {
          const attempt = item.attempt
          const outcome = attempt?.outcome ?? 'unanswered'
          const outcomeLabel = outcome === 'correct' ? t('practice.correct') : outcome === 'incorrect' ? t('practice.incorrect') : outcome === 'partial' ? t('practice.partial') : outcome === 'pending' ? t('practice.pending') : t('practice.answerMissing')
          const outcomeClass = classNames('sb-pill', outcome === 'correct' ? 'sb-ok' : outcome === 'unanswered' ? '' : 'sb-errorText')
          const userRow = h('div', { className:'sb-small sb-muted' }, attempt ? `${t('practice.correctLabel')}：${answerForDisplay(attempt.response, item.question)}` : t('practice.answerMissing'))
          const expectedRow = attempt ? h('div', { style:{ marginTop:'6px' } }, h('strong', null, `${t('practice.expected')}：`), attempt.correctText || attempt.expected || '—') : null
          const explanationRow = item.question.explanation ? h('p', { className:'sb-prose', style:{ marginTop:'8px' } }, h('strong', null, `${t('practice.explanation')}：`), item.question.explanation) : null
          return h('article', { key:item.question.id, className:'sb-questionBox' },
            h('div', { className:'sb-row', style:{ justifyContent:'space-between', marginBottom:'8px' } },
              h('button', { type:'button', className:'sb-linkBtn sb-small', onClick:() => onOpenNode?.(item.question.nodeId) }, `${i + 1}. ${item.nodeTitle}`),
              h('span', { className:outcomeClass }, outcomeLabel)),
            h('p', { className:'sb-questionText' }, item.question.prompt),
            userRow,
            expectedRow,
            explanationRow,
            h(CitationButtons, { sourceIds:item.sourceIds, course, onCite, t }))
        })
        const retryButtons = h('div', { className:'sb-row' },
          canRetry ? h(Btn, { onClick:() => void start('weak', session.nodeId), disabled:starting }, t('practice.retryWeak')) : null,
          h(Btn, { variant:'primary', onClick:() => void start('quiz', session.nodeId), disabled:starting || !course.nodes.some(node => node.id === session.nodeId && course.questions.some(question => question.active && question.nodeId === node.id)) }, t('practice.start')))
        return h('div', { className:'sb-practiceView' },
          h('div', { className:'sb-practiceInner' },
            h('div', { className:'sb-practiceHead' },
              h('div', null,
                h('p', { className:'sb-kicker' }, modeLabel(summary.mode)),
                h('h2', null, t('practice.review')),
                h('p', { className:'sb-muted', style:{ margin:'3px 0 0' } }, t('practice.summaryCounts', { correct:summary.correct, wrong:wrong, blank:summary.unanswered }))),
              h('div', { style:{ textAlign:'right' } },
                h('div', { style:{ fontSize:'27px', fontWeight:750, color:'var(--dsw-alias-brand-primary)' } }, t('practice.accuracy', { n:summary.accuracy })),
                h('div', { className:'sb-small sb-muted' }, t('practice.answered', { done:summary.answered, total:summary.total })))),
            error ? h(Banner, { tone:'error' }, error) : null,
            h('div', { className:'sb-stack', style:{ marginTop:'18px' } }, reviewItems),
            h('div', { className:'sb-row', style:{ marginTop:'18px', justifyContent:'space-between' } },
              h(Btn, { onClick:onBackToLearn }, `← ${t('practice.back')}`),
              retryButtons)))
      }
      if (!session) {
        return h('div', { className:'sb-practiceView' }, h('div', { className:'sb-practiceInner' },
          h('div', { className:'sb-practiceHead' }, h('div', null, h('p', { className:'sb-kicker' }, t('tabs.practice')), h('h2', null, t('practice.heading')), h('p', { className:'sb-muted', style:{ margin:'4px 0 0' } }, t('practice.hint')))),
          error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
          notice ? h(Banner, { tone:'info', onClose:() => setNotice(null) }, notice) : null,
          h('div', { className:'sb-questionBox', style:{ marginTop:'18px' } },
            h('h3', { style:{ marginTop:0 } }, leafSelected ? leafSelected.title : t('workspace.untitled')),
            h('p', { className:'sb-muted' }, leafSelected ? t('practice.choose') : t('workspace.choosePoint')),
            h('div', { className:'sb-row' },
              h(Btn, { variant:'primary', onClick:() => void start('quiz', selectedNodeId), disabled:starting || !selectedNodeId || selectedOwnCount === 0 }, starting ? t('common.loading') : `${t('workspace.startPointQuiz')} · ${selectedOwnCount}`)),
            h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('practice.note')),
            h('div', { className:'sb-row' }, h(Btn, { variant:'ghost', onClick:onBackToLearn }, `← ${t('practice.back')}`)))))
      }

      const typeLabel = t(`practice.${currentQuestion?.type || 'single'}`)
      const canSubmit = !busy && (() => {
        if (!currentQuestion) return false
        if (Array.isArray(response)) return response.length > 0
        return typeof response === 'string' && response.trim().length > 0
      })()
      const outcome = result?.outcome
      let controls = null
      if (currentQuestion) {
        if (currentQuestion.type === 'short') {
          controls = h('textarea', { className:'sb-textarea', value:response, disabled:busy || result !== null, placeholder:t('practice.placeholderShort'), onChange:event => setResponse(event.target.value), rows:5 })
        } else if (currentQuestion.type === 'fill') {
          controls = h('input', { className:'sb-input', value:response, disabled:busy || result !== null, placeholder:t('practice.placeholderFill'), onChange:event => setResponse(event.target.value) })
        } else {
          const optionRows = currentQuestion.options.map(option => {
            const isTrueFalse = currentQuestion.type === 'truefalse'
            const label = isTrueFalse ? t(option.id === 'true' ? 'practice.true' : 'practice.false') : option.text
            const selected = currentQuestion.type === 'multi' ? Array.isArray(response) && response.includes(option.id) : response === option.id
            const onToggle = () => {
              if (currentQuestion.type === 'multi') {
                setResponse(current => {
                  const list = Array.isArray(current) ? current : []
                  return list.includes(option.id) ? list.filter(id => id !== option.id) : [...list, option.id]
                })
              } else setResponse(option.id)
            }
            const input = h('input', { type:currentQuestion.type === 'multi' ? 'checkbox' : 'radio', name:`sb-q-${currentQuestion.id}`, checked:selected, disabled:busy || result !== null, onChange:onToggle })
            return h('label', { key:option.id, className:classNames('sb-option', selected && 'selected') }, input, h('span', null, label))
          })
          controls = h('div', { role:currentQuestion.type === 'multi' ? 'group' : 'radiogroup', 'aria-label':typeLabel }, optionRows)
        }
      }
      let feedback = null
      if (result) {
        if (session.mode === 'chapter' && outcome !== 'pending') {
          feedback = h('div', { className:'sb-feedback', role:'status' },
            h('div', { className:'sb-feedbackHead' }, h('span', null, '✓'), h('span', null, t('practice.recorded'))),
            h('p', { className:'sb-prose', style:{ margin:'0' } }, t('practice.deferred')))
        } else {
          const tone = outcome === 'correct' ? 'good' : outcome === 'pending' ? '' : 'bad'
          const mark = outcome === 'correct' ? '✓' : outcome === 'pending' ? '…' : '×'
          const markClass = outcome === 'correct' ? 'sb-ok' : outcome === 'pending' ? '' : 'sb-errorText'
          const selfButtons = result.requiresSelfAssessment ? h('div', { style:{ marginTop:'12px' } },
            h('div', { className:'sb-small sb-muted', style:{ marginBottom:'6px' } }, t('practice.self')),
            h('div', { className:'sb-row' },
              h(Btn, { variant:'primary', small:true, disabled:busy, onClick:() => void selfAssess('got') }, t('practice.got')),
              h(Btn, { small:true, disabled:busy, onClick:() => void selfAssess('partial') }, t('practice.partial')),
              h(Btn, { small:true, disabled:busy, onClick:() => void selfAssess('missed') }, t('practice.missed')))) : null
          feedback = h('div', { className:classNames('sb-feedback', tone), role:'status' },
            h('div', { className:'sb-feedbackHead' }, h('span', { className:markClass }, mark), h('span', null, t(`practice.${outcome}`))),
            h('div', null, h('strong', null, `${t('practice.expected')}：`), result.correctText || result.expected || '—'),
            result.explanation ? h('p', { className:'sb-prose', style:{ marginTop:'7px' } }, h('strong', null, `${t('practice.explanation')}：`), result.explanation) : null,
            result.sourceIds?.length ? h('div', { style:{ marginTop:'8px' } }, h('span', { className:'sb-small sb-muted' }, `${t('practice.related')}：`), h(CitationButtons, { sourceIds:result.sourceIds, course, onCite, t })) : null,
            selfButtons)
        }
      }
      const nextButton = result && !result.requiresSelfAssessment
        ? h(Btn, { variant:'primary', onClick:next, disabled:busy }, index + 1 >= session.questionIds.length ? t('practice.finish') : t('practice.next'))
        : null
      const submitButton = result ? nextButton : h(Btn, { variant:'primary', onClick:submit, disabled:!canSubmit }, busy ? t('practice.submitting') : t('practice.submit'))
      const actionRow = h('div', { className:'sb-row', style:{ marginTop:'14px', justifyContent:'space-between' } },
        h('span', { className:'sb-small sb-muted' }, currentQuestion?.type === 'short' ? t('practice.note') : ''),
        submitButton)
      const questionBlock = currentQuestion ? h('article', { className:'sb-questionBox' },
        h('div', { className:'sb-row', style:{ justifyContent:'space-between', marginBottom:'5px' } },
          h('span', { className:'sb-pill' }, typeLabel),
          h('span', { className:'sb-small sb-muted' }, course.nodes.find(node => node.id === currentQuestion.nodeId)?.title || '')),
        h('p', { className:'sb-questionText' }, currentQuestion.prompt),
        controls,
        feedback,
        actionRow) : h('div', { className:'sb-muted' }, t('practice.noMore'))
      return h('div', { className:'sb-practiceView' },
        h('div', { className:'sb-practiceInner' },
          h('div', { className:'sb-practiceHead' },
            h('div', null, h('p', { className:'sb-kicker' }, modeLabel(session.mode)), h('h2', null, t('practice.active'))),
            h('div', { className:'sb-row' }, h(Btn, { small:true, onClick:finish, disabled:busy }, t('practice.finishEarly')))),
          h('div', { className:'sb-progressLine' }, h('span', null, t('practice.answered', { done:index + (result ? 1 : 0), total:session.questionIds.length })), h('span', null, `${index + 1} / ${session.questionIds.length}`)),
          h('div', { className:'sb-progressTrack', style:{ marginBottom:'16px' } }, h('div', { className:'sb-progressFill', style:{ width:`${((index + (result ? 1 : 0)) / session.questionIds.length) * 100}%` } })),
          error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
          questionBlock))
    }

    function ReviewPane({ course, t, onSnapshot, onOpenNode }) {
      const [queue, setQueue] = useState([])
      const [index, setIndex] = useState(0)
      const [revealed, setRevealed] = useState(false)
      const [busy, setBusy] = useState(false)
      const [active, setActive] = useState(false)
      const [done, setDone] = useState(false)
      const [error, setError] = useState(null)
      const dueCards = course.cards.filter(card => !card.suspended && (card.due === null || card.due <= new Date().toISOString()))
      const current = active && !done ? course.cards.find(card => card.id === queue[index]) : null

      function start() {
        const now = new Date().toISOString()
        const due = course.cards.filter(card => !card.suspended && (card.due === null || card.due <= now)).map(card => card.id)
        if (due.length === 0) return
        setQueue(due)
        setIndex(0)
        setRevealed(false)
        setActive(true)
        setDone(false)
        setError(null)
      }

      async function rate(rating) {
        if (!current || busy) return
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.review({ courseId:course.id, cardId:current.id, rating })
          onSnapshot(data)
          if (index + 1 >= queue.length) { setActive(false); setDone(true) }
          else { setIndex(value => value + 1); setRevealed(false) }
        } catch (err) {
          setError(studyError(t, err))
        } finally { setBusy(false) }
      }

      if (active && current) {
        const node = course.nodes.find(item => item.id === current.nodeId)
        const ratingButtons = [
          ['again', 'danger', t('review.again')],
          ['hard', 'default', t('review.hard')],
          ['good', 'primary', t('review.good')],
          ['easy', 'default', t('review.easy')],
        ].map(([rating, variant, label]) => h(Btn, { key:rating, variant, disabled:busy, onClick:() => void rate(rating) }, h('strong', null, label)))
        const revealPart = revealed
          ? h(React.Fragment, null,
            h('div', { className:'sb-summaryBox', style:{ marginTop:'14px' } },
              h('div', { className:'sb-flashLabel', style:{ marginBottom:'5px' } }, t('review.back')),
              h('p', { className:'sb-prose', style:{ fontSize:'16px' } }, current.back)),
            h('p', { className:'sb-small sb-muted', style:{ marginTop:'14px' } }, t('review.rate')),
            h('div', { className:'sb-ratingGrid' }, ratingButtons),
            h('div', { className:'sb-row', style:{ marginTop:'12px' } },
              h(Btn, { small:true, variant:'ghost', onClick:() => onOpenNode?.(current.nodeId) }, t('review.source'))))
          : h('div', { style:{ marginTop:'16px' } }, h(Btn, { variant:'primary', onClick:() => setRevealed(true) }, t('review.show')))
        const article = h('article', { className:'sb-questionBox' },
          h('div', { className:'sb-flashLabel' }, t('review.front')),
          h('p', { className:'sb-questionText', style:{ fontSize:'21px' } }, current.front),
          h('p', { className:'sb-small sb-muted' }, t('review.frontHint')),
          revealPart)
        return h('div', { className:'sb-practiceView' },
          h('div', { className:'sb-reviewCard' },
            h('div', { className:'sb-practiceHead' },
              h('div', null, h('p', { className:'sb-kicker' }, t('review.card')), h('h2', null, node?.title || t('review.heading'))),
              h('span', { className:'sb-pill' }, t('review.left', { n:queue.length - index }))),
            h('div', { className:'sb-progressTrack', style:{ marginBottom:'18px' } }, h('div', { className:'sb-progressFill', style:{ width:`${(index / queue.length) * 100}%` } })),
            error ? h(Banner, { tone:'error' }, error) : null,
            article))
      }

      return h('div', { className:'sb-practiceView' }, h('div', { className:'sb-reviewCard' },
        h('div', { className:'sb-practiceHead' }, h('div', null, h('p', { className:'sb-kicker' }, t('tabs.review')), h('h2', null, t('review.heading')), h('p', { className:'sb-muted', style:{ margin:'4px 0 0' } }, t('review.sub')))),
        error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
        done ? h('div', { className:'sb-dueHero', style:{ marginTop:'18px' } },
          h('div', { className:'sb-dueNumber' }, '✓'),
          h('div', { style:{ flex:1 } }, h('h3', { style:{ margin:'0 0 3px' } }, t('review.done')), h('p', { className:'sb-muted', style:{ margin:0 } }, t('review.doneBody'))))
          : h('div', { className:'sb-dueHero', style:{ marginTop:'18px' } },
            h('div', { className:'sb-dueNumber' }, String(dueCards.length)),
            h('div', { style:{ flex:1 } }, h('h3', { style:{ margin:'0 0 3px' } }, t('review.due', { n:dueCards.length })), h('p', { className:'sb-muted', style:{ margin:0 } }, dueCards.length > 0 ? t('app.local') : t('review.none'))),
            h(Btn, { variant:'primary', disabled:dueCards.length === 0, onClick:start }, t('review.start')))))
    }

    function ProgressPane({ course, t, language, onSnapshot, onOpenNode, onDelete, onResetBuiltin }) {
      const [goalBusy, setGoalBusy] = useState(false)
      const [title, setTitle] = useState(course.title)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [toast, setToast] = useState('')
      const [showDelete, setShowDelete] = useState(false)
      const [showReset, setShowReset] = useState(false)
      const builtin = course.origin === 'builtin'
      useEffect(() => { setTitle(course.title) }, [course.id, course.title])
      const stats = course.stats
      const weakNodes = course.nodes.filter(node => course.statuses[node.id] === 'weak' && !course.nodes.some(child => child.parentId === node.id))
      const recent = Array.isArray(course.weeklyActivity) ? course.weeklyActivity.slice(-14) : []
      const maxActivity = Math.max(1, ...recent.map(day => day.answers + day.reviews))
      const activeDaysLast7 = (() => {
        const days = new Set()
        const cutoff = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
        for (const day of course.weeklyActivity ?? []) if (day.date >= cutoff) days.add(day.date)
        return days.size
      })()

      async function saveGoal(n) {
        setGoalBusy(true); setError(null); setToast('')
        try {
          const data = await studyApi.updateCourse({ courseId:course.id, weeklyGoal:n, expectedRevision:course.revision })
          onSnapshot(data); setToast(t('toast.saved'))
        } catch (err) {
          setError(studyError(t, err))
          if (err.code === 'conflict') onSnapshot(await studyApi.state())
        } finally { setGoalBusy(false); setTimeout(() => setToast(''), 2200) }
      }

      async function saveTitle() {
        if (!title.trim()) return
        setBusy(true); setError(null); setToast('')
        try {
          const data = await studyApi.updateCourse({ courseId:course.id, title, expectedRevision:course.revision })
          onSnapshot(data); setToast(t('toast.saved'))
        } catch (err) {
          setError(studyError(t, err))
          if (err.code === 'conflict') onSnapshot(await studyApi.state())
        } finally { setBusy(false); setTimeout(() => setToast(''), 2200) }
      }

      const statCards = [['mastered', t('status.mastered')], ['practicing', t('status.practicing')], ['weak', t('status.weak')], ['new', t('status.new')]].map(([key, label]) =>
        h('div', { key, className:'sb-stat' },
          h('div', { className:'sb-statNum' }, String(stats[key])),
          h('div', { className:'sb-statLabel' }, h('span', { className:classNames('sb-dot', key) }), label)))
      const goalButtons = [3, 5, 7].map(n => h(Btn, { key:n, small:true, variant:course.weeklyGoal === n ? 'primary' : 'default', disabled:goalBusy, onClick:() => void saveGoal(n) }, t('progress.days', { n })))
      const goalPanel = h('section', { className:'sb-panel' },
        h('h3', null, t('progress.goal')),
        h('p', { className:'sb-small sb-muted' }, t('progress.goalHint')),
        h('div', { className:'sb-row' }, goalButtons),
        h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('progress.reviewThisWeek', { n:activeDaysLast7 })))
      const activityBars = recent.map(day => {
        const total = day.answers + day.reviews
        const tip = `${day.date}: ${t('progress.answers', { n:day.answers })} · ${t('progress.reviews', { n:day.reviews })}`
        const fill = h('span', { style:{ height:`${Math.max(7, (total / maxActivity) * 100)}%` } })
        return h('div', { key:day.date, className:'sb-activityBar', title:tip, style:{ height:'100%' } }, fill)
      })
      const activityPanel = h('section', { className:'sb-panel' },
        h('h3', null, t('progress.activity')),
        recent.length === 0 ? h('p', { className:'sb-small sb-muted' }, t('progress.activityEmpty')) : h('div', { className:'sb-activity', 'aria-label':t('progress.activity') }, activityBars),
        h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('progress.criterion')))
      const weakPanel = h('section', { className:'sb-panel', style:{ marginTop:'14px' } },
        h('h3', null, t('progress.weak')),
        weakNodes.length === 0 ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('progress.weakNone')) : h('div', { className:'sb-row' }, weakNodes.map(node => h(Btn, { key:node.id, small:true, onClick:() => onOpenNode(node.id) }, node.title))))
      const deleteConfirmation = showDelete ? h('div', { className:'sb-row' },
        h('span', { className:'sb-small sb-errorText' }, t('library.deleteConfirm', { title:course.title })),
        h(Btn, { variant:'primary', onClick:() => { setShowDelete(false); onDelete(course) } }, t('common.confirm')),
        h(Btn, { small:true, onClick:() => setShowDelete(false) }, t('common.no'))) : null
      const resetConfirmation = showReset ? h('div', { className:'sb-row' },
        h('span', { className:'sb-small sb-errorText' }, t('library.builtinResetConfirm', { title:course.title })),
        h(Btn, { variant:'primary', onClick:() => { setShowReset(false); onResetBuiltin(course) } }, t('common.confirm')),
        h(Btn, { small:true, onClick:() => setShowReset(false) }, t('common.no'))) : null
      const settingsPanel = h('section', { className:'sb-panel', style:{ marginTop:'14px' } },
        h('h3', null, t('progress.settings')),
        builtin
          ? h('div', { className:'sb-stack', style:{ gap:'5px' } },
              h('p', { className:'sb-small', style:{ margin:0 } }, t('progress.builtinInfo', { version:course.updatedForVersion, revision:course.packRevision })),
              course.changeSummary ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, course.changeSummary) : null)
          : h('div', { className:'sb-row', style:{ alignItems:'flex-end' } },
              h('label', { className:'sb-field', style:{ flex:'1', minWidth:'220px' } },
                h('span', null, t('progress.rename')),
                h('input', { className:'sb-input', value:title, maxLength:200, onChange:event => setTitle(event.target.value) })),
              h(Btn, { onClick:saveTitle, disabled:busy || !title.trim() }, busy ? t('common.loading') : t('progress.saveSettings'))),
        h('p', { className:'sb-small sb-muted' }, t('progress.data')),
        h('div', { className:'sb-row', style:{ justifyContent:'space-between' } },
          builtin
            ? h(Btn, { variant:'danger', onClick:() => setShowReset(true) }, t('progress.reset'))
            : h(Btn, { variant:'danger', onClick:() => setShowDelete(true) }, t('progress.delete')),
          builtin ? resetConfirmation : deleteConfirmation))
      return h('div', { className:'sb-practiceView' },
        h('div', { className:'sb-practiceInner' },
          h('div', { className:'sb-practiceHead' }, h('div', null, h('p', { className:'sb-kicker' }, t('tabs.progress')), h('h2', null, t('progress.heading')))),
          error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
          toast ? h(Banner, { tone:'info' }, toast) : null,
          h('h3', { style:{ marginTop:'16px' } }, t('progress.overview')),
          h('div', { className:'sb-progressGrid' }, statCards),
          h('p', { className:'sb-small sb-muted', style:{ marginTop:'-10px' } }, t('status.legend')),
          h('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))', gap:'14px', marginTop:'18px' } }, goalPanel, activityPanel),
          weakPanel,
          settingsPanel))
    }

    function TutorMessage({ text, onCite }) {
      const plain = String(text ?? '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
      const segments = plain.split(/(\[src-\d+-c\d+\])/g)
      return segments.map((segment, i) => {
        const match = segment.match(/^\[(src-\d+-c\d+)\]$/)
        return match ? h('button', { key:i, type:'button', className:'sb-citation', onClick:() => onCite?.(match[1]) }, segment) : h(React.Fragment, { key:i }, segment)
      })
    }

    function TutorDrawer({ course, nodeId, t, language, seed, onCite, onClose }) {
      const hasNode = Boolean(course.nodes.some(node => node.id === nodeId))
      const [scope, setScope] = useState(hasNode ? 'node' : 'course')
      const [messages, setMessages] = useState([])
      const [input, setInput] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const abortRef = useRef(null)
      const listRef = useRef(null)
      const seedSeen = useRef(0)
      useEffect(() => {
        if (seed && seed.nonce !== seedSeen.current) { seedSeen.current = seed.nonce; setInput(seed.text || '') }
      }, [seed?.nonce])
      useEffect(() => () => abortRef.current?.abort(), [])
      useEffect(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [messages, busy])

      async function send() {
        const question = input.trim()
        if (!question || busy) return
        setError(null)
        const history = messages.slice(-LIMITS.maxTutorHistory).map(message => ({ role:message.role, text:message.text }))
        setMessages(current => [...current, { role:'user', text:question }, { role:'assistant', text:'' }])
        setInput('')
        setBusy(true)
        abortRef.current = new AbortController()
        try {
          await studyApi.tutor({ courseId:course.id, nodeId:scope === 'node' ? nodeId : undefined, scope, question, history, model:undefined }, event => {
            if (event.type === 'delta') setMessages(current => {
              const next = [...current]
              const last = next[next.length - 1]
              if (last?.role === 'assistant') next[next.length - 1] = { ...last, text:last.text + event.text }
              return next
            })
          }, abortRef.current.signal)
        } catch (err) {
          if (err.code !== 'ai-cancelled') { setError(t('tutor.failed')); setMessages(current => current.filter((message, i) => !(i === current.length - 1 && message.role === 'assistant' && !message.text))) }
        } finally { setBusy(false); abortRef.current = null }
      }

      function changeScope(next) { setScope(next); setMessages([]); setError(null) }
      const intro = t('tutor.intro')
      return h('div', { className:'sb-overlay sb-overlayDim', onMouseDown:event => { if (event.target === event.currentTarget) onClose() } },
        h('aside', { className:'sb-drawer', role:'dialog', 'aria-modal':'true', 'aria-label':t('tutor.title') },
          h('div', { className:'sb-drawerHead' },
            h('div', null, h('strong', null, t('tutor.title')), h('div', { className:'sb-small sb-muted' }, course.title)),
            h('div', { className:'sb-row' }, h(Btn, { small:true, variant:'ghost', disabled:busy || messages.length === 0, onClick:() => setMessages([]) }, t('tutor.clear')), h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':t('common.close') }, '×'))),
          h('div', { className:'sb-drawerBody' },
            h('div', { className:'sb-field' }, h('span', null, t('tutor.scope')),
              h('div', { className:'sb-seg' },
                h('button', { type:'button', disabled:!hasNode || busy, className:scope === 'node' ? 'active' : '', onClick:() => changeScope('node') }, `${t('tutor.node')}${hasNode ? '' : ' —'}`),
                h('button', { type:'button', disabled:busy, className:scope === 'course' ? 'active' : '', onClick:() => changeScope('course') }, t('tutor.course')))),
            !hasNode && scope === 'node' ? h('div', { className:'sb-small sb-muted' }, t('tutor.noNode')) : null,
            error ? h(Banner, { tone:'error', onClose:() => setError(null) }, error) : null,
            h('div', { ref:listRef, className:'sb-stack', style:{ flex:1 } },
              h('div', { className:'sb-msg assistant' }, h('span', { className:'sb-msgRole' }, t('app.name')), intro),
              messages.map((message, i) => h('div', { key:i, className:`sb-msg ${message.role}` },
                h('span', { className:'sb-msgRole' }, message.role === 'user' ? t('tutor.send') : t('app.name')),
                message.role === 'assistant' ? h(TutorMessage, { text:message.text || (busy ? t('tutor.thinking') : ''), onCite }) : message.text))),
            busy ? h('div', { className:'sb-small sb-muted' }, h(Spinner, { label:t('tutor.thinking') })) : null),
          h('div', { className:'sb-drawerFoot' },
            h('textarea', { className:'sb-textarea', style:{ minHeight:'70px' }, value:input, maxLength:LIMITS.maxTutorQuestion, disabled:busy, placeholder:t('tutor.placeholder'), onChange:event => setInput(event.target.value), onKeyDown:event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') void send() } }),
            h('div', { className:'sb-row', style:{ justifyContent:'space-between', marginTop:'8px' } },
              h('span', { className:'sb-small sb-muted' }, t('tutor.citations')),
              busy ? h(Btn, { small:true, onClick:() => abortRef.current?.abort() }, t('tutor.stop')) : h(Btn, { small:true, variant:'primary', disabled:!input.trim(), onClick:send }, t('tutor.send'))))))
    }
