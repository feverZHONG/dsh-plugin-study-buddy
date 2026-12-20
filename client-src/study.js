    function childNodes(course, parentId) {
      return course.nodes.filter(node => node.parentId === parentId).sort((a, b) => a.order - b.order)
    }

    function nodeDescendants(course, nodeId) {
      const result = new Set([nodeId])
      let changed = true
      while (changed) {
        changed = false
        for (const node of course.nodes) {
          if (node.parentId !== null && result.has(node.parentId) && !result.has(node.id)) { result.add(node.id); changed = true }
        }
      }
      return result
    }

    function nodePath(course, node) {
      const path = []
      let cursor = node
      let guard = 0
      while (cursor && guard < 20) { path.unshift(cursor.title); cursor = course.nodes.find(item => item.id === cursor.parentId); guard += 1 }
      return path.join(' / ')
    }

    function MasteryLegend({ stats, t }) {
      return h('div', { className:'sb-row', style:{ gap:'6px' } }, ['new', 'practicing', 'weak', 'mastered'].map(status =>
        h('span', { key:status, className:'sb-pill', title:t(`status.${status}`) }, h('span', { className:classNames('sb-dot', status), 'aria-hidden':'true' }), `${t(`status.${status}`)} ${stats[status]}`)))
    }

    function MapPane({ course, selectedNodeId, onSelect, onChapterTest, t }) {
      const [mode, setMode] = useState('map')
      const [collapsed, setCollapsed] = useState(new Set())
      const [zoom, setZoom] = useState(1)
      const roots = childNodes(course, null)
      const allCollapsible = new Set(course.nodes.filter(node => course.nodes.some(child => child.parentId === node.id)).map(node => node.id))
      function toggle(id) {
        setCollapsed(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
      }
      function renderNode(node) {
        const children = childNodes(course, node.id)
        const isCollapsed = collapsed.has(node.id)
        const status = course.statuses[node.id] || 'new'
        const caret = children.length > 0
          ? h('button', { type:'button', className:'sb-treeCaret', onClick:() => toggle(node.id), 'aria-label':t(isCollapsed ? 'workspace.expand' : 'workspace.collapse'), 'aria-expanded':!isCollapsed }, isCollapsed ? '▸' : '▾')
          : h('span', { style:{ width:'18px', flex:'none' } })
        const label = h('span', { className:'sb-treeText' },
          h('span', null, node.title),
          children.length === 0 ? null : h('span', { className:'sb-treeSub' }, `${children.length} · ${t(`status.${status}`)}`))
        const row = h('div', { className:'sb-treeRow' },
          caret,
          h('button', { type:'button', className:classNames('sb-treeNode', selectedNodeId === node.id && 'active'), onClick:() => onSelect(node.id), title:node.title },
            h('span', { className:classNames('sb-dot', status), 'aria-label':t(`status.${status}`) }),
            label))
        return h('div', { key:node.id },
          row,
          children.length > 0 && !isCollapsed ? h('div', { className:'sb-treeChildren' }, children.map(renderNode)) : null)
      }
      const zoomRow = h('div', { className:'sb-row', style:{ gap:'5px' } },
        h(Btn, { small:true, variant:'ghost', onClick:() => setZoom(value => Math.max(0.8, Math.round((value - 0.1) * 10) / 10)), 'aria-label':t('workspace.zoomOut'), disabled:zoom <= 0.8 }, '−'),
        h(Btn, { small:true, variant:'ghost', onClick:() => setZoom(value => Math.min(1.4, Math.round((value + 0.1) * 10) / 10)), 'aria-label':t('workspace.zoomIn'), disabled:zoom >= 1.4 }, '＋'),
        h('span', { className:'sb-small sb-muted' }, `${Math.round(zoom * 100)}%`),
        h(Btn, { small:true, variant:'ghost', onClick:() => setCollapsed(new Set()) }, t('workspace.expand')),
        h(Btn, { small:true, variant:'ghost', onClick:() => setCollapsed(new Set(allCollapsible)) }, t('workspace.collapse')))
      const treeView = h('div', { className:'sb-tree', role:'tree', 'aria-label':t('workspace.map') },
        h('div', { className:'sb-treeRoot' },
          h('span', { className:'sb-dot mastered', 'aria-hidden':'true' }),
          h('span', { style:{ minWidth:0, overflowWrap:'anywhere' } }, course.title),
          h('span', { className:'sb-small sb-muted', style:{ fontWeight:400 } }, `${course.stats.mastered}/${course.stats.totalPoints}`)),
        roots.map(node => renderNode(node)))
      const outlineChapters = roots.map(chapter => {
        const descendants = nodeDescendants(course, chapter.id)
        const points = course.nodes.filter(node => node.id !== chapter.id && descendants.has(node.id))
        const questionCount = course.questions.filter(question => question.active && descendants.has(question.nodeId)).length
        const chapterButton = h('button', { type:'button', className:classNames('sb-treeNode', selectedNodeId === chapter.id && 'active'), onClick:() => onSelect(chapter.id), style:{ padding:'4px 3px' } },
          h('span', { className:classNames('sb-dot', course.statuses[chapter.id] || 'new') }),
          h('strong', null, chapter.title))
        const pointsList = points.map(point => {
          const dot = h('span', { className:classNames('sb-dot', course.statuses[point.id] || 'new') })
          const text = h('span', { style:{ minWidth:0 } },
            h('span', null, point.title),
            h('span', { className:'sb-treeSub' }, t(`status.${course.statuses[point.id] || 'new'}`)))
          return h('button', { key:point.id, type:'button', className:classNames('sb-outlinePoint', selectedNodeId === point.id && 'active'), onClick:() => onSelect(point.id) }, dot, text)
        })
        return h('section', { key:chapter.id, className:'sb-outlineChapter' },
          h('div', { className:'sb-outlineHead' },
            chapterButton,
            h(Btn, { small:true, disabled:questionCount === 0, onClick:() => onChapterTest(chapter.id) }, t('workspace.chapterTest'))),
          h('div', { className:'sb-outlinePoints' }, pointsList))
      })
      const outlineView = h('div', { className:'sb-outline' }, outlineChapters)
      const body = mode === 'map' ? h(React.Fragment, null, zoomRow, treeView) : outlineView
      return h('div', { className:'sb-mapPane', style:{ '--sb-map-zoom':zoom } },
        h('div', { className:'sb-paneHeader' },
          h('h2', { className:'sb-paneTitle' }, mode === 'map' ? t('workspace.map') : t('workspace.outline')),
          h('div', { className:'sb-seg', role:'group', 'aria-label':t('tabs.learn') },
            h('button', { type:'button', className:mode === 'map' ? 'active' : '', onClick:() => setMode('map') }, t('workspace.map')),
            h('button', { type:'button', className:mode === 'outline' ? 'active' : '', onClick:() => setMode('outline') }, t('workspace.outline')))),
        h('div', { className:'sb-stack', style:{ gap:'10px' } },
          h(MasteryLegend, { stats:course.stats, t }),
          h('p', { className:'sb-small sb-muted', style:{ margin:0 } }, t('workspace.mapHint'), ' ', t('status.legend')),
          body))
    }

    function CardPane({ course, nodeId, t, onSelect, onCite, onStartQuiz, onAsk }) {
      const node = course.nodes.find(item => item.id === nodeId)
      const [revealed, setRevealed] = useState(false)
      const [thought, setThought] = useState('')
      useEffect(() => { setRevealed(false); setThought('') }, [nodeId])
      if (!node) return h('div', { className:'sb-centerPane' }, h('div', { className:'sb-empty' }, h('div', null, h('h2', null, t('workspace.untitled')), h('p', null, t('workspace.choosePoint')))))
      const status = course.statuses[node.id] || 'new'
      const evidence = course.mastery[node.id]
      const ownQuestions = course.questions.filter(question => question.active && question.nodeId === node.id)
      const descendants = nodeDescendants(course, node.id)
      const descendantQuestions = course.questions.filter(question => question.active && descendants.has(question.nodeId))
      const hasChildren = course.nodes.some(item => item.parentId === node.id)
      const blocks = Array.isArray(node.explanation) && node.explanation.length > 0
        ? h(ExplanationBlocks, { blocks:node.explanation })
        : h(React.Fragment, null,
          h('p', { className:'sb-muted' }, t('card.noExplain')),
          node.sourceIds?.length ? h('p', { className:'sb-muted' }, node.summary) : h('p', { className:'sb-warn' }, t('card.sourceMissing')))
      return h('div', { style:{ width:'100%' } },
        h('p', { className:'sb-breadcrumb' }, nodePath(course, node)),
        h('div', { className:'sb-cardHead' },
          h('h1', { className:'sb-cardTitle' }, node.title),
          h(StatusBadge, { status, t })),
        evidence ? h('p', { className:'sb-small sb-muted', style:{ margin:'2px 0 10px' } }, t('card.evidence', { attempts:evidence.attempts, correct:evidence.correctQuestions, total:evidence.questionCount })) : null,
        h('div', { className:'sb-summaryBox' }, h('p', { className:'sb-prose' }, node.summary || t('card.noExplain'))),
        h('section', { className:'sb-section' },
          h('h2', { className:'sb-sectionTitle' }, h('span', { className:'sb-stepNo' }, '1'), t(course.origin === 'builtin' ? 'card.authoredExplanation' : 'card.explanation')),
          h('div', { className:'sb-stack' }, blocks),
          node.sourceIds?.length ? h('div', { style:{ marginTop:'12px' } },
            h('div', { className:'sb-small sb-muted' }, t('card.source')),
            h('div', null, node.sourceIds.map(id => h('button', { key:id, type:'button', className:'sb-linkBtn sb-small', style:{ marginRight:'10px' }, onClick:() => onCite(id) }, chunkTitle(course, id)))),
            h(CitationButtons, { sourceIds:node.sourceIds, course, onCite, t })) : h('div', { className:'sb-warn sb-small', style:{ marginTop:'10px' } }, t('card.sourceMissing'))),
        h('section', { className:'sb-section' },
          h('h2', { className:'sb-sectionTitle' }, h('span', { className:'sb-stepNo' }, '2'), t('card.think')),
          h('p', { className:'sb-small sb-muted', style:{ marginTop:0 } }, t('card.thinkHint')),
          h('div', { className:'sb-callout', style:{ marginBottom:'10px' } }, node.thinkPrompt || node.flashcard?.front || t('card.think')),
          h('div', { className:'sb-thinkRow' },
            h('textarea', { className:'sb-textarea', value:thought, placeholder:t('practice.placeholderShort'), onChange:event => setThought(event.target.value) }),
            h(Btn, { onClick:() => onAsk(thought.trim() || node.thinkPrompt || t('card.thinkHint'), node.id) }, t('card.ask')))),
        h('section', { className:'sb-section' },
          h('h2', { className:'sb-sectionTitle' }, h('span', { className:'sb-stepNo' }, '3'), t('card.flash')),
          h('div', { className:'sb-flashWrap' }, h('div', { className:'sb-flash', 'aria-live':'polite' },
            h('span', { className:'sb-flashLabel' }, revealed ? t('review.back') : t('review.front')),
            h('div', { className:'sb-flashText' }, revealed ? (node.flashcard?.back || node.summary) : (node.flashcard?.front || node.title)),
            h('div', null, h(Btn, { small:true, onClick:() => setRevealed(value => !value), 'aria-expanded':revealed }, revealed ? t('card.flashHide') : t('card.flashReveal')))))),
        h('section', { className:'sb-section' },
          h('h2', { className:'sb-sectionTitle' }, h('span', { className:'sb-stepNo' }, '4'), t('card.quiz')),
          h('p', { className:'sb-small sb-muted', style:{ marginTop:0 } }, t('card.quizHint'), ' ', ownQuestions.length === 0 && !hasChildren ? t('workspace.chooseLeaf') : ''),
          h('div', { className:'sb-row' },
            ownQuestions.length > 0 ? h(Btn, { variant:'primary', onClick:() => onStartQuiz('quiz', node.id) }, `${t('workspace.startPointQuiz')} · ${ownQuestions.length}`) : null,
            hasChildren && descendantQuestions.length > 0 ? h(Btn, { onClick:() => onStartQuiz('chapter', node.id) }, `${t('workspace.chapterTest')} · ${descendantQuestions.length}`) : null),
          ownQuestions.length > 0 ? h('p', { className:'sb-small sb-muted', style:{ marginBottom:0 } }, t('card.count', { title:node.title })) : null))
    }

    function SourcePane({ course, selectedChunkId, onCite, t, onClose }) {
      const selectedRef = useRef(null)
      useEffect(() => {
        if (selectedChunkId && selectedRef.current) selectedRef.current.scrollIntoView({ block:'nearest', behavior:'smooth' })
      }, [selectedChunkId])
      const selected = course.chunks.find(chunk => chunk.id === selectedChunkId)
      const ordered = selected ? [selected, ...course.chunks.filter(chunk => chunk.id !== selected.id)] : course.chunks
      return h('div', { className:'sb-sourcePane', style:{ padding:0, border:'0', background:'transparent' } },
        h('div', { className:'sb-paneHeader' },
          h('h2', { className:'sb-paneTitle' }, t('source.title')),
          onClose ? h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':t('common.close') }, '×') : null),
        h('p', { className:'sb-small sb-muted', style:{ margin:'0 0 11px' } }, t('source.pick')),
        h('div', { className:'sb-stack', style:{ gap:'8px' } }, ordered.map(chunk => {
          const source = course.sources.find(item => item.id === chunk.sourceId)
          const active = chunk.id === selectedChunkId
          return h('article', { key:chunk.id, ref:active ? selectedRef : null, className:classNames('sb-previewNode', active && 'active'), style:active ? { borderColor:'var(--dsw-alias-brand-primary)', background:'color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-base))' } : null },
            h('div', { className:'sb-row', style:{ justifyContent:'space-between', gap:'5px', marginBottom:'5px' } },
              h('button', { type:'button', className:'sb-linkBtn sb-small', onClick:() => onCite(chunk.id) }, `${source?.name || chunk.sourceId} · ${chunk.id}`),
              active ? h('span', { className:'sb-pill' }, t('source.chunk', { n:(chunk.index ?? 0) + 1 })) : null),
            h('p', { className:'sb-prose', style:{ fontSize:'13px' } }, chunk.text))
        })))
    }
