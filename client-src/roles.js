    const ROLE_BINDINGS_KEY = 'dsh.study-buddy.roles.v2'
    const LEGACY_ROLE_BINDINGS_KEY = 'dsh.study-buddy.roles.v1'
    const ROLE_THREAD_LIMIT = 36
    const ROLE_MESSAGE_LIMIT = 2400
    const ROLE_COMPANION_MODES = ['companion', 'coach']
    const ROLE_MENTOR_CONTEXTS = ['frozen', 'chapter']
    const EXAMINER_VOICE_PREFIX = 'dsh.study-buddy.examiner-voice.v2.'
    const LEGACY_EXAMINER_VOICE_PREFIX = 'dsh.study-buddy.examiner-voice.v1.'
    const examinerVoicePending = new Map()

    function cleanRoleText(value, max = 320) {
      return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim().slice(0, max)
    }

    function normalizeRoleBindings(raw) {
      return {
        companionId: typeof raw?.companionId === 'string' ? raw.companionId : null,
        mentorId: typeof raw?.mentorId === 'string' ? raw.mentorId : null,
        examinerId: typeof raw?.examinerId === 'string' ? raw.examinerId : null,
        companionMode: ROLE_COMPANION_MODES.includes(raw?.companionMode) ? raw.companionMode : 'companion',
        mentorContext: ROLE_MENTOR_CONTEXTS.includes(raw?.mentorContext) ? raw.mentorContext : 'frozen',
      }
    }

    function loadRoleBindings() {
      try {
        const raw = JSON.parse(window.localStorage.getItem(ROLE_BINDINGS_KEY) || window.localStorage.getItem(LEGACY_ROLE_BINDINGS_KEY) || 'null')
        return normalizeRoleBindings(raw)
      } catch {
        return normalizeRoleBindings(null)
      }
    }

    function saveRoleBindings(bindings) {
      try { window.localStorage.setItem(ROLE_BINDINGS_KEY, JSON.stringify(normalizeRoleBindings(bindings))) } catch { /* optional local preference */ }
    }

    async function loadPersonaDirectory() {
      try {
        const response = await fetch('persona-workbench/state', { credentials:'same-origin', cache:'no-store', headers:{ accept:'application/json' } })
        if (!response.ok) return { available:false, reason:response.status === 404 ? 'not-installed' : 'http', personas:[] }
        const payload = await response.json()
        const personas = Array.isArray(payload?.personas) ? payload.personas.filter(item => item && typeof item.id === 'string').map(persona => ({
          id:persona.id,
          name:cleanRoleText(persona.name, 120) || '—',
          origin:cleanRoleText(persona.origin, 160),
          avatar:typeof persona.avatar === 'string' && /^data:image\/(?:png|jpeg|webp|gif);/i.test(persona.avatar) ? persona.avatar : '',
          userAddress:cleanRoleText(persona.userAddress, 80),
          selfAddress:cleanRoleText(persona.selfAddress, 80),
          identity:cleanRoleText(persona.identity, 320),
          relationship:cleanRoleText(persona.relationship, 320),
          personalitySurface:cleanRoleText(persona.personalitySurface, 320),
          speechStyle:cleanRoleText(persona.speechStyle, 600),
          catchphrases:cleanRoleText(persona.catchphrases, 320),
        })) : []
        return { available:true, reason:'', personas }
      } catch {
        return { available:false, reason:'network', personas:[] }
      }
    }

    function projectRolePersona(persona, kind) {
      if (!persona) return null
      const fields = kind === 'mentor'
        ? ['name', 'userAddress', 'selfAddress', 'speechStyle']
        : ['name', 'userAddress', 'selfAddress', 'identity', 'relationship', 'personalitySurface', 'speechStyle', 'catchphrases']
      const result = {}
      for (const field of fields) {
        const value = cleanRoleText(persona[field], field === 'speechStyle' ? 600 : 320)
        if (value) result[field] = value
      }
      return Object.keys(result).length > 0 ? result : null
    }

    function findRolePersona(personas, id) {
      if (!id || !Array.isArray(personas)) return null
      return personas.find(persona => persona.id === id) ?? null
    }

    function examinerVoiceCacheKey(courseId, attemptId) {
      return `${EXAMINER_VOICE_PREFIX}${courseId}.${attemptId}`
    }

    function readExaminerVoice(courseId, attempt, examiner) {
      if (!courseId || !attempt?.id || !attempt?.evaluation || !examiner?.id) return null
      const persona = projectRolePersona(examiner, 'examiner')
      if (!persona) return null
      try {
        const cached = JSON.parse(window.localStorage.getItem(examinerVoiceCacheKey(courseId, attempt.id)) || 'null')
        if (!cached || cached.personaId !== examiner.id || cached.generatedAt !== (attempt.evaluation.generatedAt ?? '')
          || cached.signature !== JSON.stringify(persona) || typeof cached.presentation?.remarks !== 'string') return null
        return cached.presentation
      } catch { return null }
    }

    function writeExaminerVoice(courseId, attempt, examiner, presentation) {
      try {
        const persona = projectRolePersona(examiner, 'examiner')
        window.localStorage.setItem(examinerVoiceCacheKey(courseId, attempt.id), JSON.stringify({
          personaId:examiner.id,
          generatedAt:attempt.evaluation.generatedAt ?? '',
          signature:JSON.stringify(persona),
          presentation,
        }))
      } catch { /* voice presentation is an optional local cache */ }
    }

    function useExaminerVoice(courseId, attempt, examiner) {
      const evaluation = attempt?.evaluation
      const persona = examiner ? projectRolePersona(examiner, 'examiner') : null
      const signature = persona ? JSON.stringify(persona) : ''
      const requestKey = courseId && attempt?.id && evaluation && examiner?.id
        ? `${courseId}|${attempt.id}|${evaluation.generatedAt ?? ''}|${examiner.id}|${signature}` : ''
      const [state, setState] = useState(() => ({ key:requestKey, presentation:readExaminerVoice(courseId, attempt, examiner) }))
      useEffect(() => {
        if (!requestKey) { setState({ key:'', presentation:null }); return undefined }
        const cached = readExaminerVoice(courseId, attempt, examiner)
        if (cached) { setState({ key:requestKey, presentation:cached }); return undefined }
        setState({ key:requestKey, presentation:null })
        let alive = true
        let pending = examinerVoicePending.get(requestKey)
        if (!pending) {
          pending = studyApi.examinerVoice({ courseId, attemptId:attempt.id, persona })
            .then(data => {
              const presentation = data?.presentation ?? null
              if (presentation) writeExaminerVoice(courseId, attempt, examiner, presentation)
              return presentation
            })
            .catch(() => null)
            .finally(() => { examinerVoicePending.delete(requestKey) })
          examinerVoicePending.set(requestKey, pending)
        }
        void pending.then(presentation => { if (alive && presentation) setState({ key:requestKey, presentation }) })
        return () => { alive = false }
      }, [requestKey])
      return state.key === requestKey ? state.presentation : null
    }

    function roleThreadKey(courseId, role, sessionId = '') {
      return role === 'companion'
        ? `dsh.study-buddy.companion.v1.${courseId}`
        : `dsh.study-buddy.mentor.v1.${courseId}.${sessionId}`
    }

    function loadRoleThread(key) {
      try {
        const raw = JSON.parse(window.localStorage.getItem(key) || '[]')
        if (!Array.isArray(raw)) return []
        return raw.filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string')
          .slice(-ROLE_THREAD_LIMIT)
      } catch { return [] }
    }

    function saveRoleThread(key, messages) {
      try {
        const trimmed = messages.slice(-ROLE_THREAD_LIMIT)
        if (trimmed.length === 0) window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, JSON.stringify(trimmed))
      } catch { /* conversation history is optional */ }
    }

    function clearCourseRolePrefs(courseId) {
      if (!courseId) return
      try {
        const remove = []
        for (let index = 0; index < window.localStorage.length; index += 1) {
          const key = window.localStorage.key(index)
          if (!key) continue
          if (key === `dsh.study-buddy.companion.v1.${courseId}` || key.startsWith(`dsh.study-buddy.mentor.v1.${courseId}.`)
            || key.startsWith(`${EXAMINER_VOICE_PREFIX}${courseId}.`) || key.startsWith(`${LEGACY_EXAMINER_VOICE_PREFIX}${courseId}.`)) remove.push(key)
        }
        for (const key of remove) window.localStorage.removeItem(key)
      } catch { /* cleanup is best-effort */ }
    }

    function PersonaAvatar({ persona, name, size = 32 }) {
      if (persona?.avatar) return h('img', { className:'sb-roleAvatar', src:persona.avatar, alt:'', width:size, height:size, style:{ width:size, height:size } })
      const label = (name || persona?.name || '·').trim().slice(0, 1) || '·'
      return h('span', { className:'sb-roleAvatar sb-roleAvatarFallback', style:{ width:size, height:size, fontSize:Math.max(12, Math.round(size * .42)) }, 'aria-hidden':'true' }, label)
    }

    function RoleSettingsPanel({ roles, t, onClose }) {
      const { bindings, directory, setBinding, refresh } = roles
      const loading = directory.status === 'loading'
      const unavailable = directory.status === 'error'
      const available = directory.status === 'ready'
      const optionLabel = persona => persona.origin ? `${persona.name} · ${persona.origin}` : persona.name
      const companion = findRolePersona(directory.personas, bindings.companionId)
      const mentor = findRolePersona(directory.personas, bindings.mentorId)
      const examiner = findRolePersona(directory.personas, bindings.examinerId)
      return h('div', { className:'sb-roleOverlay', role:'dialog', 'aria-modal':'true', 'aria-label':t('role.title') },
        h('div', { className:'sb-roleModal' },
          h('header', { className:'sb-roleHead' },
            h('div', null, h('div', { className:'sb-kicker' }, t('role.kicker')), h('h2', null, t('role.title')), h('p', { className:'sb-small sb-muted', style:{ margin:'5px 0 0' } }, t('role.lead'))),
            h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':t('common.close') }, '×')),
          h('div', { className:'sb-roleBody' },
            h('div', { className:'sb-roleBoundary' }, t('role.boundary')),
            loading ? h(Spinner, { label:t('role.loading') }) : null,
            unavailable ? h('div', { className:'sb-roleNotice' },
              h('strong', null, t('role.unavailableTitle')),
              h('p', null, t('role.unavailable')),
              h('div', { className:'sb-row' }, h(Btn, { small:true, onClick:() => void refresh() }, t('common.retry')))) : null,
            available ? h(React.Fragment, null,
              !directory.personas.length ? h('div', { className:'sb-roleNotice' }, h('p', null, t('role.empty'))) : null,
              h('div', { className:'sb-roleGrid' },
                h('section', { className:'sb-roleSlot' },
                  h('div', { className:'sb-roleSlotHead' }, h(PersonaAvatar, { persona:companion, name:t('role.companionNeutral'), size:40 }), h('div', null, h('h3', null, t('role.companionTitle')), h('p', { className:'sb-small sb-muted' }, t('role.companionDesc')))),
                  h('label', { className:'sb-field' }, h('span', null, t('role.companionPick')),
                    h('select', { className:'sb-select', value:bindings.companionId ?? '', onChange:event => setBinding('companionId', event.target.value || null) },
                      h('option', { value:'' }, t('role.companionOff')),
                      directory.personas.map(persona => h('option', { key:persona.id, value:persona.id }, optionLabel(persona))))),
                  h('label', { className:'sb-field' }, h('span', null, t('role.companionModeLabel')),
                    h('select', { className:'sb-select', value:bindings.companionMode ?? 'companion', onChange:event => setBinding('companionMode', event.target.value) },
                      h('option', { value:'companion' }, t('role.companionMode.companion')),
                      h('option', { value:'coach' }, t('role.companionMode.coach')))),
                  h('p', { className:'sb-roleHint' }, bindings.companionMode === 'coach' ? t('role.companionModeNote.coach') : t('role.companionModeNote.companion')),
                  companion ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.companionChosen', { name:companion.name })) : h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.companionNone'))),
                h('section', { className:'sb-roleSlot' },
                  h('div', { className:'sb-roleSlotHead' }, h(PersonaAvatar, { persona:mentor, name:t('role.mentorNeutral'), size:40 }), h('div', null, h('h3', null, t('role.mentorTitle')), h('p', { className:'sb-small sb-muted' }, t('role.mentorDesc')))),
                  h('label', { className:'sb-field' }, h('span', null, t('role.mentorPick')),
                    h('select', { className:'sb-select', value:bindings.mentorId ?? '', onChange:event => setBinding('mentorId', event.target.value || null) },
                      h('option', { value:'' }, t('role.mentorNeutral')),
                      directory.personas.map(persona => h('option', { key:persona.id, value:persona.id }, optionLabel(persona))))),
                  h('label', { className:'sb-field' }, h('span', null, t('role.mentorContextLabel')),
                    h('select', { className:'sb-select', value:bindings.mentorContext ?? 'frozen', onChange:event => setBinding('mentorContext', event.target.value) },
                      h('option', { value:'frozen' }, t('role.mentorContext.frozen')),
                      h('option', { value:'chapter' }, t('role.mentorContext.chapter')))),
                  h('p', { className:'sb-roleHint' }, bindings.mentorContext === 'chapter' ? t('role.mentorContextNote.chapter') : t('role.mentorContextNote.frozen')),
                  mentor ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.mentorChosen', { name:mentor.name })) : h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.mentorDefault'))),
                h('section', { className:'sb-roleSlot sb-roleSlotWide' },
                  h('div', { className:'sb-roleSlotHead' }, h(PersonaAvatar, { persona:examiner, name:t('role.examinerNeutral'), size:40 }), h('div', null, h('h3', null, t('role.examinerTitle')), h('p', { className:'sb-small sb-muted' }, t('role.examinerDesc')))),
                  h('label', { className:'sb-field' }, h('span', null, t('role.examinerPick')),
                    h('select', { className:'sb-select', value:bindings.examinerId ?? '', onChange:event => setBinding('examinerId', event.target.value || null) },
                      h('option', { value:'' }, t('role.examinerNeutral')),
                      directory.personas.map(persona => h('option', { key:persona.id, value:persona.id }, optionLabel(persona))))),
                  h('p', { className:'sb-roleHint' }, t('role.examinerNote')),
                  examiner ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.examinerChosen', { name:examiner.name })) : h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('role.examinerDefault')))))
            : null),
          h('footer', { className:'sb-roleFoot' },
            h('span', { className:'sb-small sb-muted' }, available ? t('role.savedLocally') : t('role.optional')),
            h('div', { className:'sb-row' }, h(Btn, { small:true, onClick:() => void refresh() }, t('role.refresh')), h(Btn, { variant:'primary', onClick:onClose }, t('common.close'))))))
    }

    function RoleIdentity({ persona, fallbackName, roleLabel, size = 28 }) {
      return h('div', { className:'sb-roleIdentity' },
        h(PersonaAvatar, { persona, name:fallbackName, size }),
        h('div', { style:{ minWidth:0 } }, h('span', { className:'sb-small sb-muted' }, roleLabel), h('strong', null, persona?.name || fallbackName)))
    }

    function CompanionDock({ course, nodeId, persona, mode = 'companion', t, onClose }) {
      const key = roleThreadKey(course.id, 'companion')
      const [messages, setMessages] = useState(() => loadRoleThread(key))
      const [draft, setDraft] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const endRef = useRef(null)
      useEffect(() => { setMessages(loadRoleThread(key)); setDraft(''); setError(null) }, [key])
      useEffect(() => { endRef.current?.scrollIntoView({ block:'nearest' }) }, [messages.length, busy])
      async function send() {
        const text = draft.trim()
        if (!text || busy) return
        const next = [...messages, { role:'user', text }]
        setMessages(next)
        setDraft('')
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.companionChat({ courseId:course.id, nodeId, mode, messages:next, persona:projectRolePersona(persona, 'companion') })
          const all = [...next, { role:'assistant', text:data.reply }]
          setMessages(all)
          saveRoleThread(key, all)
        } catch (err) {
          setError(studyError(t, err))
          setMessages(messages)
          setDraft(text)
        } finally { setBusy(false) }
      }
      return h('aside', { className:'sb-roleDock sb-companionDock', 'aria-label':t('companion.title', { name:persona.name }) },
        h('header', { className:'sb-roleDockHead' },
          h(RoleIdentity, { persona, fallbackName:t('role.companionNeutral'), roleLabel:mode === 'coach' ? t('role.companionCoachBadge') : t('role.companionBadge') }),
          h('div', { className:'sb-roleDockActions' },
            messages.length > 0 ? h('button', { type:'button', className:'sb-roleClear', onClick:() => { if (window.confirm(t('role.clearConfirm'))) { setMessages([]); saveRoleThread(key, []); setError(null) } } }, t('role.clear')) : null,
            h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':t('common.close') }, '×'))),
        h('p', { className:'sb-roleDockNote' }, t(mode === 'coach' ? 'companion.scopeCoach' : 'companion.scope')),
        h('div', { className:'sb-roleThread', role:'log', 'aria-live':'polite' },
          messages.length === 0 ? h('div', { className:'sb-roleIntro' }, h(PersonaAvatar, { persona, size:46 }), h('p', null, t('companion.intro', { name:persona.name })), h('p', { className:'sb-small sb-muted' }, t(mode === 'coach' ? 'companion.introHintCoach' : 'companion.introHint'))) : null,
          messages.map((message, index) => h('div', { key:index, className:classNames('sb-roleMsg', message.role === 'user' && 'sb-roleMsgUser') },
            message.role === 'assistant' ? h(PersonaAvatar, { persona, name:persona.name, size:24 }) : null,
            h('div', { className:'sb-roleBubble' }, h('span', { className:'sb-small sb-muted' }, message.role === 'user' ? t('role.you') : persona.name), h('p', null, message.text)))),
          busy ? h(Spinner, { label:t('companion.thinking') }) : null,
          h('div', { ref:endRef })),
        error ? h('div', { className:'sb-roleError', role:'alert' }, error) : null,
        h('div', { className:'sb-roleCompose' },
          h('textarea', { className:'sb-textarea', rows:2, maxLength:ROLE_MESSAGE_LIMIT, placeholder:t(mode === 'coach' ? 'companion.placeholderCoach' : 'companion.placeholder'), value:draft, disabled:busy, onChange:event => { setDraft(event.target.value); if (error) setError(null) }, onKeyDown:event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send() } } }),
          h('div', { className:'sb-row', style:{ justifyContent:'space-between' } }, h('span', { className:'sb-small sb-muted' }, t('role.localDraft')), h(Btn, { variant:'primary', small:true, disabled:busy || !draft.trim(), onClick:() => void send() }, busy ? t('companion.thinkingShort') : t('role.send')))))
    }

    function mentorReviewSessions(course) {
      const attempts = course.retellAttempts ?? []
      return (course.retellSessions ?? []).filter(session => {
        const reviewable = session.status === 'completed' || (session.status === 'active' && session.mode === 'targeted')
        return reviewable && attempts.some(attempt => attempt.sessionId === session.id && attempt.status === 'assessed' && attempt.evaluation)
      })
        .slice().sort((a, b) => String(b.endedAt || b.startedAt).localeCompare(String(a.endedAt || a.startedAt)))
    }

    function MentorDock({ course, persona, context = 'frozen', t, language, onClose }) {
      const sessions = mentorReviewSessions(course)
      const [sessionId, setSessionId] = useState(sessions[0]?.id ?? null)
      const key = roleThreadKey(course.id, 'mentor', sessionId ?? 'none')
      const [messages, setMessages] = useState(() => loadRoleThread(key))
      const [draft, setDraft] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const endRef = useRef(null)
      useEffect(() => {
        if (!sessions.some(session => session.id === sessionId)) setSessionId(sessions[0]?.id ?? null)
      }, [course.id, course.revision])
      useEffect(() => { setMessages(loadRoleThread(key)); setDraft(''); setError(null) }, [key])
      useEffect(() => { endRef.current?.scrollIntoView({ block:'nearest' }) }, [messages.length, busy])
      async function send() {
        const text = draft.trim()
        if (!text || busy || !sessionId) return
        const next = [...messages, { role:'user', text }]
        setMessages(next)
        setDraft('')
        setBusy(true)
        setError(null)
        try {
          const data = await studyApi.mentorChat({ courseId:course.id, sessionId, context, messages:next, persona:projectRolePersona(persona, 'mentor') })
          const all = [...next, { role:'assistant', text:data.reply }]
          setMessages(all)
          saveRoleThread(key, all)
        } catch (err) {
          setError(studyError(t, err))
          setMessages(messages)
          setDraft(text)
        } finally { setBusy(false) }
      }
      const current = sessions.find(session => session.id === sessionId)
      return h('aside', { className:'sb-roleDock sb-mentorDock', 'aria-label':t('mentor.title') },
        h('header', { className:'sb-roleDockHead' },
          h(RoleIdentity, { persona, fallbackName:t('role.mentorNeutral'), roleLabel:t('role.mentorBadge') }),
          h('div', { className:'sb-roleDockActions' },
            messages.length > 0 ? h('button', { type:'button', className:'sb-roleClear', onClick:() => { if (window.confirm(t('role.clearConfirm'))) { setMessages([]); saveRoleThread(key, []); setError(null) } } }, t('role.clear')) : null,
            h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':t('common.close') }, '×'))),
        h('p', { className:'sb-roleDockNote' }, t(context === 'chapter' ? 'mentor.scopeChapter' : 'mentor.scope')),
        sessions.length === 0 ? h('div', { className:'sb-roleIntro' }, h('p', null, t('mentor.empty')), h('p', { className:'sb-small sb-muted' }, t('mentor.emptyHint'))) :
          h(React.Fragment, null,
            h('label', { className:'sb-field sb-mentorPick' }, h('span', null, t('mentor.pickRound')),
              h('select', { className:'sb-select', value:sessionId ?? '', onChange:event => setSessionId(event.target.value) }, sessions.map(session => h('option', { key:session.id, value:session.id }, `${course.nodes.find(node => node.id === session.nodeId)?.title ?? session.prompt}${session.status === 'active' ? ` · ${t('mentor.inProgress')}` : ''} · ${retellDate(session.endedAt || session.startedAt, language)}`)))),
            current ? h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('mentor.mode', { mode:t(`mentor.mode.${current.mode === 'variant' ? 'variant' : current.mode === 'targeted' ? 'targeted' : 'cold'}`) })) : null,
            current?.status === 'active' ? h('p', { className:'sb-roleHint' }, t('mentor.activePractice')) : null,
            h('div', { className:'sb-roleThread', role:'log', 'aria-live':'polite' },
              messages.length === 0 ? h('div', { className:'sb-roleIntro' }, h(PersonaAvatar, { persona, size:46 }), h('p', null, t('mentor.intro')), h('p', { className:'sb-small sb-muted' }, t('mentor.introHint'))) : null,
              messages.map((message, index) => h('div', { key:index, className:classNames('sb-roleMsg', message.role === 'user' && 'sb-roleMsgUser') },
                message.role === 'assistant' ? h(PersonaAvatar, { persona, name:persona?.name || t('role.mentorNeutral'), size:24 }) : null,
                h('div', { className:'sb-roleBubble' }, h('span', { className:'sb-small sb-muted' }, message.role === 'user' ? t('role.you') : (persona?.name || t('role.mentorNeutral'))), h('p', null, message.text)))),
              busy ? h(Spinner, { label:t('mentor.thinking') }) : null,
              h('div', { ref:endRef }))),
        error ? h('div', { className:'sb-roleError', role:'alert' }, error) : null,
        sessions.length > 0 ? h('div', { className:'sb-roleCompose' },
          h('textarea', { className:'sb-textarea', rows:2, maxLength:ROLE_MESSAGE_LIMIT, placeholder:t('mentor.placeholder'), value:draft, disabled:busy, onChange:event => { setDraft(event.target.value); if (error) setError(null) }, onKeyDown:event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void send() } } }),
          h('div', { className:'sb-row', style:{ justifyContent:'space-between' } }, h('span', { className:'sb-small sb-muted' }, t('mentor.localDraft')), h(Btn, { variant:'primary', small:true, disabled:busy || !draft.trim(), onClick:() => void send() }, busy ? t('mentor.thinkingShort') : t('role.send')))) : null)
    }
