    const REHEARSAL_THREAD_PREFIX = 'dsh.study-buddy.rehearsal.v2.'
    const LEGACY_REHEARSAL_THREAD_PREFIX = 'dsh.study-buddy.rehearsal.v1.'

    function rehearsalThreadKey(courseId, sessionId, roleRef = null) {
      return `${REHEARSAL_THREAD_PREFIX}${courseId}.${sessionId}.${encodeRoleRef(roleRef)}`
    }

    function normalizeRehearsalThread(raw) {
      if (!Array.isArray(raw)) return []
      return raw
        .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string' && item.text.trim())
        .map(item => ({ role:item.role, text:item.text.trim().slice(0, LIMITS.maxRehearsalAnswer) }))
        .slice(-LIMITS.maxRehearsalMessages)
    }

    function loadRehearsalThread(key) {
      try {
        return normalizeRehearsalThread(JSON.parse(window.localStorage.getItem(key) || '[]'))
      } catch { return [] }
    }

    function saveRehearsalThread(key, messages) {
      try {
        const trimmed = normalizeRehearsalThread(messages)
        if (trimmed.length === 0) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, JSON.stringify(trimmed))
      } catch { /* rehearsal history is an optional local record */ }
    }

    function clearCourseRehearsalPrefs(courseId) {
      if (!courseId) return
      try {
        const prefixes = [`${REHEARSAL_THREAD_PREFIX}${courseId}.`, `${LEGACY_REHEARSAL_THREAD_PREFIX}${courseId}.`]
        const remove = []
        for (let index = 0; index < window.localStorage.length; index += 1) {
          const key = window.localStorage.key(index)
          if (key && prefixes.some(prefix => key.startsWith(prefix))) remove.push(key)
        }
        for (const key of remove) window.localStorage.removeItem(key)
      } catch { /* cleanup is best-effort */ }
    }

    function rehearsalSourceAttempt(course, session) {
      if (!course || !session || session.status !== 'completed') return null
      const node = (course.nodes ?? []).find(item => item.id === session.nodeId)
      if (!node || (session.nodeVersion ?? 1) !== (node.retellVersion ?? 1)) return null
      const attempts = (course.retellAttempts ?? [])
        .filter(item => item.sessionId === session.id && item.status === 'assessed' && item.evaluation)
        .slice().sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0))
      return attempts.at(-1) ?? null
    }

    function rehearsalEligibleSession(course, session) {
      return Boolean(rehearsalSourceAttempt(course, session))
    }

    function rehearsalProgress(messages) {
      const answers = Array.isArray(messages) ? messages.filter(message => message?.role === 'user').length : 0
      return { answers, limitReached: answers >= LIMITS.maxRehearsalAnswers }
    }

    function RehearsalPane({ course, session, t, language, onBack, examiner = null }) {
      const key = rehearsalThreadKey(course.id, session.id, examiner?.id ?? null)
      const node = (course.nodes ?? []).find(item => item.id === session.nodeId)
      const [messages, setMessages] = useState(() => loadRehearsalThread(key))
      const [draft, setDraft] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const openedRef = useRef('')
      const endRef = useRef(null)
      const partnerName = examiner?.name || t('rehearsal.partner')
      const { answers, limitReached } = rehearsalProgress(messages)

      useEffect(() => {
        setMessages(loadRehearsalThread(key))
        setDraft('')
        setError(null)
        openedRef.current = ''
      }, [key])
      useEffect(() => { endRef.current?.scrollIntoView({ block:'nearest' }) }, [messages.length, busy])

      async function request(history) {
        const data = await studyApi.rehearsalChat({
          courseId:course.id,
          sessionId:session.id,
          messages:history,
          persona:projectRolePersona(examiner, 'examiner'),
        })
        const all = [...history, { role:'assistant', text:data.reply }]
        setMessages(all)
        saveRehearsalThread(key, all)
      }

      async function open() {
        if (messages.length > 0 || busy) return
        setBusy(true)
        setError(null)
        try { await request([]) }
        catch (err) { setError(studyError(t, err)) }
        finally { setBusy(false) }
      }

      useEffect(() => {
        if (messages.length > 0 || openedRef.current === key) return
        openedRef.current = key
        void open()
      }, [key, messages.length])

      async function send() {
        const text = draft.trim()
        if (!text || busy || limitReached) return
        const previous = messages
        const next = [...previous, { role:'user', text }]
        setMessages(next)
        setDraft('')
        setBusy(true)
        setError(null)
        try { await request(next) }
        catch (err) {
          setError(studyError(t, err))
          setMessages(previous)
          setDraft(text)
        } finally { setBusy(false) }
      }

      function restart() {
        if (!window.confirm(t('rehearsal.restartConfirm'))) return
        setMessages([])
        saveRehearsalThread(key, [])
        setDraft('')
        setError(null)
        openedRef.current = ''
      }

      return h('div', { className:'sb-retellWrap sb-rehearsalPane', 'aria-label':t('rehearsal.title') },
        h('div', { className:'sb-retellHomeBar' }, h(Btn, { variant:'ghost', small:true, onClick:onBack }, `← ${t('common.back')}`)),
        h('div', { className:'sb-rehearsalHead' },
          h('div', null,
            h('div', { className:'sb-retellEyebrow' }, t('rehearsal.kicker')),
            h('h2', { style:{ margin:'3px 0 0' } }, node?.title ?? session.prompt ?? t('rehearsal.title')),
            h('p', { className:'sb-small sb-muted', style:{ margin:'5px 0 0' } }, t('rehearsal.subtitle'))),
          messages.length > 0 ? h(Btn, { small:true, variant:'ghost', disabled:busy, onClick:restart }, t('rehearsal.restart')) : null),
        h('div', { className:'sb-rehearsalNotice' },
          h('span', { className:'sb-rehearsalBadge' }, t('rehearsal.badge')),
          h('p', null, t('rehearsal.scope', { name:partnerName }))),
        h('div', { className:'sb-rehearsalMeta' },
          h('span', null, t('rehearsal.roundMode', { mode:t(`mentor.mode.${session.mode === 'variant' ? 'variant' : session.mode === 'targeted' ? 'targeted' : 'cold'}`) })),
          h('span', null, t('rehearsal.turnCount', { n:answers, max:LIMITS.maxRehearsalAnswers }))),
        h('div', { className:'sb-rehearsalThread sb-roleThread', role:'log', 'aria-live':'polite' },
          messages.length === 0 && !busy ? h('div', { className:'sb-roleIntro' },
            h(PersonaAvatar, { persona:examiner, name:partnerName, size:46 }),
            h('p', null, t('rehearsal.intro')),
            h('p', { className:'sb-small sb-muted' }, t('rehearsal.introHint')),
            error ? h(Btn, { small:true, variant:'primary', onClick:() => { openedRef.current = ''; void open() } }, t('rehearsal.start')) : null) : null,
          messages.map((message, index) => h('div', { key:index, className:classNames('sb-roleMsg', message.role === 'user' && 'sb-roleMsgUser') },
            message.role === 'assistant' ? h(PersonaAvatar, { persona:examiner, name:partnerName, size:24 }) : null,
            h('div', { className:'sb-roleBubble' },
              h('span', { className:'sb-small sb-muted' }, message.role === 'user' ? t('role.you') : partnerName),
              h('p', null, message.text)))),
          busy ? h(Spinner, { label:t('rehearsal.thinking') }) : null,
          h('div', { ref:endRef })),
        error ? h('div', { className:'sb-roleError', role:'alert' }, error) : null,
        limitReached ? h('div', { className:'sb-rehearsalLimit' },
          h('p', null, t('rehearsal.limitReached')),
          h('span', { className:'sb-small sb-muted' }, t('rehearsal.limitHint'))) : null,
        !limitReached ? h('div', { className:'sb-rehearsalCompose' },
          h('label', { className:'sb-small sb-muted', htmlFor:`sb-rehearsal-input-${session.id}` }, t('rehearsal.composeLabel')),
          h('textarea', {
            id:`sb-rehearsal-input-${session.id}`,
            className:'sb-textarea sb-rehearsalTextarea',
            value:draft,
            maxLength:LIMITS.maxRehearsalAnswer,
            placeholder:t('rehearsal.placeholder'),
            disabled:busy || messages.length === 0,
            onChange:event => { setDraft(event.target.value); if (error) setError(null) },
            onKeyDown:event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send() } },
          }),
          h('div', { className:'sb-rehearsalComposeBar' },
            h('span', { className:'sb-small sb-muted' }, t('rehearsal.charCount', { n:draft.length, max:LIMITS.maxRehearsalAnswer })),
            h('div', { className:'sb-row', style:{ gap:'8px', flexWrap:'wrap' } },
              h('span', { className:'sb-small sb-muted' }, t('rehearsal.enterHint')),
              h(Btn, { variant:'primary', small:true, disabled:busy || !draft.trim() || messages.length === 0, onClick:() => void send() }, busy ? t('rehearsal.thinkingShort') : t('rehearsal.send'))))) : null)
    }
