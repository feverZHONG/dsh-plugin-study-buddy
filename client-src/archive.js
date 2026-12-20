    function archiveTime(value, language) {
      if (!value) return ''
      try { return new Date(value).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US', { dateStyle:'medium', timeStyle:'short' }) } catch { return value }
    }

    function ArchiveSummary({ value, t, language }) {
      const totals = value?.totals ?? {}
      return h('div', { className:'sb-archiveSummary' },
        h('div', { className:'sb-archiveStats' },
          h('span', { className:'sb-pill' }, t('archive.courseCount', { n:totals.courses ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.userBuiltin', { user:totals.userCourses ?? 0, builtin:totals.builtinCourses ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.points', { n:totals.points ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.questions', { n:totals.questions ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.answers', { n:totals.answers ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.retellAnswers', { n:totals.retellAnswers ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.pending', { n:totals.pendingMisconceptions ?? 0 })),
          h('span', { className:'sb-pill' }, t('archive.verified', { n:totals.verifiedMisconceptions ?? 0 }))),
        h('div', { className:'sb-archiveCourses' },
          (value?.courses ?? []).map(course => h('div', { key:course.id, className:'sb-archiveCourse' },
            h('div', { className:'sb-archiveCourseName' },
              h('strong', null, course.title),
              h('span', { className:`sb-pill${course.origin === 'builtin' ? ' sb-builtinBadge' : ''}` }, t(course.origin === 'builtin' ? 'library.builtinBadge' : 'archive.supportCourseLabel'))),
            h('div', { className:'sb-archiveCourseMeta' },
              t('archive.courseMeta', { questions:course.questions, answers:course.answers, retell:course.retellAnswers, pending:course.pendingMisconceptions, verified:course.verifiedMisconceptions }))))))
    }

    function ArchivePanel({ t, language, onClose, onSnapshot, onNotify }) {
      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState('')
      const [error, setError] = useState('')
      const [success, setSuccess] = useState('')
      const [exportedPath, setExportedPath] = useState('')
      const [preview, setPreview] = useState(null)
      const fileRef = useRef(null)

      async function refreshStatus() {
        try { setStatus(await studyApi.archiveStatus()) } catch (err) { setError(studyError(t, err)) }
      }
      useEffect(() => { void refreshStatus() }, [])
      useEffect(() => {
        function onKey(event) { if (event.key === 'Escape' && !busy) onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [busy, onClose])

      async function exportNow() {
        setBusy('export')
        setError('')
        setSuccess('')
        setExportedPath('')
        try {
          const file = await studyApi.archiveExportFile()
          const size = Math.max(0.1, file.bytes / 1024).toFixed(1)
          setExportedPath(file.path)
          setSuccess(t('archive.exported', { size }))
        } catch (err) { setError(studyError(t, err)) } finally { setBusy('') }
      }

      async function copyPath() {
        try {
          await navigator.clipboard.writeText(exportedPath)
          onNotify?.(t('archive.pathCopied'))
        } catch { setError(t('archive.copyFailed')) }
      }

      async function readFile(event) {
        const file = event.target?.files?.[0]
        if (event.target) event.target.value = ''
        if (!file) return
        setSuccess('')
        setError('')
        if (file.size > ARCHIVE_MAX_BYTES) { setPreview(null); setError(t('archive.error.tooLarge')); return }
        setBusy('preview')
        try {
          const text = await file.text()
          const data = await studyApi.archivePreview(text)
          setPreview({ ...data, fileName:file.name, bytes:file.size })
        } catch (err) {
          setPreview(null)
          setError(studyError(t, err))
        } finally { setBusy('') }
      }

      async function restoreNow() {
        if (!preview) return
        setBusy('restore')
        setError('')
        setSuccess('')
        try {
          const data = await studyApi.archiveRestore({ token:preview.token })
          onSnapshot?.(data)
          const restored = data.archiveRestore
          setPreview(null)
          const totals = restored.summary.totals
          setSuccess(`${t('archive.restored', { courses:totals.courses, answers:totals.answers, retell:totals.retellAnswers })} ${t('archive.restoredAt', { date:archiveTime(restored.restoredAt, language) })}`)
          await refreshStatus()
          onNotify?.(t('archive.restoredToast'))
        } catch (err) {
          setError(studyError(t, err))
          if (['archive-state-changed', 'archive-preview-invalid'].includes(err.code)) setPreview(null)
          await refreshStatus()
        } finally { setBusy('') }
      }

      async function undoNow() {
        setBusy('undo')
        setError('')
        setSuccess('')
        try {
          const latest = await studyApi.archiveStatus()
          const data = await studyApi.archiveUndo({ expectedStateFingerprint:latest.stateFingerprint })
          onSnapshot?.(data)
          setSuccess(t('archive.undone'))
          await refreshStatus()
          onNotify?.(t('archive.undoToast'))
        } catch (err) {
          setError(studyError(t, err))
          await refreshStatus()
        } finally { setBusy('') }
      }

      const undoAvailable = status?.undo?.available === true
      const undoUnavailable = status?.undo && !status.undo.available

      return h('div', { className:'sb-archiveOverlay', onMouseDown:event => { if (event.target === event.currentTarget && !busy) onClose() } },
        h('section', { className:'sb-archiveModal', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'sb-archive-title' },
          h('header', { className:'sb-archiveHead' },
            h('div', null,
              h('p', { className:'sb-kicker' }, t('app.local')),
              h('h2', { id:'sb-archive-title' }, t('archive.title')),
              h('p', { className:'sb-archiveSubtitle' }, t('archive.subtitle'))),
            h('button', { type:'button', className:'sb-closeX', onClick:onClose, disabled:!!busy, 'aria-label':t('common.close') }, '×')),
          h('div', { className:'sb-archiveBody' },
            h('div', { className:'sb-archiveNotice' },
              h('strong', null, t('archive.localOnly')),
              h('span', null, t('archive.privacy'))),
            error ? h(Banner, { tone:'error' }, error) : null,
            success ? h('div', { className:'sb-archiveSuccess', role:'status' },
              h('div', null, success),
              exportedPath ? h('div', { className:'sb-archivePathRow' },
                h('code', { className:'sb-archivePath' }, exportedPath),
                h(Btn, { small:true, onClick:copyPath }, t('archive.copyPath'))) : null) : null,
            h('div', { className:'sb-archiveGrid' },
              h('section', { className:'sb-archiveCard' },
                h('h3', null, t('archive.exportTitle')),
                h('p', null, t('archive.exportBody')),
                h('div', { className:'sb-archiveCardActions' },
                  h(Btn, { variant:'primary', onClick:exportNow, disabled:!!busy }, busy === 'export' ? t('archive.exporting') : t('archive.export'))),
                h('p', { className:'sb-small sb-muted sb-archiveFine' }, t('archive.exportContents'))),
              h('section', { className:'sb-archiveCard' },
                h('h3', null, t('archive.importTitle')),
                h('p', null, t('archive.importBody')),
                h('div', { className:'sb-archiveCardActions' },
                  h('input', { ref:fileRef, type:'file', accept:'.json,application/json', onChange:readFile, style:{ display:'none' }, tabIndex:-1, 'aria-hidden':'true' }),
                  h(Btn, { onClick:() => fileRef.current?.click(), disabled:!!busy }, busy === 'preview' ? t('archive.reading') : t('archive.chooseFile'))),
                h('p', { className:'sb-small sb-muted sb-archiveFine' }, t('archive.fileHint')))),
            preview ? h('section', { className:'sb-archivePreview', 'aria-label':t('archive.restoreTitle') },
              h('div', { className:'sb-archivePreviewHead' },
                h('div', null,
                  h('h3', null, t('archive.restoreTitle')),
                  h('p', { className:'sb-small sb-muted' }, `${preview.fileName} · ${Math.max(0.1, preview.bytes / 1024).toFixed(1)} KB · ${t('archive.createdBy', { version:preview.createdBy.version })} · ${t('archive.exportedAt', { date:archiveTime(preview.createdAt, language) })}`)),
                h('span', { className:'sb-pill' }, t('archive.checked'))),
              h('div', { className:'sb-archiveCompare' },
                h('div', { className:'sb-archiveSide' }, h('h4', null, t('archive.current')), h(ArchiveSummary, { value:preview.current, t, language })),
                h('div', { className:'sb-archiveSide sb-archiveIncoming' }, h('h4', null, t('archive.incoming')), h(ArchiveSummary, { value:preview.summary, t, language }))),
              h('p', { className:'sb-archiveWarning' }, t('archive.replaceHint')),
              ((preview.summary.totals.activePractice ?? 0) > 0 || (preview.summary.totals.activeRetell ?? 0) > 0)
                ? h('p', { className:'sb-warn' }, t('archive.activeWarning', { practice:preview.summary.totals.activePractice ?? 0, retell:preview.summary.totals.activeRetell ?? 0 })) : null,
              h('div', { className:'sb-archiveConfirmActions' },
                h(Btn, { onClick:() => setPreview(null), disabled:!!busy }, t('common.cancel')),
                h(Btn, { variant:'danger', onClick:restoreNow, disabled:!!busy }, busy === 'restore' ? t('archive.restoring') : t('archive.confirmRestore')))) : null,
            undoAvailable || undoUnavailable ? h('section', { className:'sb-archiveUndo' },
              h('div', null,
                h('h3', null, t('archive.undoTitle')),
                h('p', { className:'sb-small sb-muted' }, undoAvailable ? `${t('archive.undoHint')} ${archiveTime(status.undo.savedAt, language)}` : t('archive.undoUnavailable'))),
              undoAvailable ? h(Btn, { onClick:undoNow, disabled:!!busy }, busy === 'undo' ? t('archive.undoing') : t('archive.undo')) : null) : null),
          h('footer', { className:'sb-archiveFoot' },
            h('span', { className:'sb-small sb-muted' }, t('archive.closeHint')),
            h(Btn, { onClick:onClose, disabled:!!busy }, t('archive.backToLibrary')))))
    }
