    function clamp(value, min, max) {
      return Math.min(max, Math.max(min, value))
    }

    function loadPaneWidths() {
      try {
        const raw = JSON.parse(window.localStorage.getItem('dsh.study-buddy.panes.v1') || 'null')
        if (raw && Number.isFinite(raw.left) && Number.isFinite(raw.right)) return { left:clamp(raw.left, 190, 520), right:clamp(raw.right, 240, 560) }
      } catch { /* defaults */ }
      return { left:286, right:334 }
    }

    function Workspace({ course, t, language, onBack, onSnapshot, onDelete, onResetBuiltin }) {
      const rootRef = useRef(null)
      const [width, setWidth] = useState(1400)
      const [tab, setTab] = useState('retell')
      const firstPoint = course.nodes.find(node => course.questions.some(question => question.nodeId === node.id && question.active)) || course.nodes[0]
      const [selectedNodeId, setSelectedNodeId] = useState(firstPoint?.id ?? null)
      const [selectedChunkId, setSelectedChunkId] = useState(firstPoint?.sourceIds?.[0] ?? course.chunks[0]?.id ?? null)
      const [widths, setWidths] = useState(loadPaneWidths)
      const [sourceOpen, setSourceOpen] = useState(false)
      const [mapOpen, setMapOpen] = useState(false)
      const [tutorOpen, setTutorOpen] = useState(false)
      const [tutorSeed, setTutorSeed] = useState(null)
      const [practiceRequest, setPracticeRequest] = useState(null)
      const nonceRef = useRef(0)
      const mode = width >= 1120 ? 'wide' : width >= 800 ? 'medium' : 'narrow'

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

      function selectNode(id) {
        setSelectedNodeId(id)
        const node = course.nodes.find(item => item.id === id)
        if (node?.sourceIds?.[0]) setSelectedChunkId(node.sourceIds[0])
        if (mode === 'narrow') setMapOpen(false)
      }

      function cite(chunkId) {
        setSelectedChunkId(chunkId)
        if (mode !== 'wide') setSourceOpen(true)
        else setTab('learn')
      }

      function openTutor(text, nodeId) {
        if (nodeId) setSelectedNodeId(nodeId)
        setTutorSeed({ text:text || '', nonce:++nonceRef.current })
        setTutorOpen(true)
      }

      function startQuiz(modeName, nodeId) {
        setSelectedNodeId(nodeId)
        setPracticeRequest({ mode:modeName, nodeId, nonce:++nonceRef.current })
        setTab('practice')
        setMapOpen(false)
      }

      function openNode(nodeId) {
        selectNode(nodeId)
        setTab('learn')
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
      const cardPane = h(CardPane, { course, nodeId:selectedNodeId, t, onSelect:selectNode, onCite:cite, onStartQuiz:startQuiz, onAsk:openTutor })
      const sourcePane = h(SourcePane, { course, selectedChunkId, onCite:cite, t })
      const tabDefs = [
        ['retell', t('tabs.retell'), course.stats.retellDue > 0 ? course.stats.retellDue : null],
        ['misconceptions', t('tabs.misconceptions'), course.stats.misconceptionsPending > 0 ? course.stats.misconceptionsPending : null],
        ['learn', t('tabs.learn'), null],
        ['practice', t('tabs.practice'), null],
        ['review', t('tabs.review'), course.stats.due],
        ['progress', t('tabs.progress'), `${course.stats.masteredPercent}%`],
      ]
      return h('div', { ref:rootRef, className:'sb-workspace' },
        h('div', { className:'sb-courseBar' },
          h('div', { className:'sb-courseBarMain' },
            h(Btn, { variant:'ghost', iconOnly:true, onClick:onBack, 'aria-label':t('common.back') }, h(ArrowIcon, { direction:'left' })),
            h('h1', { className:'sb-courseBarTitle', title:course.title }, course.title)),
          h('div', { className:'sb-topbarActions' },
            mode === 'narrow' && tab !== 'retell' && tab !== 'misconceptions' ? h(Btn, { small:true, onClick:() => setMapOpen(true), 'aria-expanded':mapOpen }, t('workspace.openMap')) : null,
            mode !== 'wide' && tab !== 'retell' && tab !== 'misconceptions' ? h(Btn, { small:true, onClick:() => setSourceOpen(true), 'aria-expanded':sourceOpen }, t('workspace.openSources')) : null,
            tab !== 'retell' && tab !== 'misconceptions' ? h(Btn, { small:true, variant:'primary', onClick:() => openTutor('', selectedNodeId) }, `✦ ${t('workspace.ask')}`) : null)),
        h('nav', { className:'sb-tabs', role:'tablist', 'aria-label':t('app.name') }, tabDefs.map(([id, label, extra]) =>
          h('button', { key:id, type:'button', role:'tab', 'aria-selected':tab === id, className:classNames('sb-tab', tab === id && 'active'), onClick:() => setTab(id) }, label, extra !== null && extra !== undefined ? h('span', { className:'sb-tabCount' }, String(extra)) : null))),
        h('div', { className:'sb-workspaceBody' },
          h('div', { style:{ display:tab === 'retell' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(RetellPane, { course, t, language, onSnapshot, onCite:cite, onOpenReference:openNode })),
          h('div', { style:{ display:tab === 'misconceptions' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(MisconceptionsPane, { course, t, language, onSnapshot, onCite:cite, onStarted:() => setTab('retell') })),
          h('div', { style:{ display:tab === 'learn' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h('div', { className:'sb-paneGrid', style:{ gridTemplateColumns:gridColumns } },
              mode !== 'narrow' ? h(React.Fragment, null, h('div', { className:'sb-pane sb-mapPane', style:{ padding:'14px 12px' } }, mapPane), h(Separator, { side:'left' })) : null,
              h('div', { className:'sb-pane sb-centerPane' }, cardPane),
              mode === 'wide' ? h(React.Fragment, null, h(Separator, { side:'right' }), h('div', { className:'sb-pane sb-sourcePane' }, sourcePane)) : null)),
          h('div', { style:{ display:tab === 'practice' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(PracticePane, { course, t, language, onSnapshot, request:practiceRequest, selectedNodeId, onCite:cite, onBackToLearn:() => setTab('learn'), onOpenNode:openNode })),
          h('div', { style:{ display:tab === 'review' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(ReviewPane, { course, t, onSnapshot, onOpenNode:openNode })),
          h('div', { style:{ display:tab === 'progress' ? 'flex' : 'none', flex:1, minHeight:0, minWidth:0, overflow:'hidden' } },
            h(ProgressPane, { course, t, language, onSnapshot, onOpenNode:openNode, onDelete, onResetBuiltin }))),
        mode !== 'wide' && sourceOpen ? h('div', { className:'sb-overlay' },
          h('div', { className:'sb-overlayPanel' },
            h('div', { className:'sb-drawerHead' }, h('strong', null, t('workspace.sources')), h('button', { type:'button', className:'sb-closeX', onClick:() => setSourceOpen(false), 'aria-label':t('common.close') }, '×')),
            h('div', { style:{ flex:1, minHeight:0, overflow:'auto', padding:'15px 17px' } }, h(SourcePane, { course, selectedChunkId, onCite:cite, t, onClose:null })))) : null,
        mode === 'narrow' && mapOpen ? h('div', { className:'sb-overlay' },
          h('div', { className:'sb-overlayPanel' },
            h('div', { className:'sb-drawerHead' }, h('strong', null, t('workspace.map')), h('button', { type:'button', className:'sb-closeX', onClick:() => setMapOpen(false), 'aria-label':t('common.close') }, '×')),
            h('div', { style:{ flex:1, minHeight:0, overflow:'auto', padding:'14px 14px' } }, mapPane))) : null,
        tutorOpen ? h(TutorDrawer, { course, nodeId:selectedNodeId, t, language, seed:tutorSeed, onCite:id => { cite(id); setTutorOpen(false) }, onClose:() => setTutorOpen(false) }) : null)
    }
