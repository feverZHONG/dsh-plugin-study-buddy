    const ROLE_STATE_KEY = 'dsh.study-buddy.roles.v3'
    const LEGACY_ROLE_BINDINGS_KEY = 'dsh.study-buddy.roles.v2'
    const LEGACY_ROLE_BINDINGS_KEY_V1 = 'dsh.study-buddy.roles.v1'
    const ROLE_LIMIT = 20
    const ROLE_AVATAR_MAX = 180000
    const ROLE_FIELDS = [
      ['userAddress', 80],
      ['selfAddress', 80],
      ['identity', 320],
      ['relationship', 320],
      ['personalitySurface', 320],
      ['speechStyle', 600],
      ['catchphrases', 320],
    ]
    const ROLE_THREAD_LIMIT = 36
    const ROLE_MESSAGE_LIMIT = 2400
    const ROLE_COMPANION_MODES = ['companion', 'coach']
    const ROLE_MENTOR_CONTEXTS = ['frozen', 'chapter']
    const EXAMINER_VOICE_PREFIX = 'dsh.study-buddy.examiner-voice.v2.'
    const LEGACY_EXAMINER_VOICE_PREFIX = 'dsh.study-buddy.examiner-voice.v1.'
    const examinerVoicePending = new Map()

    function cleanRoleText(value, max = 320) {
      return String(value ?? '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
        .replace(/[<>]/g, character => character === '<' ? '‹' : '›')
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max)
    }

    function normalizeRoleId(value) {
      const id = cleanRoleText(value, 100)
      return /^role-[A-Za-z0-9-]{6,92}$/.test(id) ? id : null
    }

    function newRoleId() {
      const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      return `role-${random}`
    }

    function normalizeRoleAvatar(value) {
      if (typeof value !== 'string') return ''
      const avatar = value.trim()
      if (!avatar || avatar.length > ROLE_AVATAR_MAX) return ''
      return /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(avatar) ? avatar : ''
    }

    function normalizeRoleProfile(raw) {
      if (!raw || typeof raw !== 'object') return null
      const id = normalizeRoleId(raw.id)
      const name = cleanRoleText(raw.name, 120)
      if (!id || !name) return null
      const result = { id, name, avatar:normalizeRoleAvatar(raw.avatar) }
      for (const [field, max] of ROLE_FIELDS) {
        const value = cleanRoleText(raw[field], max)
        if (value) result[field] = value
      }
      return result
    }

    function roleFromWorkbench(persona) {
      if (!persona || typeof persona !== 'object') return null
      const raw = { id:newRoleId(), name:persona.name, avatar:persona.avatar }
      for (const [field] of ROLE_FIELDS) raw[field] = persona[field]
      return normalizeRoleProfile(raw)
    }

    function roleImageFromFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('role avatar read failed'))
        reader.onload = () => resolve(String(reader.result ?? ''))
        reader.readAsDataURL(file)
      })
    }

    async function shrinkRoleAvatar(source) {
      const dataUrl = typeof source === 'string' ? source : await roleImageFromFile(source)
      const image = await new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = () => reject(new Error('role avatar decode failed'))
        img.src = dataUrl
      })
      const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height)
      if (!side) throw new Error('role avatar has no size')
      const canvas = document.createElement('canvas')
      canvas.width = 192
      canvas.height = 192
      const context = canvas.getContext('2d')
      if (!context) throw new Error('role avatar canvas unavailable')
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 192, 192)
      let avatar = normalizeRoleAvatar(canvas.toDataURL('image/webp', 0.82))
      if (!avatar) avatar = normalizeRoleAvatar(canvas.toDataURL('image/webp', 0.58))
      if (!avatar) throw new Error('role avatar too large')
      return avatar
    }

    function normalizeRoleRef(value) {
      const ref = cleanRoleText(value, 200)
      if (!ref) return null
      return /^(?:local|workbench):.+/.test(ref) ? ref : `workbench:${ref}`
    }

    function normalizeRoleBindings(raw) {
      return {
        companionRef: normalizeRoleRef(raw?.companionRef ?? raw?.companionId),
        mentorRef: normalizeRoleRef(raw?.mentorRef ?? raw?.mentorId),
        examinerRef: normalizeRoleRef(raw?.examinerRef ?? raw?.examinerId),
        companionMode: ROLE_COMPANION_MODES.includes(raw?.companionMode) ? raw.companionMode : 'companion',
        mentorContext: ROLE_MENTOR_CONTEXTS.includes(raw?.mentorContext) ? raw.mentorContext : 'frozen',
      }
    }

    function normalizeRoleState(raw) {
      const seen = new Set()
      const roles = []
      for (const item of Array.isArray(raw?.roles) ? raw.roles : []) {
        const profile = normalizeRoleProfile(item)
        if (!profile || seen.has(profile.id)) continue
        seen.add(profile.id)
        roles.push(profile)
        if (roles.length >= ROLE_LIMIT) break
      }
      return { version:3, roles, bindings:normalizeRoleBindings(raw?.bindings ?? raw) }
    }

    function loadRoleState() {
      try {
        const stored = JSON.parse(window.localStorage.getItem(ROLE_STATE_KEY) || 'null')
        if (stored?.version === 3) return normalizeRoleState(stored)
      } catch { /* fall through to legacy bindings */ }
      try {
        const legacy = JSON.parse(window.localStorage.getItem(LEGACY_ROLE_BINDINGS_KEY) || window.localStorage.getItem(LEGACY_ROLE_BINDINGS_KEY_V1) || 'null')
        return normalizeRoleState({ bindings:legacy })
      } catch {
        return normalizeRoleState(null)
      }
    }

    function saveRoleState(state) {
      const normalized = normalizeRoleState(state)
      try {
        window.localStorage.setItem(ROLE_STATE_KEY, JSON.stringify(normalized))
        window.localStorage.removeItem(LEGACY_ROLE_BINDINGS_KEY)
        window.localStorage.removeItem(LEGACY_ROLE_BINDINGS_KEY_V1)
        return { ok:true, state:normalized }
      } catch {
        return { ok:false, state:null }
      }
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
      const result = {}
      for (const field of ['name', 'userAddress', 'selfAddress', 'identity', 'relationship', 'personalitySurface', 'speechStyle', 'catchphrases']) {
        const value = cleanRoleText(persona[field], field === 'name' ? 120 : field === 'speechStyle' ? 600 : field === 'userAddress' || field === 'selfAddress' ? 80 : 320)
        if (value) result[field] = value
      }
      return Object.keys(result).length > 0 ? result : null
    }

    function resolveRole(ref, state, workbench) {
      if (!ref) return null
      if (ref.startsWith('local:')) {
        const id = ref.slice('local:'.length)
        const profile = (state?.roles ?? []).find(item => item.id === id)
        return profile ? { ...profile, id:ref, ref } : null
      }
      if (ref.startsWith('workbench:')) {
        const id = ref.slice('workbench:'.length)
        const persona = Array.isArray(workbench) ? workbench.find(item => item.id === id) : null
        const projected = projectRolePersona(persona, 'workbench')
        return projected ? { ...projected, id:ref, ref } : null
      }
      return null
    }

    function saveLocalRole(state, draft) {
      const id = normalizeRoleId(draft?.id) ?? newRoleId()
      const profile = normalizeRoleProfile({ ...draft, id })
      if (!profile) return { state, role:null, error:'invalid' }
      const existing = state.roles.findIndex(item => item.id === id)
      if (existing < 0 && state.roles.length >= ROLE_LIMIT) return { state, role:null, error:'limit' }
      const roles = [...state.roles]
      if (existing >= 0) roles.splice(existing, 1, profile)
      else roles.push(profile)
      return { state:{ version:3, roles, bindings:normalizeRoleBindings(state.bindings) }, role:profile, error:'' }
    }

    function duplicateLocalRole(state, id, name) {
      const source = state.roles.find(item => item.id === id)
      if (!source) return { state, role:null, error:'missing' }
      if (state.roles.length >= ROLE_LIMIT) return { state, role:null, error:'limit' }
      const profile = normalizeRoleProfile({ ...source, id:newRoleId(), name:cleanRoleText(name, 120) })
      if (!profile) return { state, role:null, error:'invalid' }
      return { state:{ ...state, roles:[...state.roles, profile] }, role:profile, error:'' }
    }

    function removeLocalRole(state, id) {
      const ref = `local:${id}`
      const bindings = normalizeRoleBindings(state.bindings)
      for (const slot of ['companion', 'mentor', 'examiner']) {
        if (bindings[`${slot}Ref`] === ref) bindings[`${slot}Ref`] = null
      }
      return { state:{ version:3, roles:state.roles.filter(item => item.id !== id), bindings } }
    }

    function importBoundWorkbenchRoles(state, workbench) {
      if (!Array.isArray(workbench) || workbench.length === 0) return { state, mapped:[] }
      const bindings = normalizeRoleBindings(state.bindings)
      const roles = [...state.roles]
      const imported = new Map()
      const mapped = []
      for (const slot of ['companion', 'mentor', 'examiner']) {
        const ref = bindings[`${slot}Ref`]
        if (!ref?.startsWith('workbench:')) continue
        const persona = workbench.find(item => item.id === ref.slice('workbench:'.length))
        if (!persona) continue
        let profile = imported.get(persona.id)
        if (!profile) {
          if (roles.length >= ROLE_LIMIT) continue
          profile = roleFromWorkbench(persona)
          if (!profile) continue
          roles.push(profile)
          imported.set(persona.id, profile)
        }
        const nextRef = `local:${profile.id}`
        bindings[`${slot}Ref`] = nextRef
        if (!mapped.some(item => item.from === ref && item.to === nextRef)) mapped.push({ from:ref, to:nextRef })
      }
      if (mapped.length === 0) return { state, mapped:[] }
      return { state:{ version:3, roles, bindings }, mapped }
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

    function encodeRoleRef(roleRef) {
      return encodeURIComponent(roleRef || 'neutral')
    }

    function roleThreadKey(courseId, role, sessionId = '', roleRef = null) {
      return role === 'companion'
        ? `dsh.study-buddy.companion.v2.${courseId}.${encodeRoleRef(roleRef)}`
        : `dsh.study-buddy.mentor.v2.${courseId}.${sessionId}.${encodeRoleRef(roleRef)}`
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

    function storageKeys() {
      const keys = []
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index)
        if (key) keys.push(key)
      }
      return keys
    }

    function mergeThreadStore(fromKey, toKey, limit) {
      if (!fromKey || !toKey || fromKey === toKey) return
      const raw = window.localStorage.getItem(fromKey)
      if (raw === null) return
      let from
      try { from = JSON.parse(raw) } catch { return }
      if (!Array.isArray(from)) return
      let existing = []
      try {
        const parsed = JSON.parse(window.localStorage.getItem(toKey) || '[]')
        if (Array.isArray(parsed)) existing = parsed
      } catch { /* overwrite a corrupt target with the legacy thread */ }
      try {
        window.localStorage.setItem(toKey, JSON.stringify([...from, ...existing].slice(-limit)))
        window.localStorage.removeItem(fromKey)
      } catch { /* keep the legacy thread if storage is full */ }
    }

    function migrateLegacyRoleThreads(bindings) {
      const refs = bindings ?? normalizeRoleBindings(null)
      for (const key of storageKeys()) {
        if (key.startsWith('dsh.study-buddy.companion.v1.')) {
          const courseId = key.slice('dsh.study-buddy.companion.v1.'.length)
          mergeThreadStore(key, roleThreadKey(courseId, 'companion', '', refs.companionRef), ROLE_THREAD_LIMIT)
        } else if (key.startsWith('dsh.study-buddy.mentor.v1.')) {
          const rest = key.slice('dsh.study-buddy.mentor.v1.'.length)
          const dot = rest.indexOf('.')
          if (dot > 0) mergeThreadStore(key, roleThreadKey(rest.slice(0, dot), 'mentor', rest.slice(dot + 1), refs.mentorRef), ROLE_THREAD_LIMIT)
        } else if (key.startsWith('dsh.study-buddy.rehearsal.v1.')) {
          const rest = key.slice('dsh.study-buddy.rehearsal.v1.'.length)
          const dot = rest.indexOf('.')
          if (dot > 0) mergeThreadStore(key, rehearsalThreadKey(rest.slice(0, dot), rest.slice(dot + 1), refs.examinerRef), LIMITS.maxRehearsalMessages)
        }
      }
    }

    function rekeyRoleThreads(oldRef, newRef) {
      if (!oldRef || !newRef || oldRef === newRef) return
      const oldTag = `.${encodeRoleRef(oldRef)}`
      const newTag = `.${encodeRoleRef(newRef)}`
      for (const key of storageKeys()) {
        const scoped = key.startsWith('dsh.study-buddy.companion.v2.')
          || key.startsWith('dsh.study-buddy.mentor.v2.') || key.startsWith('dsh.study-buddy.rehearsal.v2.')
        if (!scoped || !key.endsWith(oldTag)) continue
        const limit = key.startsWith('dsh.study-buddy.rehearsal.v2.') ? LIMITS.maxRehearsalMessages : ROLE_THREAD_LIMIT
        mergeThreadStore(key, `${key.slice(0, -oldTag.length)}${newTag}`, limit)
      }
    }

    function clearRoleLocalData(roleRef) {
      if (!roleRef) return
      const tag = `.${encodeRoleRef(roleRef)}`
      for (const key of storageKeys()) {
        if ((key.startsWith('dsh.study-buddy.companion.v2.') || key.startsWith('dsh.study-buddy.mentor.v2.')
          || key.startsWith('dsh.study-buddy.rehearsal.v2.')) && key.endsWith(tag)) {
          window.localStorage.removeItem(key)
          continue
        }
        if (key.startsWith(EXAMINER_VOICE_PREFIX) || key.startsWith(LEGACY_EXAMINER_VOICE_PREFIX)) {
          try {
            const cached = JSON.parse(window.localStorage.getItem(key) || 'null')
            if (cached?.personaId === roleRef) window.localStorage.removeItem(key)
          } catch { /* ignore malformed cache */ }
        }
      }
    }

    function clearCourseRolePrefs(courseId) {
      if (!courseId) return
      try {
        const remove = []
        for (let index = 0; index < window.localStorage.length; index += 1) {
          const key = window.localStorage.key(index)
          if (!key) continue
          if (key === `dsh.study-buddy.companion.v1.${courseId}` || key.startsWith(`dsh.study-buddy.companion.v2.${courseId}.`)
            || key.startsWith(`dsh.study-buddy.mentor.v1.${courseId}.`) || key.startsWith(`dsh.study-buddy.mentor.v2.${courseId}.`)
            || key.startsWith(`${EXAMINER_VOICE_PREFIX}${courseId}.`) || key.startsWith(`${LEGACY_EXAMINER_VOICE_PREFIX}${courseId}.`)) remove.push(key)
        }
        for (const key of remove) window.localStorage.removeItem(key)
      } catch { /* cleanup is best-effort */ }
    }

    function PersonaAvatar({ persona, name, size = 32 }) {
      const avatar = typeof persona?.avatar === 'string' ? persona.avatar : ''
      const [failedAvatar, setFailedAvatar] = useState(null)
      useEffect(() => { setFailedAvatar(null) }, [avatar])
      const label = Array.from((typeof name === 'string' ? name : typeof persona?.name === 'string' ? persona.name : '').trim())[0] || '·'
      if (avatar && failedAvatar !== avatar) return h('img', { className:'sb-roleAvatar', src:avatar, alt:'', width:size, height:size, draggable:false,
        style:{ width:size, height:size }, onError:() => setFailedAvatar(avatar) })
      return h('span', { className:'sb-roleAvatar sb-roleAvatarFallback', style:{ width:size, height:size, fontSize:Math.max(12, Math.round(size * .42)) }, 'aria-hidden':'true' }, label)
    }

    function rolePreviewLines(role, t) {
      const text = value => typeof value === 'string' ? value.trim() : ''
      const lines = []
      const userAddress = text(role?.userAddress)
      const selfAddress = text(role?.selfAddress)
      const addresses = []
      if (userAddress) addresses.push(t('role.previewAddress', { name:userAddress }))
      if (selfAddress) addresses.push(t('role.previewSelfAddress', { name:selfAddress }))
      lines.push({ key:'address', label:t('role.preview.address'), value:addresses.length ? addresses.join(t('role.previewJoin')) : t('role.previewAddressDefault') })
      const relationship = text(role?.relationship)
      if (relationship) lines.push({ key:'relationship', label:t('role.preview.relationship'), value:relationship })
      const personality = text(role?.personalitySurface)
      if (personality) lines.push({ key:'personality', label:t('role.preview.personality'), value:personality })
      lines.push({ key:'speech', label:t('role.preview.speech'), value:text(role?.speechStyle) || t('role.previewSpeech') })
      const catchphrases = text(role?.catchphrases)
      if (catchphrases) lines.push({ key:'catchphrases', label:t('role.preview.catchphrases'), value:catchphrases })
      return lines
    }

    function emptyRoleDraft() {
      return { id:'', name:'', avatar:'', userAddress:'', selfAddress:'', identity:'', relationship:'', personalitySurface:'', speechStyle:'', catchphrases:'' }
    }

    function roleDraftFrom(role) {
      const draft = emptyRoleDraft()
      for (const key of Object.keys(draft)) if (typeof role?.[key] === 'string') draft[key] = role[key]
      return draft
    }

    function RoleSettingsPanel({ roles, t, onClose }) {
      const { bindings, directory, profiles = [] } = roles
      const [view, setView] = useState('assign')
      const [slot, setSlot] = useState('')
      const [editing, setEditing] = useState(null)
      const [original, setOriginal] = useState(null)
      const [notice, setNotice] = useState('')
      const [nameError, setNameError] = useState('')
      const [busy, setBusy] = useState(false)
      const modalRef = useRef(null)
      const bodyRef = useRef(null)
      const titleRef = useRef(null)
      const nameInputRef = useRef(null)
      const slotMeta = {
        companion: { title:t('role.companionTitle'), desc:t('role.companionDesc'), neutral:t('role.companionOff') },
        mentor: { title:t('role.mentorTitle'), desc:t('role.mentorDesc'), neutral:t('role.mentorNeutral') },
        examiner: { title:t('role.examinerTitle'), desc:t('role.examinerDesc'), neutral:t('role.examinerNeutral') },
      }
      const current = { companion:roles.companion, mentor:roles.mentor, examiner:roles.examiner }
      const personas = directory.personas ?? []
      const unavailable = directory.status === 'error'
      const ready = directory.status === 'ready'
      const workbenchStatus = ready
        ? personas.length ? t('role.workbenchAvailable') : t('role.importEmpty')
        : unavailable ? t('role.importUnavailable') : t('role.importLoading')
      const dirty = view === 'edit' && JSON.stringify(editing) !== JSON.stringify(original ?? emptyRoleDraft())
      const optionLabel = persona => persona.origin ? `${persona.name} · ${persona.origin}` : persona.name

      function openWorkbench() {
        setNotice('')
        if (!roles.openWorkbench?.()) setNotice(t('role.workbenchOpenFailed'))
      }
      function back() {
        setNotice('')
        if (view === 'edit' && dirty && !window.confirm(t('role.leaveConfirm'))) return
        setNameError('')
        if (view === 'edit' || view === 'import') setView('library')
        else if (view === 'picker') setView('assign')
      }
      function close() {
        if (dirty && !window.confirm(t('role.leaveConfirm'))) return
        onClose()
      }
      useEffect(() => {
        const opener = document.activeElement
        return () => {
          if (!opener || typeof opener.focus !== 'function') return
          window.requestAnimationFrame(() => {
            if (opener.isConnected) opener.focus({ preventScroll:true })
          })
        }
      }, [])
      useEffect(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0
        if (view === 'edit') nameInputRef.current?.focus({ preventScroll:true })
        else titleRef.current?.focus({ preventScroll:true })
      }, [view])
      useEffect(() => {
        function handleKeydown(event) {
          if (event.key === 'Escape') {
            event.preventDefault()
            if (view === 'edit' || view === 'picker' || view === 'import') back()
            else close()
            return
          }
          if (event.key !== 'Tab' || !modalRef.current) return
          const elements = [...modalRef.current.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          )].filter(element => element.offsetParent !== null)
          if (elements.length === 0) {
            event.preventDefault()
            modalRef.current.focus()
            return
          }
          const first = elements[0]
          const last = elements[elements.length - 1]
          const active = document.activeElement
          const activeIndex = elements.indexOf(active)
          if (activeIndex === -1) {
            event.preventDefault()
            const target = event.shiftKey ? last : first
            target.focus()
          } else if (event.shiftKey && activeIndex === 0) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && activeIndex === elements.length - 1) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', handleKeydown, true)
        return () => document.removeEventListener('keydown', handleKeydown, true)
      }, [view, dirty])
      function newRole() {
        setEditing(emptyRoleDraft())
        setOriginal(null)
        setNotice('')
        setNameError('')
        setView('edit')
      }
      function editLocal(role) {
        const stored = profiles.find(item => `local:${item.id}` === (role?.ref ?? role?.id))
        if (!stored) { setNotice(t('role.unavailableOne')); return }
        setEditing(roleDraftFrom(stored))
        setOriginal(roleDraftFrom(stored))
        setNotice('')
        setNameError('')
        setView('edit')
      }
      function saveEdit() {
        if (busy) return
        if (!String(editing?.name ?? '').trim()) {
          setNameError(t('role.nameRequired'))
          window.requestAnimationFrame(() => {
            nameInputRef.current?.focus()
            nameInputRef.current?.scrollIntoView({ block:'center' })
          })
          return
        }
        setNameError('')
        const result = roles.saveRole(editing)
        if (!result?.ok) { setNotice(t(result?.error === 'limit' ? 'role.limitReached' : 'role.saveFailed')); return }
        setNotice(t('role.saved', { name:result.role.name }))
        setEditing(null)
        setOriginal(null)
        setView('library')
      }
      function copyRole(role) {
        const result = roles.duplicateRole(role.id, t('role.copyName', { name:role.name }))
        if (!result?.ok) { setNotice(t(result?.error === 'limit' ? 'role.limitReached' : 'role.duplicateFailed')); return }
        setNotice(t('role.duplicated', { name:result.role.name }))
      }
      function eraseRole(role) {
        const used = ['companion', 'mentor', 'examiner'].filter(key => bindings[`${key}Ref`] === `local:${role.id}`).map(key => t(`role.slot.${key}`))
        if (!window.confirm(t('role.deleteConfirm', { name:role.name, slots:used.length ? used.join(' · ') : t('role.notUsed') }))) return
        if (roles.deleteRole(role.id)) {
          setNotice(t('role.deleted', { name:role.name }))
          setView('library')
        } else setNotice(t('role.saveFailed'))
      }
      function choose(slotName, ref) {
        if (roles.setBinding(`${slotName}Ref`, ref)) setView('assign')
        else setNotice(t('role.saveFailed'))
      }
      function chooseMode(key, value) {
        if (!roles.setBinding(key, value)) setNotice(t('role.saveFailed'))
      }
      async function pickAvatar(event) {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setBusy(true)
        setNotice('')
        try {
          const avatar = await shrinkRoleAvatar(file)
          setEditing(currentDraft => ({ ...(currentDraft ?? emptyRoleDraft()), avatar }))
        } catch { setNotice(t('role.avatarInvalid')) }
        finally { setBusy(false) }
      }
      async function importPersona(persona) {
        if (busy) return
        setBusy(true)
        setNotice('')
        try {
          const result = await roles.importPersona(persona)
          if (result?.ok) setNotice(t('role.imported', { name:result.role.name }))
          else setNotice(t(result?.error === 'limit' ? 'role.limitReached' : 'role.importFailed'))
        } catch { setNotice(t('role.importFailed')) }
        finally { setBusy(false) }
      }

      const slotCard = name => {
        const role = current[name]
        const missing = Boolean(bindings[`${name}Ref`]) && !role
        const meta = slotMeta[name]
        const mode = name === 'companion'
          ? h('label', { className:'sb-field sb-roleMode' }, h('span', null, t('role.companionModeLabel')),
            h('select', { className:'sb-select', value:bindings.companionMode ?? 'companion', onChange:event => chooseMode('companionMode', event.target.value) },
              h('option', { value:'companion' }, t('role.companionMode.companion')),
              h('option', { value:'coach' }, t('role.companionMode.coach'))),
            h('p', { className:'sb-roleHint' }, bindings.companionMode === 'coach' ? t('role.companionModeNote.coach') : t('role.companionModeNote.companion')))
          : name === 'mentor'
            ? h('label', { className:'sb-field sb-roleMode' }, h('span', null, t('role.mentorContextLabel')),
              h('select', { className:'sb-select', value:bindings.mentorContext ?? 'frozen', onChange:event => chooseMode('mentorContext', event.target.value) },
                h('option', { value:'frozen' }, t('role.mentorContext.frozen')),
                h('option', { value:'chapter' }, t('role.mentorContext.chapter'))),
              h('p', { className:'sb-roleHint' }, bindings.mentorContext === 'chapter' ? t('role.mentorContextNote.chapter') : t('role.mentorContextNote.frozen')))
            : null
        return h('section', { key:name, className:'sb-roleSlotCard' },
          h('div', { className:'sb-roleSlotTop' },
            h(PersonaAvatar, { persona:role, name:meta.neutral, size:44 }),
            h('div', { className:'sb-roleSlotInfo' },
              h('span', { className:'sb-roleEyebrow' }, meta.title),
              h('h3', null, role?.name || meta.neutral),
              h('p', { className:'sb-small sb-muted' }, role ? (role.identity || role.speechStyle || meta.desc) : meta.desc))),
          missing ? h('p', { className:'sb-roleMissing' }, t('role.missingRole')) : null,
          h('p', { className:'sb-roleHint' }, role ? t('role.usingHint') : t('role.notUsingHint')),
          h('div', { className:'sb-roleSlotActions' },
            h(Btn, { small:true, onClick:() => { setSlot(name); setView('picker') } }, role ? t('role.change') : t('role.choose')),
            role?.ref?.startsWith('local:') ? h(Btn, { small:true, onClick:() => editLocal(role) }, t('role.edit')) : null),
          mode)
      }

      const tabNames = ['assign', 'library']
      const selectTab = name => {
        setNotice('')
        setView(name)
        window.requestAnimationFrame(() => document.getElementById(`sb-role-tab-${name}`)?.focus())
      }
      const tabs = h('div', { className:'sb-roleTabs', role:'tablist', 'aria-label':t('role.title'),
        onKeyDown:event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const currentIndex = tabNames.indexOf(view)
          const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabNames.length - 1
            : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabNames.length) % tabNames.length
          selectTab(tabNames[nextIndex])
        } },
        ...tabNames.map(name => h('button', { key:name, id:`sb-role-tab-${name}`, type:'button', role:'tab',
          'aria-selected':view === name, 'aria-controls':`sb-role-panel-${name}`, tabIndex:view === name ? 0 : -1,
          className:classNames('sb-roleTab', view === name && 'sb-roleTabActive'), onClick:() => selectTab(name) },
          t(name === 'assign' ? 'role.tabAssign' : 'role.tabLibrary'))))

      let body
      if (view === 'edit') {
        const field = (key, label, multiline, max) => h('label', { key, className:'sb-field sb-roleField' }, h('span', null, label),
          multiline
            ? h('textarea', { className:'sb-textarea', rows:2, maxLength:max, value:editing?.[key] ?? '', onChange:event => setEditing(draft => ({ ...(draft ?? emptyRoleDraft()), [key]:event.target.value })) })
            : h('input', { className:'sb-input', type:'text', maxLength:max, value:editing?.[key] ?? '', onChange:event => setEditing(draft => ({ ...(draft ?? emptyRoleDraft()), [key]:event.target.value })) }))
        body = h('div', { className:'sb-roleEditorView' },
          h('button', { type:'button', className:'sb-roleBack', onClick:back }, `← ${t('role.backLibrary')}`),
          h('div', { className:'sb-roleEditorIntro' },
            h('h3', null, editing?.id ? t('role.editTitle') : t('role.newTitle')),
            h('p', { className:'sb-roleHint' }, t('role.editHint'))),
          h('div', { className:'sb-roleEditor' },
            h('div', { className:'sb-roleForm' },
              h('div', { className:'sb-roleAvatarEdit' },
                h(PersonaAvatar, { persona:editing, name:editing?.name || '·', size:64 }),
                h('div', null,
                  h('strong', null, t('role.avatar')),
                  h('div', { className:'sb-row' },
                    h('label', { className:'sb-btn sb-btnSmall sb-roleAvatarPick', role:'button', tabIndex:busy ? -1 : 0,
                      onKeyDown:event => { if ((event.key === 'Enter' || event.key === ' ') && !busy) { event.preventDefault(); event.currentTarget.querySelector('input')?.click() } } }, busy ? t('role.avatarWorking') : t('role.avatarChoose'),
                      h('input', { type:'file', accept:'image/png,image/jpeg,image/webp,image/gif', disabled:busy, onChange:event => void pickAvatar(event), style:{ display:'none' } })),
                    editing?.avatar ? h(Btn, { small:true, onClick:() => setEditing(draft => ({ ...(draft ?? emptyRoleDraft()), avatar:'' })) }, t('role.avatarRemove')) : null))),
              h('label', { className:'sb-field sb-roleField sb-roleNameField' },
                h('span', { className:'sb-roleFieldLabel' }, t('role.field.name'), h('span', { className:'sb-roleRequired' }, t('role.required'))),
                h('input', { ref:nameInputRef, id:'sb-role-name', className:'sb-input', type:'text', maxLength:120, required:true,
                  'aria-required':'true', 'aria-invalid':nameError ? 'true' : 'false', 'aria-describedby':nameError ? 'sb-role-name-error' : undefined,
                  value:editing?.name ?? '', onChange:event => { setEditing(draft => ({ ...(draft ?? emptyRoleDraft()), name:event.target.value })); if (nameError) setNameError('') } }),
                nameError ? h('p', { id:'sb-role-name-error', className:'sb-roleFieldError', role:'alert' }, nameError) : null),
              field('speechStyle', t('role.field.speechStyle'), true, 600),
              field('identity', t('role.field.identity'), true, 320),
              h('div', { className:'sb-roleFieldGrid' },
                field('userAddress', t('role.field.userAddress'), false, 80),
                field('selfAddress', t('role.field.selfAddress'), false, 80),
                field('relationship', t('role.field.relationship'), false, 320),
                field('personalitySurface', t('role.field.personalitySurface'), false, 320),
                field('catchphrases', t('role.field.catchphrases'), false, 320))),
            h('aside', { className:'sb-rolePreview', 'aria-label':t('role.preview') },
              h('span', { className:'sb-roleEyebrow' }, t('role.preview')),
              h('div', { className:'sb-rolePreviewIdentity' }, h(PersonaAvatar, { persona:editing, name:editing?.name || '·', size:64 }),
                h('div', { className:'sb-rolePreviewIdentityText' },
                  h('h3', null, editing?.name?.trim() || t('role.unnamed')),
                  h('p', { className:'sb-small sb-muted' }, editing?.identity?.trim() || t('role.previewIdentity')))),
              h('dl', { className:'sb-rolePreviewList' }, rolePreviewLines(editing, t).map(line =>
                h('div', { key:line.key, className:'sb-rolePreviewRow' }, h('dt', null, line.label), h('dd', null, line.value)))),
              h('p', { className:'sb-roleHint sb-rolePreviewNote' }, t('role.previewNote')))))
      } else if (view === 'picker') {
        const role = current[slot]
        body = h('div', { className:'sb-rolePickerView' },
          h('button', { type:'button', className:'sb-roleBack', onClick:back }, `← ${t('role.backAssign')}`),
          h('h3', null, t('role.chooseFor', { slot:slotMeta[slot]?.title ?? '' })),
          h('p', { className:'sb-small sb-muted' }, t('role.chooseHint')),
          h('div', { className:'sb-rolePickerList' },
            h('button', { type:'button', className:classNames('sb-roleOption', !role && 'sb-roleOptionSelected'), onClick:() => choose(slot, null) },
              h(PersonaAvatar, { persona:null, name:'·', size:36 }),
              h('span', { className:'sb-roleOptionText' }, h('strong', null, slotMeta[slot]?.neutral ?? ''), h('span', { className:'sb-small sb-muted' }, t('role.neutralHint')))),
            profiles.map(item => {
              const ref = `local:${item.id}`
              return h('button', { key:item.id, type:'button', className:classNames('sb-roleOption', role?.ref === ref && 'sb-roleOptionSelected'), onClick:() => choose(slot, ref) },
                h(PersonaAvatar, { persona:item, size:36 }),
                h('span', { className:'sb-roleOptionText' }, h('strong', null, item.name), h('span', { className:'sb-small sb-muted' }, item.identity || item.speechStyle || t('role.noDescription'))))
            })))
      } else if (view === 'import') {
        body = h('div', { className:'sb-rolePickerView' },
          h('button', { type:'button', className:'sb-roleBack', onClick:back }, `← ${t('role.backLibrary')}`),
          h('h3', null, t('role.importTitle')),
          h('p', { className:'sb-small sb-muted' }, t('role.importHint')),
          h('div', { className:'sb-row' }, h(Btn, { small:true, variant:'primary', onClick:openWorkbench }, t('role.workbenchOpen'))),
          directory.status === 'loading' ? h(Spinner, { label:t('role.importLoading') }) : null,
          unavailable ? h('div', { className:'sb-roleNotice' }, h('p', null, t('role.importUnavailable'))) : null,
          ready && personas.length === 0 ? h('div', { className:'sb-roleNotice' }, h('p', null, t('role.importEmpty'))) : null,
          ready ? h('div', { className:'sb-rolePickerList' }, personas.map(persona => h('div', { key:persona.id, className:'sb-roleOption sb-roleImportOption' },
            h(PersonaAvatar, { persona, size:36 }),
            h('span', { className:'sb-roleOptionText' }, h('strong', null, optionLabel(persona)), h('span', { className:'sb-small sb-muted' }, persona.identity || persona.speechStyle || t('role.noDescription'))),
            h(Btn, { small:true, disabled:busy, onClick:() => void importPersona(persona) }, t('role.importCopy'))))) : null)
      } else if (view === 'library') {
        body = h('div', { className:'sb-roleLibraryView' },
          h('div', { className:'sb-roleLibraryBar' },
            h('div', null, h('h3', null, t('role.libraryTitle')), h('p', { className:'sb-small sb-muted' }, t('role.libraryLead'))),
            h(Btn, { small:true, variant:'primary', onClick:newRole }, t('role.new'))),
          profiles.length === 0
            ? h('div', { className:'sb-roleNotice' }, h('p', null, t('role.noRoles')), h('div', { className:'sb-row' }, h(Btn, { small:true, variant:'primary', onClick:newRole }, t('role.new'))))
            : h('div', { className:'sb-roleCards' }, profiles.map(role => h('article', { key:role.id, className:'sb-roleCard' },
              h('div', { className:'sb-roleCardHead' }, h(PersonaAvatar, { persona:role, size:44 }),
                h('div', { className:'sb-roleCardText' }, h('h3', null, role.name), h('p', { className:'sb-small sb-muted' }, role.identity || role.speechStyle || t('role.noDescription')))),
              h('div', { className:'sb-roleCardActions' },
                h(Btn, { small:true, onClick:() => editLocal({ ref:`local:${role.id}` }) }, t('role.edit')),
                h(Btn, { small:true, onClick:() => copyRole(role) }, t('role.duplicate')),
                h(Btn, { small:true, variant:'danger', onClick:() => eraseRole(role) }, t('role.delete')))))),
          h('div', { className:'sb-roleImportBox' },
            h('div', { className:'sb-roleImportCopy' },
              h('strong', null, t('role.workbenchTitle')),
              h('p', { className:'sb-small sb-muted' }, t('role.workbenchLead')),
              h('p', { className:'sb-roleHint' }, workbenchStatus)),
            h('div', { className:'sb-roleImportActions' },
              h(Btn, { small:true, variant:'primary', onClick:openWorkbench }, t('role.workbenchOpen')),
              h(Btn, { small:true, onClick:() => { void roles.refresh(); setNotice('') } }, t('role.refresh')),
              ready && personas.length ? h(Btn, { small:true, onClick:() => setView('import') }, t('role.importOpen')) : null)))
      } else {
        body = h('div', { className:'sb-roleAssignView' },
          h('div', { className:'sb-roleAssignBar' },
            h('p', { className:'sb-small sb-muted' }, t('role.assignLead')),
            h(Btn, { small:true, variant:'primary', onClick:newRole }, t('role.new'))),
          profiles.length === 0 ? h('p', { className:'sb-roleHint sb-roleEmptyHint' }, t('role.assignEmpty')) : null,
          h('div', { className:'sb-roleSlots' }, ['companion', 'mentor', 'examiner'].map(slotCard)))
      }

      const footer = view === 'edit'
        ? h('div', { className:'sb-roleFoot' },
          h('span', { className:'sb-small sb-muted' }, t('role.savedLocally')),
          h('div', { className:'sb-row' }, h(Btn, { small:true, onClick:back }, t('role.cancel')), h(Btn, { variant:'primary', disabled:busy, onClick:saveEdit }, t('role.save'))))
        : view === 'assign' || view === 'library'
          ? h('div', { className:'sb-roleFoot' },
            h('span', { className:'sb-small sb-muted' }, t('role.savedLocally')),
            h(Btn, { variant:'primary', onClick:close }, t('common.close')))
          : h('div', { className:'sb-roleFoot' },
            h('span', { className:'sb-small sb-muted' }, t('role.savedLocally')),
            h(Btn, { small:true, onClick:back }, t('role.back') ))

      const isTabView = view === 'assign' || view === 'library'
      return h('div', { className:'sb-roleOverlay', onMouseDown:event => { if (event.target === event.currentTarget) close() } },
        h('div', { className:'sb-roleModal sb-roleWorkshop', ref:modalRef, role:'dialog', 'aria-modal':'true',
          'aria-labelledby':'sb-role-title', 'aria-describedby':'sb-role-lead sb-role-boundary', tabIndex:-1 },
          h('header', { className:'sb-roleHead' },
            h('div', null, h('div', { className:'sb-kicker' }, t('role.kicker')), h('h2', { id:'sb-role-title', ref:titleRef, tabIndex:-1 }, t('role.title')),
              h('p', { id:'sb-role-lead', className:'sb-small sb-muted', style:{ margin:'5px 0 0' } }, t('role.lead'))),
            h('button', { type:'button', className:'sb-closeX', onClick:close, 'aria-label':t('common.close') }, '×')),
          h('div', { className:'sb-roleBody', ref:bodyRef,
            id:isTabView ? `sb-role-panel-${view}` : 'sb-role-workshop-body',
            role:isTabView ? 'tabpanel' : undefined, 'aria-labelledby':isTabView ? `sb-role-tab-${view}` : undefined },
            h('div', { id:'sb-role-boundary', className:'sb-roleBoundary' }, t('role.boundary')),
            isTabView ? tabs : null,
            body),
          notice ? h('div', { className:'sb-roleNoticeBar', role:'status' }, h('p', null, notice)) : null,
          footer))
    }

    function RoleIdentity({ persona, fallbackName, roleLabel, size = 28 }) {
      return h('div', { className:'sb-roleIdentity' },
        h(PersonaAvatar, { persona, name:fallbackName, size }),
        h('div', { style:{ minWidth:0 } }, h('span', { className:'sb-small sb-muted' }, roleLabel), h('strong', null, persona?.name || fallbackName)))
    }

    function CompanionDock({ course, nodeId, persona, mode = 'companion', t, onClose }) {
      const key = roleThreadKey(course.id, 'companion', '', persona?.id ?? null)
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
      const key = roleThreadKey(course.id, 'mentor', sessionId ?? 'none', persona?.id ?? null)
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
