    function storyNodes(course) {
      const nodes = Array.isArray(course?.nodes) ? course.nodes : []
      return nodes.slice().sort((a, b) => {
        const left = Number.isFinite(a.order) ? a.order : 0
        const right = Number.isFinite(b.order) ? b.order : 0
        return left - right
      })
    }

    const STORY_POSITION_PREFIX = 'dsh.study-buddy.story-position.v1.'
    const STORY_STEP_PREFIX = 'dsh.study-buddy.story-step.v1.'
    const STORY_LAST_COURSE_KEY = 'dsh.study-buddy.story-last-course.v1'
    const STORY_STEPS = ['read', 'retell', 'notes']

    function loadStoryPosition(courseId) {
      if (!courseId) return null
      try {
        const raw = JSON.parse(window.localStorage.getItem(`${STORY_POSITION_PREFIX}${courseId}`) || 'null')
        return typeof raw?.nodeId === 'string' && raw.nodeId ? raw.nodeId : null
      } catch { return null }
    }

    function saveStoryPosition(courseId, nodeId) {
      if (!courseId || !nodeId) return
      try { window.localStorage.setItem(`${STORY_POSITION_PREFIX}${courseId}`, JSON.stringify({ nodeId })) } catch { /* local bookmark is optional */ }
    }

    function savedStoryNodeId(course) {
      const saved = loadStoryPosition(course?.id)
      return saved && (course?.nodes ?? []).some(node => node.id === saved) ? saved : null
    }

    function loadLastStoryCourseId() {
      try {
        const id = window.localStorage.getItem(STORY_LAST_COURSE_KEY)
        return typeof id === 'string' && id ? id : null
      } catch { return null }
    }

    function markStoryCourseOpened(courseId) {
      if (!courseId) return
      try { window.localStorage.setItem(STORY_LAST_COURSE_KEY, courseId) } catch { /* optional UI preference */ }
    }

    function loadStoryStep(courseId) {
      try {
        const step = window.localStorage.getItem(`${STORY_STEP_PREFIX}${courseId}`)
        return STORY_STEPS.includes(step) ? step : 'read'
      } catch { return 'read' }
    }

    function saveStoryStep(courseId, step) {
      if (!courseId || !STORY_STEPS.includes(step)) return
      try { window.localStorage.setItem(`${STORY_STEP_PREFIX}${courseId}`, step) } catch { /* optional UI preference */ }
    }

    function clearCourseStoryPrefs(courseId) {
      if (!courseId) return
      try {
        window.localStorage.removeItem(`${STORY_POSITION_PREFIX}${courseId}`)
        window.localStorage.removeItem(`${STORY_STEP_PREFIX}${courseId}`)
        if (loadLastStoryCourseId() === courseId) window.localStorage.removeItem(STORY_LAST_COURSE_KEY)
      } catch { /* local UI preference cleanup is best-effort */ }
    }

    function storyLastNodeId(course) {
      const active = (course.retellSessions ?? []).find(session => session.status === 'active')
      if (active?.nodeId) return active.nodeId
      const saved = savedStoryNodeId(course)
      if (saved) return saved
      const attempts = (course.retellAttempts ?? []).filter(attempt => attempt.status === 'assessed').slice().sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      if (attempts.at(-1)?.nodeId) return attempts.at(-1).nodeId
      const nodes = course.nodes ?? []
      const point = nodes.find(node => !nodes.some(child => child.parentId === node.id)
        && (course.questions ?? []).some(question => question.nodeId === node.id && question.active))
      return point?.id ?? course.nodes?.[0]?.id ?? null
    }

    function storyCoverLetter(title) {
      const text = String(title ?? '').trim()
      return text ? text.slice(0, 1) : '书'
    }

    function StoryShelfCard({ course, t, language, onOpen, onDelete, onResetBuiltin, main = false, companion = null }) {
      const stats = course.stats ?? {}
      const builtin = course.origin === 'builtin'
      const active = (course.retellSessions ?? []).some(session => session.status === 'active')
      const resume = Boolean(savedStoryNodeId(course))
      const desc = course.description || course.goal || t('app.tagline')
      return h('article', { className:classNames('sb-storyBook', main && 'sb-storyBookMain') },
        h('div', { className:'sb-storyCover', 'aria-hidden':'true' },
          h('span', { className:'sb-storyCoverKicker' }, main ? t('story.currentBook') : t('story.book')),
          h('span', { className:'sb-storyCoverLetter' }, storyCoverLetter(course.title)),
          h('span', { className:'sb-storyCoverTitle' }, course.title),
          h('span', { className:'sb-storyCoverFoot' }, builtin ? t('library.builtinBadge') : t('story.personalBook'))),
        h('div', { className:'sb-storyBookBody' },
          h('div', { className:'sb-storyBookMeta' },
            h('span', null, t('story.chapterCount', { n:(course.nodes ?? []).length })),
            builtin ? h('span', null, t('library.builtinFor', { version:course.updatedForVersion, revision:course.packRevision })) : null,
            active ? h('span', { className:'sb-storyBadge' }, t('story.roundOpen')) : null),
          h('h2', { className:'sb-storyBookTitle' }, course.title),
          h('p', { className:'sb-storyBookDesc' }, desc),
          h('div', { className:'sb-storyBookStats' },
            h('span', null, t('story.practiced', { n:stats.retellPracticed ?? 0 })),
            h('span', null, t('story.due', { n:stats.retellDue ?? 0 })),
            h('span', null, t('story.pending', { n:stats.misconceptionsPending ?? 0 }))),
          companion ? h('div', { className:'sb-storyCompanion' },
            h(PersonaAvatar, { persona:companion, size:26 }), h('span', null, t('story.withCompanion', { name:companion.name }))) : null,
          h('div', { className:'sb-storyBookActions' },
            h(Btn, { variant:'primary', onClick:() => { markStoryCourseOpened(course.id); onOpen(course.id) } }, active ? t('story.continueRound') : (resume ? t('story.continueReading') : t('story.openBook')), h(ArrowIcon, { direction:'right' })),
            builtin ? h(Btn, { variant:'ghost', small:true, onClick:() => onResetBuiltin(course) }, t('library.resetProgress'))
              : h(Btn, { variant:'ghost', small:true, onClick:() => onDelete(course) }, t('common.delete')))))
    }

    function StoryLibraryView({ courses, t, language, onImport, onOpen, onDelete, onResetBuiltin, onArchive, builtinNotice, onDismissBuiltinNotice, roles, onOpenRoles }) {
      if (courses.length === 0) {
        return h('div', { className:'sb-page sb-storyShelf' },
          builtinNotice ? h(Banner, { tone:'info', onClose:onDismissBuiltinNotice }, builtinNotice) : null,
          h('div', { className:'sb-empty' },
            h('div', { className:'sb-emptyInner' },
              h('div', { className:'sb-emptyArt' }, h(StudyGlyph, { size:36 })),
              h('h2', null, t('story.emptyTitle')),
              h('p', null, t('story.emptyBody')),
              h('div', { className:'sb-row sb-emptyActions' },
                h(Btn, { variant:'primary', onClick:onImport }, t('library.import')),
                h(Btn, { onClick:onArchive }, t('library.archive')),
                h(Btn, { onClick:onOpenRoles }, t('role.open'))))))
      }
      const ordered = courses.slice().sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))
      const mainCourse = courses.find(course => course.id === loadLastStoryCourseId()) ?? ordered[0]
      const others = ordered.filter(course => course.id !== mainCourse.id)
      const companion = roles?.companion ?? null
      return h('div', { className:'sb-page sb-storyShelf' },
        h('div', { className:'sb-storyShelfInner' },
          h('header', { className:'sb-storyShelfHead' },
            h('div', null,
              h('p', { className:'sb-kicker' }, t('story.shelfKicker')),
              h('h1', { className:'sb-storyShelfTitle' }, t('story.shelfTitle')),
              h('p', { className:'sb-storyShelfLead' }, t('story.shelfLead'))),
            h('div', { className:'sb-storyShelfTools' },
              h(Btn, { small:true, onClick:onOpenRoles }, roleButtonLabel(roles, t)),
              h(Btn, { small:true, onClick:onArchive }, t('library.archive')),
              h(Btn, { small:true, variant:'primary', onClick:onImport }, `＋ ${t('library.import')}`))),
          builtinNotice ? h(Banner, { tone:'info', onClose:onDismissBuiltinNotice }, builtinNotice) : null,
          h(StoryShelfCard, { course:mainCourse, t, language, main:true, companion, onOpen, onDelete, onResetBuiltin }),
          h('p', { className:'sb-storyShelfFoot' }, t('story.shelfFoot')),
          others.length > 0 ? h('section', { className:'sb-storyOther' },
            h('h2', null, t('story.otherBooks')),
            h('div', { className:'sb-storyOtherGrid' }, others.map(course => h(StoryShelfCard, { key:course.id, course, t, language, companion:null, onOpen, onDelete, onResetBuiltin })))) : null))
    }

    function roleButtonLabel(roles, t) {
      const names = [roles?.companion?.name, roles?.mentor?.name].filter(Boolean)
      return names.length > 0 ? `${t('role.open')} · ${names.join(' / ')}` : t('role.open')
    }

    function StoryReading({ course, nodeId, onSelectNode, onStartRetell, onCite, onOpenCompanion, t, language, companion, busy, error }) {
      const nodes = storyNodes(course)
      const node = nodes.find(item => item.id === nodeId) ?? nodes[0]
      const index = node ? nodes.findIndex(item => item.id === node.id) : -1
      const [notesOpen, setNotesOpen] = useState(true)
      const rootRef = useRef(null)
      useEffect(() => {
        if (error && rootRef.current) rootRef.current.scrollTop = 0
      }, [error])
      const chunks = node ? (node.sourceIds ?? []).map(id => (course.chunks ?? []).find(chunk => chunk.id === id)).filter(Boolean) : []
      const canRetell = Boolean(node && !(course.nodes ?? []).some(child => child.parentId === node.id)
        && (course.questions ?? []).some(question => question.nodeId === node.id && question.active))
      return h('div', { ref:rootRef, className:'sb-storyReading' },
        h('header', { className:'sb-storyReadingHead' },
          h('div', null,
            h('p', { className:'sb-kicker' }, t('story.readingKicker')),
            h('h2', { className:'sb-storyReadingTitle' }, node?.title ?? t('workspace.untitled'))),
          h('div', { className:'sb-storyReadingTools' },
            h(Btn, { small:true, onClick:() => setNotesOpen(value => !value), 'aria-expanded':notesOpen }, notesOpen ? t('story.hideNotes') : t('story.showNotes')),
            companion ? h(Btn, { small:true, onClick:onOpenCompanion }, h(PersonaAvatar, { persona:companion, size:22 }), t('story.companionOpen', { name:companion.name })) : null)),
        error ? h(Banner, { tone:'error', onClose:null }, error) : null,
        !node ? h('p', { className:'sb-muted' }, t('workspace.choosePoint')) : h('div', { className:classNames('sb-storyReadingGrid', !notesOpen && 'notes-collapsed') },
          h('nav', { className:'sb-storySpine', 'aria-label':t('story.chapters') },
            h('p', { className:'sb-storySpineLabel' }, t('story.chapters')),
            nodes.map((item, i) => h('button', {
              key:item.id, type:'button', className:classNames('sb-storySpineItem', item.id === node.id && 'active'),
              onClick:() => onSelectNode(item.id), 'aria-current':item.id === node.id ? 'true' : undefined,
            }, h('span', { className:'sb-storySpineNo' }, String(i + 1).padStart(2, '0')), h('span', null, item.title)))),
          h('article', { className:'sb-storyPaper' },
            h('div', { className:'sb-storyPaperHead' },
              h('span', { className:'sb-storyPageNo' }, t('story.pageNo', { n:index + 1, total:nodes.length })),
              h('span', { className:'sb-small sb-muted' }, t('story.paperNote'))),
            h('h3', { className:'sb-storyPaperTitle' }, node.title),
            node.summary ? h('p', { className:'sb-storyPaperSummary' }, node.summary) : null,
            Array.isArray(node.explanation) && node.explanation.length > 0
              ? h('div', { className:'sb-storyBlocks' }, h(ExplanationBlocks, { blocks:node.explanation }))
              : h('p', { className:'sb-muted' }, t('story.noExplanation')),
            node.thinkPrompt ? h('div', { className:'sb-storyThink' }, h('strong', null, t('story.think')), h('p', null, node.thinkPrompt)) : null,
            h('div', { className:'sb-storyPaperFoot' },
              h('span', { className:'sb-small sb-muted' }, t('story.closeBookHint')),
              canRetell
                ? h(Btn, { variant:'primary', disabled:Boolean(busy), onClick:() => onStartRetell(node.id) }, busy ? t('story.starting') : t('story.closeBook'))
                : h('span', { className:'sb-small sb-muted' }, t('story.noRetellPoint')))),
          notesOpen ? h('aside', { className:'sb-storyNotes' },
            h('div', { className:'sb-storyNotesHead' }, h('span', { className:'sb-storyNotesGlyph', 'aria-hidden':'true' }, '※'), h('div', null, h('h3', null, t('story.notesTitle')), h('p', { className:'sb-small sb-muted' }, t('story.notesHint')))),
            Array.isArray(node.sourceIds) && node.sourceIds.length > 0 ? h('div', { className:'sb-storySourceIds' }, h(CitationButtons, { sourceIds:node.sourceIds, course, onCite, t })) : h('p', { className:'sb-small sb-muted' }, t('source.noRefs')),
            chunks.map(chunk => h('details', { key:chunk.id, className:'sb-storySource' },
              h('summary', null, `[${chunk.id}]`),
              h('p', null, chunk.text))),
            h('p', { className:'sb-storyNotesPrivacy' }, t('story.notesPrivacy'))) : null))
    }

    function StoryJourney({ course, t, language, onOpenNode, onGoTab, companion }) {
      const [step, setStep] = useState(() => loadStoryStep(course.id))
      const nodes = (course.nodes ?? []).filter(node => (course.questions ?? []).some(question => question.nodeId === node.id))
      const schedules = course.retellSchedules ?? {}
      const now = Date.now()
      const attempts = course.retellAttempts ?? []
      const assessed = attempts.filter(attempt => attempt.status === 'assessed')
      const sessionsById = new Map((course.retellSessions ?? []).map(session => [session.id, session]))
      const completed = (course.retellSessions ?? []).filter(session => session.status === 'completed').length
      const statusFor = node => {
        const due = schedules[node.id]?.due ? Date.parse(schedules[node.id].due) : NaN
        if (Number.isFinite(due) && due <= now) return { key:'due', label:t('story.status.due') }
        const nodeAttempts = assessed.filter(attempt => attempt.nodeId === node.id)
        if (nodeAttempts.some(attempt => sessionsById.get(attempt.sessionId)?.mode !== 'targeted')) return { key:'done', label:t('story.status.retold') }
        if (nodeAttempts.length > 0) return { key:'practiced', label:t('story.status.practiced') }
        return { key:'new', label:t('story.status.new') }
      }
      const steps = [['read', 'story.step.read'], ['retell', 'story.step.retell'], ['notes', 'story.step.notes']]
      return h('div', { className:'sb-storyJourney' },
        h('header', { className:'sb-storyJourneyHead' },
          h('div', null, h('p', { className:'sb-kicker' }, t('story.journeyKicker')), h('h2', null, t('story.journeyTitle')), h('p', { className:'sb-muted' }, t('story.journeyLead'))),
          companion ? h('div', { className:'sb-storyCompanion' }, h(PersonaAvatar, { persona:companion, size:26 }), h('span', null, t('story.withCompanion', { name:companion.name }))) : null),
        h('div', { className:'sb-storyJourneyGrid' },
          h('section', { className:'sb-storyJourneyMain' },
            h('div', { className:'sb-storyJourneyStats' },
              h('span', null, t('story.journeyPracticed', { n:course.stats?.retellPracticed ?? 0 })),
              h('span', null, t('story.journeyCompleted', { n:completed })),
              h('span', null, t('story.due', { n:course.stats?.retellDue ?? 0 }))),
            h('h3', null, t('story.chapterTrail')),
            h('div', { className:'sb-storyTrail' }, nodes.length === 0 ? h('p', { className:'sb-muted' }, t('retell.empty')) :
              nodes.map((node, i) => { const state = statusFor(node); return h('button', { key:node.id, type:'button', className:'sb-storyTrailItem', onClick:() => onOpenNode(node.id) },
                h('span', { className:classNames('sb-storyTrailDot', state.key) }, String(i + 1)),
                h('span', { className:'sb-storyTrailCopy' }, h('strong', null, node.title), h('span', null, state.label)),
                h(ArrowIcon, { direction:'right' })) })),
            h('div', { className:'sb-storyToday' },
              h('strong', null, t('story.todayTitle')),
              h('p', { className:'sb-small sb-muted' }, t('story.todayHint')),
              h('div', { className:'sb-row' }, steps.map(([id, key]) => h('button', { key:id, type:'button', className:classNames('sb-storyChip', step === id && 'active'), 'aria-pressed':step === id, onClick:() => { setStep(id); saveStoryStep(course.id, id) } }, t(key))))),
            h('div', { className:'sb-storyJourneyActions' }, h(Btn, { small:true, onClick:() => onGoTab('practice') }, t('story.goPractice')), h(Btn, { small:true, onClick:() => onGoTab('review') }, t('story.goReview')), h(Btn, { small:true, onClick:() => onGoTab('misconceptions') }, t('story.goMisconceptions')))),
          h('aside', { className:'sb-storyEvidenceCard' },
            h('p', { className:'sb-kicker' }, t('story.evidenceKicker')),
            h('h3', null, t('story.evidenceTitle')),
            h('p', { className:'sb-storyEvidenceStat' }, t('story.evidencePending', { n:course.stats?.misconceptionsPending ?? 0 })),
            h('p', { className:'sb-small sb-muted' }, t('story.evidenceNote')),
            h('div', { className:'sb-storyQuest' },
              h('strong', null, t('story.sideTitle')),
              h('p', { className:'sb-small sb-muted' }, t('story.sideHint')),
              h('button', { type:'button', className:'sb-storyQuestCard', onClick:() => onGoTab('practice') }, h('span', { className:'sb-storyBadge' }, t('story.sideBadge')), h('strong', null, t('story.questPractice')), h('span', null, t('story.questPracticeHint'))),
              h('button', { type:'button', className:'sb-storyQuestCard', onClick:() => onGoTab('review') }, h('span', { className:'sb-storyBadge' }, t('story.sideBadge')), h('strong', null, t('story.questReview')), h('span', null, t('story.questReviewHint'))),
              h('button', { type:'button', className:'sb-storyQuestCard', onClick:() => onGoTab('misconceptions') }, h('span', { className:'sb-storyBadge' }, t('story.sideBadge')), h('strong', null, t('story.questRepair')), h('span', null, t('story.questRepairHint')))))))
    }
