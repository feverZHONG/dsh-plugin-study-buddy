    function StudyBuddyPage(props) {
      const localeState = useSyncExternalStore(props.subscribeLocale, props.getLocaleSnapshot, props.getLocaleSnapshot)
      const language = languageOf(localeState)
      const t = makeT(language)
      const [snapshot, setSnapshot] = useState(null)
      const [models, setModels] = useState(null)
      const [loading, setLoading] = useState(true)
      const [fatal, setFatal] = useState(null)
      const [importing, setImporting] = useState(false)
      const [archiveOpen, setArchiveOpen] = useState(false)
      const [activeCourseId, setActiveCourseId] = useState(null)
      const [toast, setToast] = useState('')
      const [builtinNotice, setBuiltinNotice] = useState('')
      const [rolesOpen, setRolesOpen] = useState(false)
      const [roleBindings, setRoleBindings] = useState(loadRoleBindings)
      const [personaDirectory, setPersonaDirectory] = useState({ status:'loading', reason:'', personas:[] })
      const toastTimer = useRef(null)
      const syncedLanguageRef = useRef(null)

      async function refreshPersonas() {
        setPersonaDirectory(current => ({ ...current, status:current.personas.length > 0 ? 'ready' : 'loading' }))
        const result = await loadPersonaDirectory()
        setPersonaDirectory(result.available
          ? { status:'ready', reason:'', personas:result.personas }
          : { status:'error', reason:result.reason, personas:[] })
      }

      function setRoleBinding(slot, value) {
        const next = { ...roleBindings, [slot]:value }
        setRoleBindings(next)
        saveRoleBindings(next)
      }

      function notify(text) {
        setToast(text)
        if (toastTimer.current) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(''), 2600)
      }
      function builtinSyncNotice(sync, courses) {
        if (sync?.action === 'updated') {
          const course = courses?.find(item => item.origin === 'builtin' && item.packId === sync.packId)
          return t('library.builtinUpdated', { version:sync.packRevision, summary:course?.changeSummary ?? '' })
        }
        if (sync?.action === 'deferred') return t('library.builtinDeferred')
        if (sync?.action === 'error') return t('library.builtinError')
        return ''
      }
      useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])

      async function loadAll() {
        setLoading(true)
        setFatal(null)
        try {
          const data = await studyApi.syncBuiltin(language)
          setSnapshot(data)
          syncedLanguageRef.current = language
          const notice = builtinSyncNotice(data.builtinSync, data.courses)
          if (notice) setBuiltinNotice(notice)
        } catch (err) {
          setFatal(studyError(t, err))
        } finally { setLoading(false) }
        try { setModels(await studyApi.models()) } catch { setModels({ providers:[], defaultSelection:null }) }
      }

      useEffect(() => { void loadAll() }, [])
      useEffect(() => { void refreshPersonas() }, [])
      useEffect(() => {
        if (loading || syncedLanguageRef.current === null || syncedLanguageRef.current === language) return
        let alive = true
        syncedLanguageRef.current = language
        void studyApi.syncBuiltin(language).then(data => {
          if (!alive) return
          accept(data)
          const notice = builtinSyncNotice(data.builtinSync, data.courses)
          if (notice) setBuiltinNotice(notice)
        }).catch(err => { if (alive) notify(studyError(t, err)) })
        return () => { alive = false }
      }, [language, loading])

      function accept(data) {
        if (!data || !Array.isArray(data.courses)) return
        setSnapshot(previous => ({ ...(previous ?? {}), ...data }))
      }

      async function deleteCourse(course, confirmed = false) {
        if (course.origin === 'builtin') return
        if (!confirmed && !window.confirm(t('library.deleteConfirm', { title:course.title }))) return
        try {
          const data = await studyApi.deleteCourse({ courseId:course.id, expectedRevision:course.revision })
          accept(data)
          clearCourseStoryPrefs(course.id)
          clearCourseRolePrefs(course.id)
          clearCourseRehearsalPrefs(course.id)
          if (activeCourseId === course.id) setActiveCourseId(null)
          notify(t('toast.deleted'))
        } catch (err) {
          notify(studyError(t, err))
          if (err.code === 'conflict') { try { accept(await studyApi.state()) } catch { /* keep old view */ } }
        }
      }

      async function resetBuiltin(course, confirmed = false) {
        if (!confirmed && !window.confirm(t('library.builtinResetConfirm', { title:course.title }))) return
        try {
          const data = await studyApi.resetBuiltin({ courseId:course.id, expectedRevision:course.revision })
          accept(data)
          clearCourseStoryPrefs(course.id)
          clearCourseRolePrefs(course.id)
          clearCourseRehearsalPrefs(course.id)
          notify(t('toast.builtinReset'))
        } catch (err) {
          notify(studyError(t, err))
          if (err.code === 'conflict') { try { accept(await studyApi.state()) } catch { /* keep old view */ } }
        }
      }

      const courses = snapshot?.courses ?? []
      const activeCourse = activeCourseId ? courses.find(course => course.id === activeCourseId) : null
      const roles = {
        bindings:roleBindings,
        directory:personaDirectory,
        companion:findRolePersona(personaDirectory.personas, roleBindings.companionId),
        mentor:findRolePersona(personaDirectory.personas, roleBindings.mentorId),
        examiner:findRolePersona(personaDirectory.personas, roleBindings.examinerId),
        setBinding:setRoleBinding,
        refresh:refreshPersonas,
      }
      let content
      if (loading) {
        content = h('div', { className:'sb-root' }, h('div', { className:'sb-loading' }, h('span', { className:'sb-spinner', 'aria-hidden':'true' }), t('common.loading')))
      } else if (fatal) {
        content = h('div', { className:'sb-root' },
          h('div', { className:'sb-empty' }, h('div', { className:'sb-emptyInner' },
            h('div', { className:'sb-emptyArt' }, h(StudyGlyph, { size:36 })),
            h('h2', null, t('common.error')),
            h('p', { role:'alert' }, fatal),
            h(Btn, { variant:'primary', onClick:loadAll }, t('common.retry')))))
      } else if (importing) {
        content = h(ImportFlow, { t, language, models, onBack:() => setImporting(false), onSaved:(data, createdCourseId) => { accept(data); markStoryCourseOpened(createdCourseId); setImporting(false); setActiveCourseId(createdCourseId); notify(t('toast.savedCourse')) } })
      } else if (activeCourse) {
        content = h('div', { className:'sb-root' },
          h(Workspace, { course:activeCourse, t, language, roles, onOpenRoles:() => { setRolesOpen(true); void refreshPersonas() }, onBack:() => { setActiveCourseId(null); void studyApi.state().then(accept).catch(() => {}) }, onSnapshot:accept }))
      } else {
        content = h('div', { className:'sb-root' },
          h('header', { className:'sb-topbar' },
            h('div', { className:'sb-brand' },
              h('div', { className:'sb-brandMark' }, h(StudyGlyph, { size:21 })),
              h('div', null, h('div', { className:'sb-brandName' }, t('app.name')), h('div', { className:'sb-brandTag' }, t('app.tagline')))),
            h('div', { className:'sb-topbarActions' }, h('span', { className:'sb-pill' }, t('app.local')))),
          h(StoryLibraryView, { courses, t, language, roles, onOpenRoles:() => { setRolesOpen(true); void refreshPersonas() }, onImport:() => setImporting(true), onOpen:id => setActiveCourseId(id), onDelete:course => void deleteCourse(course), onResetBuiltin:course => void resetBuiltin(course), onArchive:() => setArchiveOpen(true), builtinNotice, onDismissBuiltinNotice:() => setBuiltinNotice('') }))
      }
      return h('div', { className:'sb-host' },
        h('style', null, CSS + '\n' + STORY_CSS),
        content,
        archiveOpen ? h(ArchivePanel, { t, language, onClose:() => setArchiveOpen(false), onSnapshot:accept, onNotify:notify }) : null,
        rolesOpen ? h(RoleSettingsPanel, { roles, t, onClose:() => setRolesOpen(false) }) : null,
        toast ? h('div', { className:'sb-toast', role:'status', 'aria-live':'polite' }, toast) : null)
    }
