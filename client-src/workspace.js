    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value))
    }

    function paneModeForWidth(width) {
      return width >= 1120 ? 'wide' : width >= 800 ? 'medium' : 'narrow'
    }

    function retellLayoutForWidth(width) {
      return width >= 960 ? 'wide' : 'compact'
    }

    function loadPaneWidths() {
      try {
        const raw = JSON.parse(window.localStorage.getItem('dsh.study-buddy.panes.v1') || 'null')
        if (raw && Number.isFinite(raw.left) && Number.isFinite(raw.right)) return { left:clamp(raw.left, 190, 520), right:clamp(raw.right, 240, 560) }
      } catch { /* defaults */ }
      return { left:286, right:334 }
    }

    function Workspace({ course, t, language, onBack, onSnapshot, roles, onOpenRoles }) {
      const rootRef = useRef(null)
      const [width, setWidth] = useState(1400)
      const activeRound = (course.retellSessions ?? []).find(session => session.status === 'active') ?? null
      const mentorAvailable = !activeRound || activeRound.mode === 'targeted'
      const [tab, setTab] = useState(activeRound ? 'retell' : 'story')
      const firstPoint = course.nodes.find(node => course.questions.some(question => question.nodeId === node.id && question.active)) || course.nodes[0]
      const [selectedNodeId, setSelectedNodeId] = useState(storyLastNodeId(course) ?? firstPoint?.id ?? null)
      const [selectedChunkId, setSelectedChunkId] = useState(firstPoint?.sourceIds?.[0] ?? course.chunks[0]?.id ?? null)
      const [widths, setWidths] = useState(loadPaneWidths)
      const [sourceOpen, setSourceOpen] = useState(false)
      const [mapOpen, setMapOpen] = useState(false)
      const [practiceRequest, setPracticeRequest] = useState(null)
      const [companionOpen, setCompanionOpen] = useState(false)
      const [mentorOpen, setMentorOpen] = useState(false)
      const [storyBusy, setStoryBusy] = useState(false)
      const [storyError, setStoryError] = useState(null)
      const nonceRef = useRef(0)
      const mode = paneModeForWidth(width)

      useEffect(() => {
        if (!rootRef.current) return undefined
        const measure = () => { if (rootRef.current) setWidth(rootRef.current.getBoundingClientRect().width) }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(rootRef.current)
        return () => observer.disconnect()
      }, [])
      useEffect(() => {
        try { window.localStorage.setItem('dsh.study-buddy.panes.v1', JSON.stringify(widths)) } catch { /* private mode */ }
      }, [widths.left, widths.right])
      useEffect(() => {
        if (!course.nodes.some(node => node.id === selectedNodeId)) {
          const fallback = course.nodes[0]
          setSelectedNodeId(fallback?.id ?? null)
          setSelectedChunkId(fallback?.sourceIds?.[0] ?? course.chunks[0]?.id ?? null)
        }
      }, [course.id])
      useEffect(() => {
        if (tab !== 'story') setCompanionOpen(false)
      }, [tab])
      useEffect(() => {
        if (tab === 'story' && selectedNodeId && !activeRound) saveStoryPosition(course.id, selectedNodeId)
      }, [])
      useEffect(() => {
        if (!mentorAvailable) setMentorOpen(false)
      }, [activeRound?.id, activeRound?.mode])

      function selectNode(id, reading = false) {
        setSelectedNodeId(id)
        setStoryError(null)
        if ((reading || tab === 'story') && !activeRound) saveStoryPosition(course.id, id)
        const node = course.nodes.find(item => item.id === id)
        if (node?.sourceIds?.[0]) setSelectedChunkId(node.sourceIds[0])
        if (mode === 'narrow') setMapOpen(false)
      }

      function cite(chunkId) {
        setSelectedChunkId(chunkId)
        if (tab === 'story' || mode !== 'wide') setSourceOpen(true)
        else setTab('learn')
      }

      function goTab(next) {
        if (next === 'story' && selectedNodeId && !activeRound) saveStoryPosition(course.id, selectedNodeId)
        setTab(next)
        setMapOpen(false)
        setSourceOpen(false)
        setStoryError(null)
        if (next !== 'story') setCompanionOpen(false)
      }

      function openStoryNode(nodeId) {
        selectNode(nodeId, true)
        goTab('story')
      }

      async function startStoryRetell(nodeId) {
        setStoryBusy(true)
        setStoryError(null)
        try {
          const data = await studyApi.startRetell({ courseId:course.id, nodeId })
          onSnapshot(data)
          setSelectedNodeId(nodeId)
          saveStoryPosition(course.id, nodeId)
          setCompanionOpen(false)
          setSourceOpen(false)
          setTab('retell')
        } catch (err) {
          setStoryError(studyError(t, err))
        } finally { setStoryBusy(false) }
      }

      function startQuiz(modeName, nodeId) {
        setSelectedNodeId(nodeId)
        setPracticeRequest({ mode:modeName, nodeId, nonce:++nonceRef.current })
        goTab('practice')
        setMapOpen(false)
      }

      function openNode(nodeId) {
        selectNode(nodeId)
        goTab('learn')
        setSourceOpen(false)
        setMapOpen(false)
      }

      function beginDrag(side, event) {
        if (event.button !== 0) return
        event.preventDefault()
        const startX = event.clientX
        const start = widths[side]
        const move = (moveEvent) => {
          const delta = moveEvent.clientX - startX
          setWidths(current => side === 'left'
            ? { ...current, left:clamp(start + delta, 190, 520) }
            : { ...current, right:clamp(start - delta, 240, 560) })
        }
        const stop = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
          window.removeEventListener('pointercancel', stop)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
        window.addEventListener('pointercancel', stop)
      }

      function resizeByKey(side, event) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const direction = event.key === 'ArrowRight' ? 1 : -1
        setWidths(current => side === 'left'
          ? { ...current, left:clamp(current.left + direction * 16, 190, 520) }
          : { ...current, right:clamp(current.right - direction * 16, 240, 560) })
      }

      function Separator({ side }) {
        return h('div', { className:'sb-resizer', role:'separator', tabIndex:0, 'aria-orientation':'vertical', 'aria-label':side === 'left' ? t('workspace.map') : t('workspace.sources'), title:t('workspace.expand') + ' / ' + t('workspace.collapse'), onPointerDown:event => beginDrag(side, event), onKeyDown:event => resizeByKey(side, event) })
      }

      const gridColumns = mode === 'wide'
        ? `${widths.left}px 6px minmax(0,1fr) 6px ${widths.right}px`
        : mode === 'medium' ? `${widths.left}px 6px minmax(0,1fr)` : 'minmax(0,1fr)'
      const selectedNode = course.nodes.find(node => node.id === selectedNodeId)
      const mapPane = h(MapPane, { course, selectedNodeId, onSelect:selectNode, onChapterTest:nodeId => startQuiz('chapter', nodeId), t })
      const cardPane = h(CardPane, { course, nodeId:selectedNodeId, t, onSelect:selectNode, onCite:cite, onStartQuiz:startQuiz })
      const sourcePane = h(SourcePane, { course, selectedChunkId, onCite:cite, t })
      const tabDefs = [
        ['story', t('story.nav.story'), null],
        ['retell', t('story.nav.retell'), course.stats.retellDue > 0 ? course.stats.retellDue : null],
        ['misconceptions', t('story.nav.notes'), course.stats.misconceptionsPending > 0 ? course.stats.misconceptionsPending : null],
        ['journey', t('story.nav.journey'), null],
        ['learn', t('story.nav.map'), null],
        ['practice', t('story.nav.practice'), null],
        ['review', t('story.nav.review'), course.stats.due],
      ]
      return h('div', { ref:rootRef, className:'sb-workspace' },
        h('div', { className:'sb-courseBar' },
          h('div', { className:'sb-courseBarMain' },
            h(Btn, { variant:'ghost', iconOnly:true, onClick:onBack, 'aria-label':t('common.back') }, h(ArrowIcon, { direction:'left' })),
            h('h1', { className:'sb-courseBarTitle', title:course.title }, course.title)),
          h('div', { className:'sb-topbarActions' },
            roleButtonLabel(roles, t) ? h(Btn, { small:true, onClick:onOpenRoles }, roleButtonLabel(roles, t)) : null,
            mentorAvailable ? h(Btn, { small:true, onClick:() => { setMentorOpen(value => !value); setCompanionOpen(false) }, 'aria-expanded':mentorOpen }, t('story.mentorOpen')) : null,
            tab === 'learn' && mode === 'narrow' ? h(Btn, { small:true, onClick:() => setMapOpen(true), 'aria-expanded':mapOpen }, t('workspace.openMap')) : null,
            tab === 'learn' && mode !== 'wide' ? h(Btn, { small:true, onClick:() => setSourceOpen(true), 'aria-expanded':sourceOpen }, t('workspace.openSources')) : null)),
        h('nav', { className:'sb-tabs', role:'tablist', 'aria-label':t('app.name') }, tabDefs.map(([id, label, extra]) =>
          h('button', { key:id, type:'button', role:'tab', 'aria-selected':tab === id, className:classNames('sb-tab', tab === id && 'active', ['learn', 'practice', 'review'].includes(id) && 'sb-storyToolTab'), onClick:() => goTab(id) }, label, extra !== null && extra !== undefined ? h('span', { className:'sb-tabCount' }, String(extra)) : null))),
        h('div', { className:'sb-workspaceBody' },
          h('div', { style:{ display:tab === 'story' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(StoryReading, { course, nodeId:selectedNodeId, t, language, companion:roles?.companion ?? null, busy:storyBusy, error:storyError, onSelectNode:selectNode, onStartRetell:startStoryRetell, onCite:cite, onOpenCompanion:() => { setCompanionOpen(true); setMentorOpen(false) } })),
          h('div', { style:{ display:tab === 'journey' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(StoryJourney, { course, t, language, companion:roles?.companion ?? null, onOpenNode:openStoryNode, onGoTab:goTab })),
          h('div', { style:{ display:tab === 'retell' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(RetellPane, { course, t, language, onSnapshot, onCite:cite, onOpenReference:openNode, initialNodeId:selectedNodeId, examiner:roles?.examiner ?? null, layout:retellLayoutForWidth(width) })),
          h('div', { style:{ display:tab === 'misconceptions' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(MisconceptionsPane, { course, t, language, onSnapshot, onCite:cite, onStarted:() => goTab('retell') })),
          h('div', { style:{ display:tab === 'learn' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h('div', { className:'sb-paneGrid', style:{ gridTemplateColumns:gridColumns } },
              mode !== 'narrow' ? h(React.Fragment, null, h('div', { className:'sb-pane sb-mapPane', style:{ padding:'14px 12px' } }, mapPane), h(Separator, { side:'left' })) : null,
              h('div', { className:'sb-pane sb-centerPane' }, cardPane),
              mode === 'wide' ? h(React.Fragment, null, h(Separator, { side:'right' }), h('div', { className:'sb-pane sb-sourcePane' }, sourcePane)) : null)),
          h('div', { style:{ display:tab === 'practice' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(PracticePane, { course, t, language, onSnapshot, request:practiceRequest, selectedNodeId, onCite:cite, onBackToLearn:() => goTab('learn'), onOpenNode:openNode })),
          h('div', { style:{ display:tab === 'review' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(ReviewPane, { course, t, onSnapshot, onOpenNode:openNode }))),
        (mode !== 'wide' || tab === 'story') && sourceOpen ? h('div', { className:'sb-overlay' },
          h('div', { className:'sb-overlayPanel' },
            h('div', { className:'sb-drawerHead' }, h('strong', null, t('workspace.sources')), h('button', { type:'button', className:'sb-closeX', onClick:() => setSourceOpen(false), 'aria-label':t('common.close') }, '×')),
            h('div', { style:{ flex:1, minHeight:0, overflow:'auto', padding:'15px 17px' } }, h(SourcePane, { course, selectedChunkId, onCite:cite, t, onClose:null })))) : null,
        mode === 'narrow' && mapOpen ? h('div', { className:'sb-overlay' },
          h('div', { className:'sb-overlayPanel' },
            h('div', { className:'sb-drawerHead' }, h('strong', null, t('workspace.map')), h('button', { type:'button', className:'sb-closeX', onClick:() => setMapOpen(false), 'aria-label':t('common.close') }, '×')),
            h('div', { style:{ flex:1, minHeight:0, overflow:'auto', padding:'14px 14px' } }, mapPane))) : null,
        tab === 'story' && companionOpen && roles?.companion ? h(CompanionDock, { course, nodeId:selectedNodeId, persona:roles.companion, mode:roles?.bindings?.companionMode ?? 'companion', t, onClose:() => setCompanionOpen(false) }) : null,
        mentorOpen && mentorAvailable ? h(MentorDock, { course, persona:roles?.mentor ?? null, context:roles?.bindings?.mentorContext ?? 'frozen', t, language, onClose:() => setMentorOpen(false) }) : null)
    }
