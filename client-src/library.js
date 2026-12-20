    function LibraryView({ courses, t, language, onImport, onOpen, onDelete, onResetBuiltin, onArchive, builtinNotice, onDismissBuiltinNotice }) {
      if (courses.length === 0) {
        return h('div', { className:'sb-page' },
          builtinNotice ? h(Banner, { tone:'info', onClose:onDismissBuiltinNotice }, builtinNotice) : null,
          h('div', { className:'sb-empty' },
            h('div', { className:'sb-emptyInner' },
              h('div', { className:'sb-emptyArt' }, h(StudyGlyph, { size:36 })),
              h('h2', null, t('library.emptyTitle')),
              h('p', null, t('library.emptyBody')),
              h('div', { className:'sb-row sb-emptyActions' },
                h(Btn, { variant:'primary', onClick:onImport }, t('library.import')),
                h(Btn, { onClick:onArchive }, t('library.archive'))))))
      }
      const cards = courses.map(course => {
        const stats = course.stats
        const builtin = course.origin === 'builtin'
        const lastAttempt = course.mastery ? Object.values(course.mastery).map(item => item.lastAttemptAt).filter(Boolean).sort().at(-1) : null
        return h('article', { key:course.id, className:'sb-courseCard' },
          h('div', { className:'sb-courseTop' },
            h('div', { style:{ minWidth:0 } },
              h('div', { className:'sb-row', style:{ alignItems:'center', gap:'8px', flexWrap:'wrap' } },
                h('h2', { className:'sb-courseTitle', style:{ margin:0 } }, course.title),
                builtin ? h('span', { className:'sb-pill sb-builtinBadge' }, t('library.builtinBadge')) : null),
              h('div', { className:'sb-metaRow' },
                h('span', null, t('library.questions', { n:stats.totalQuestions })),
                builtin ? h('span', null, t('library.builtinFor', { version:course.updatedForVersion, revision:course.packRevision })) : null,
                h('span', null, lastAttempt ? h(RelativeTime, { value:lastAttempt, language }) : t('status.new')))),
            h('span', { className:'sb-pill' }, `${stats.masteredPercent}%`)),
          h('p', { className:'sb-courseDesc' }, course.description || course.goal || t('app.tagline')),
          h('div', null,
            h('div', { className:'sb-metaRow', style:{ marginBottom:'5px' } },
              h('span', null, t('library.mastered', { done:stats.mastered, total:stats.totalPoints })),
              h('span', { className:stats.due > 0 ? '' : 'sb-muted' }, stats.due > 0 ? t('library.due', { n:stats.due }) : t('library.noDue')),
              stats.retellDue > 0 ? h('span', null, t('library.retellDue', { n:stats.retellDue })) : null,
              stats.misconceptionsPending > 0 ? h('span', null, t('library.misconceptions', { n:stats.misconceptionsPending })) : null),
            h('div', { className:'sb-progressTrack', role:'progressbar', 'aria-valuemin':0, 'aria-valuemax':100, 'aria-valuenow':stats.masteredPercent },
              h('div', { className:'sb-progressFill', style:{ width:`${stats.masteredPercent}%` } }))),
          h('div', { className:'sb-cardActions' },
            h(Btn, { variant:'primary', onClick:() => onOpen(course.id) }, `${t('library.open')}`, h(ArrowIcon, { direction:'right' })),
            builtin
              ? h(Btn, { variant:'ghost', small:true, onClick:() => onResetBuiltin(course) }, t('library.resetProgress'))
              : h(Btn, { variant:'ghost', small:true, onClick:() => onDelete(course) }, t('common.delete'))))
      })
      return h('div', { className:'sb-page' },
        h('div', { className:'sb-library' },
          h('div', { className:'sb-hero' },
            h('div', null,
              h('p', { className:'sb-kicker' }, t('app.local')),
              h('h1', { className:'sb-title' }, t('library.title')),
              h('p', { className:'sb-subtitle' }, `${t('library.courseCount', { n:courses.length })} · ${t('app.tagline')}`)),
            h('div', { className:'sb-heroActions' },
              h(Btn, { onClick:onArchive }, t('library.archive')),
              h(Btn, { variant:'primary', onClick:onImport }, `＋ ${t('library.import')}`))),
          builtinNotice ? h(Banner, { tone:'info', onClose:onDismissBuiltinNotice }, builtinNotice) : null,
          h('div', { className:'sb-courseGrid' }, cards)))
    }

    function ImportFlow({ t, language, models, onBack, onSaved }) {
      const [sources, setSources] = useState([])
      const [pasteText, setPasteText] = useState('')
      const [title, setTitle] = useState('')
      const [goal, setGoal] = useState('')
      const [modelValue, setModelValue] = useState('')
      const [busyFiles, setBusyFiles] = useState(false)
      const [generating, setGenerating] = useState(false)
      const [stage, setStage] = useState('connecting')
      const [stageIndex, setStageIndex] = useState(null)
      const [draft, setDraft] = useState(null)
      const [keptNodes, setKeptNodes] = useState(new Set())
      const [error, setError] = useState(null)
      const [dragging, setDragging] = useState(false)
      const [saving, setSaving] = useState(false)
      const inputRef = useRef(null)
      const abortRef = useRef(null)
      const totalChars = sources.reduce((sum, source) => sum + source.chars, 0)
      const modelOptions = []
      for (const provider of models?.providers ?? []) {
        for (const model of provider.models ?? []) modelOptions.push({ value:`${provider.id}::${model.id}`, label:`${provider.name} / ${model.name}` })
      }
      const defaultLabel = models?.defaultSelection ? `${models.defaultSelection.provider} / ${models.defaultSelection.model}` : null
      const hasModel = Boolean(defaultLabel || modelOptions.length > 0)

      useEffect(() => () => abortRef.current?.abort(), [])

      function addSources(next) {
        setSources(current => {
          const combined = [...current, ...next]
          if (combined.length > LIMITS.maxSources) {
            setError(`${t('import.sources')}: ${LIMITS.maxSources}`)
            return current
          }
          if (combined.reduce((sum, item) => sum + item.chars, 0) > LIMITS.maxProjectChars) {
            setError(t('import.limit', { n:LIMITS.maxProjectChars.toLocaleString() }))
            return current
          }
          return combined
        })
      }

      async function readFiles(fileList) {
        const files = [...fileList]
        if (files.length === 0) return
        setError(null)
        setBusyFiles(true)
        const accepted = []
        try {
          for (const file of files) {
            if (file.size > LIMITS.maxFileBytes) {
              setError(`${file.name}: 100 MiB`)
              continue
            }
            try {
              const source = await studyApi.extract(file)
              accepted.push({ ...source, name:source.filename, localId:`${file.name}-${file.size}-${file.lastModified}` })
            } catch (err) {
              setError(t('import.readError', { message:err.message || err.code }))
            }
          }
          if (accepted.length > 0) addSources(accepted)
        } finally {
          setBusyFiles(false)
          if (inputRef.current) inputRef.current.value = ''
        }
      }

      function addPaste() {
        const text = pasteText.trim()
        if (!text) return
        setError(null)
        addSources([{ name:t('import.pastedName'), kind:'text', bytes:new Blob([text]).size, text, chars:text.length, localId:`paste-${Date.now()}` }])
        setPasteText('')
      }

      async function generate() {
        setError(null)
        if (sources.length === 0) { setError(t('import.needSources')); return }
        if (!hasModel) { setError(t('import.modelUnavailable')); return }
        setDraft(null)
        setGenerating(true)
        setStage('connecting')
        setStageIndex(null)
        abortRef.current = new AbortController()
        let [provider, model] = modelValue ? modelValue.split('::') : []
        if (!provider || !model) { provider = undefined; model = undefined }
        try {
          const result = await studyApi.generate({
            sources:sources.map(({ name, kind, bytes, text }) => ({ name, kind, bytes, text })),
            title, goal, language, model:provider ? { provider, model } : undefined,
          }, event => {
            if (event.type === 'progress') {
              setStage(event.stage || 'generating')
              setStageIndex(event.index ?? null)
            }
          }, abortRef.current.signal)
          setDraft(result.draft)
          setKeptNodes(new Set(result.draft.nodes.map(node => node.id)))
        } catch (err) {
          if (err.code !== 'ai-cancelled') setError(studyError(t, err))
        } finally {
          setGenerating(false)
          abortRef.current = null
        }
      }

      function cancelGenerate() {
        abortRef.current?.abort()
      }

      function toggleNode(id) {
        setKeptNodes(current => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      function toggleActivity(event, id) {
        event.stopPropagation()
        if (draft) toggleNode(id)
      }

      async function save() {
        if (!draft) return
        setError(null)
        const nodeIds = new Set(keptNodes)
        const nodes = draft.nodes.filter(node => nodeIds.has(node.id)).map(node => {
          let parentId = node.parentId
          while (parentId && !nodeIds.has(parentId)) parentId = draft.nodes.find(item => item.id === parentId)?.parentId ?? null
          return { ...node, parentId }
        })
        const questions = draft.questions.filter(question => nodeIds.has(question.nodeId))
        if (nodes.length === 0 || questions.length === 0) { setError(t('import.noNodes')); return }
        setSaving(true)
        try {
          const snapshot = await studyApi.createCourse({ ...draft, nodes, questions, cards:draft.cards.filter(card => nodeIds.has(card.nodeId)) })
          onSaved(snapshot, snapshot.createdCourseId)
        } catch (err) {
          setError(studyError(t, err))
        } finally {
          setSaving(false)
        }
      }

      function stageText() {
        const base = String(stage || 'generating').split(':')[0]
        const label = t(`stage.${base}`)
        return stageIndex ? `${label} ${stageIndex}` : label
      }

      const visibleNodes = draft ? draft.nodes.filter(node => draft.questions.some(question => question.nodeId === node.id) || draft.nodes.some(child => child.parentId === node.id)) : []
      const nodeRows = visibleNodes.map(node => {
        let depth = 0
        let parentId = node.parentId
        while (parentId) {
          depth += 1
          parentId = draft.nodes.find(item => item.id === parentId)?.parentId
        }
        const qCount = draft.questions.filter(question => question.nodeId === node.id).length
        return h('div', { key:node.id, className:'sb-previewNode', style:{ marginLeft:`${Math.min(depth, 4) * 18}px` } },
          h('label', null,
            h('input', { type:'checkbox', checked:keptNodes.has(node.id), onChange:() => toggleNode(node.id) }),
            h('div', { style:{ minWidth:0 } },
              h('strong', null, node.title),
              h('div', { className:'sb-small sb-muted' }, node.summary || '—'),
              h('div', { className:'sb-row', style:{ marginTop:'4px' } },
                qCount > 0 ? h('span', { className:'sb-pill' }, t('library.questions', { n:qCount })) : null,
                h('span', { className:'sb-small sb-muted' }, t('import.toggleNode'))))))
      })

      const sourceRows = sources.map((source, index) => h('div', { key:source.localId, className:'sb-sourceItem' },
        h('div', { style:{ minWidth:0 } },
          h('div', { className:'sb-sourceName' }, source.name),
          h('div', { className:'sb-small sb-muted' }, `${source.kind} · ${t('import.chars', { n:source.chars.toLocaleString() })}`)),
        h(Btn, { variant:'ghost', small:true, disabled:generating, onClick:() => setSources(items => items.filter((_, i) => i !== index)) }, t('common.remove'))))

      const sourcePanel = h('section', { key:'sources', className:'sb-panel sb-stack' },
        h('div', { className:'sb-row', style:{ justifyContent:'space-between' } },
          h('h3', { style:{ margin:0 } }, t('import.sources')),
          h('span', { className:'sb-small sb-muted' }, t('import.limit', { n:LIMITS.maxProjectChars.toLocaleString() }))),
        sources.length === 0 ? h('div', { className:'sb-small sb-muted' }, t('import.needSources')) : sourceRows)

      const modelSelect = modelOptions.length > 0 ? h('div', { className:'sb-field' },
        h('span', null, t('import.modelLabel')),
        h('select', { className:'sb-select', value:modelValue, onChange:event => setModelValue(event.target.value), disabled:generating },
          h('option', { value:'' }, defaultLabel ? `${t('import.followDefault')} · ${defaultLabel}` : t('import.followDefault')),
          modelOptions.map(option => h('option', { key:option.value, value:option.value }, option.label)))) : null

      const generateControls = generating
        ? h('div', { className:'sb-progressBox sb-stack' },
          h('div', { className:'sb-row', style:{ justifyContent:'space-between' } }, h(Spinner, { label:stageText() }), h('span', { className:'sb-small sb-muted' }, t('import.generating'))),
          h('div', { className:'sb-progressTrack' }, h('div', { className:'sb-progressFill', style:{ width:'36%' } })),
          h('div', { className:'sb-small sb-muted' }, t('import.building')),
          h('div', null, h(Btn, { onClick:cancelGenerate }, t('common.stop'))))
        : h('div', null, h(Btn, { variant:'primary', onClick:generate, disabled:generating || busyFiles || sources.length === 0 || !hasModel }, t('import.generate')))

      const settingsPanel = h('section', { key:'settings', className:'sb-panel sb-stack' },
        h('div', { className:'sb-field' },
          h('span', null, t('import.titleLabel')),
          h('input', { className:'sb-input', value:title, maxLength:200, placeholder:t('import.titlePlaceholder'), onChange:event => setTitle(event.target.value), disabled:generating })),
        h('div', { className:'sb-field' },
          h('span', null, t('import.goalLabel')),
          h('textarea', { className:'sb-textarea', style:{ minHeight:'68px' }, value:goal, maxLength:1000, placeholder:t('import.goalPlaceholder'), onChange:event => setGoal(event.target.value), disabled:generating })),
        modelSelect,
        hasModel ? null : h(Banner, { tone:'error' }, t('import.modelUnavailable')),
        generateControls)

      const uploadPanel = h('section', { key:'upload', className:'sb-panel sb-stack' },
        h('div', { className:'sb-banner' }, t('import.hint')),
        h('div', { className:classNames('sb-drop', dragging && 'sb-dropActive'),
          onDragOver:event => { event.preventDefault(); setDragging(true) },
          onDragLeave:() => setDragging(false),
          onDrop:event => { event.preventDefault(); setDragging(false); void readFiles(event.dataTransfer.files) } },
          h('div', null,
            h('strong', null, t('import.files')),
            h('div', { className:'sb-small sb-muted' }, t('import.drop')),
            h('div', { className:'sb-small sb-muted', style:{ marginTop:'4px' } }, t('import.formats'))),
          h('div', null,
            h('input', { ref:inputRef, type:'file', multiple:true, className:'sb-hidden', accept:'.md,.markdown,.txt,.csv,.json,.rtf,.xml,.html,.htm,.pdf,.docx,.pptx,.epub', onChange:event => void readFiles(event.target.files) }),
            h(Btn, { onClick:() => inputRef.current?.click(), disabled:busyFiles || generating }, busyFiles ? t('common.loading') : t('import.files')))),
        h('div', { className:'sb-field' },
          h('span', null, t('import.paste')),
          h('textarea', { className:'sb-textarea', value:pasteText, onChange:event => setPasteText(event.target.value), placeholder:t('import.pastePlaceholder'), disabled:generating })),
        h('div', { className:'sb-row' }, h(Btn, { onClick:addPaste, disabled:!pasteText.trim() || generating }, t('import.addPaste'))))

      const previewPanel = draft ? h('section', { key:'preview', className:'sb-panel sb-stack' },
        h('div', null,
          h('h2', { style:{ margin:'0 0 6px', fontSize:'22px' } }, draft.title || t('import.preview')),
          h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('import.previewHint'))),
        h('div', { className:'sb-row' },
          h('span', { className:'sb-pill' }, t('library.questions', { n:draft.questions.length })),
          h('span', { className:'sb-pill' }, `${draft.nodes.length} ${t('import.nodeTitle')}`),
          h('span', { className:'sb-pill' }, draft.language === 'en' ? 'English' : '简体中文')),
        h('div', { className:'sb-previewList' }, nodeRows),
        h('div', { className:'sb-row', style:{ justifyContent:'flex-end' } },
          h(Btn, { onClick:() => { setDraft(null); setError(null) }, disabled:saving }, t('import.retry')),
          h(Btn, { variant:'primary', onClick:save, disabled:saving || keptNodes.size === 0 }, saving ? t('import.saving') : t('import.saveCourse')))) : null

      const leftSections = []
      if (error) leftSections.push(h(Banner, { key:'error', tone:'error', onClose:() => setError(null) }, error))
      if (draft) leftSections.push(previewPanel)
      else leftSections.push(uploadPanel, sourcePanel, settingsPanel)

      const aside = h('aside', { className:'sb-stack' },
        h('div', { className:'sb-panel' },
          h('h3', null, t('app.name')),
          h('p', { className:'sb-muted', style:{ margin:0 } }, t('app.tagline')),
          h('p', { className:'sb-small sb-muted' }, t('app.local'))),
        h('div', { className:'sb-panel' },
          h('div', { className:'sb-kv' }, h('span', null, t('import.sources')), h('strong', null, sources.length)),
          h('div', { className:'sb-kv' }, h('span', null, t('import.totalChars')), h('strong', null, totalChars.toLocaleString())),
          h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('import.limit', { n:LIMITS.maxProjectChars.toLocaleString() }))))

      return h('div', { className:'sb-root' },
        h('header', { className:'sb-topbar' },
          h('div', { className:'sb-brand' },
            h(Btn, { variant:'ghost', iconOnly:true, onClick:onBack, 'aria-label':t('common.back') }, h(ArrowIcon, { direction:'left' })),
            h('div', { className:'sb-brandMark' }, h(StudyGlyph, { size:21 })),
            h('div', null,
              h('div', { className:'sb-brandName' }, t('import.title')),
              h('div', { className:'sb-brandTag' }, t('import.formats')))),
          h('div', { className:'sb-topbarActions' }, h('span', { className:'sb-pill' }, t('import.chars', { n:totalChars.toLocaleString() })))),
        h('main', { className:'sb-page' },
          h('div', { className:'sb-importGrid' },
            h('div', { className:'sb-stack', style:{ gap:'16px' } }, leftSections),
            aside)))
    }
