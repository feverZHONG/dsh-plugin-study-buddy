    function classNames(...values) {
      return values.filter(Boolean).join(' ')
    }

    function StudyGlyph({ size = 22 }) {
      return h('svg', { width:size, height:size, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', strokeWidth:1.8, strokeLinecap:'round', strokeLinejoin:'round', 'aria-hidden':'true' },
        h('path', { d:'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z' }),
        h('path', { d:'M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5Z' }),
        h('path', { d:'M9 7h6M9 10.5h4' }),
      )
    }

    function ArrowIcon({ direction = 'right', size = 15 }) {
      const rotate = { right:'0deg', left:'180deg', down:'90deg', up:'-90deg' }[direction]
      return h('svg', { width:size, height:size, viewBox:'0 0 20 20', fill:'none', stroke:'currentColor', strokeWidth:1.7, strokeLinecap:'round', strokeLinejoin:'round', style:{ transform:`rotate(${rotate})`, flex:'none' }, 'aria-hidden':'true' },
        h('path', { d:'M4 10h11M10.5 5.5 15 10l-4.5 4.5' }))
    }

    function Btn({ variant = 'default', small = false, iconOnly = false, children, ...rest }) {
      const cls = classNames('sb-btn', small && 'sb-btnSmall', variant === 'primary' && 'sb-btnPrimary',
        variant === 'danger' && 'sb-btnDanger', variant === 'ghost' && 'sb-btnGhost', iconOnly && 'sb-iconBtn')
      return h('button', { type:'button', className:cls, ...rest }, children)
    }

    function Spinner({ label }) {
      return h('span', { className:'sb-row sb-muted', role:'status' }, h('span', { className:'sb-spinner', 'aria-hidden':'true' }), label ? h('span', null, label) : null)
    }

    function Banner({ tone, children, onClose }) {
      return h('div', { className:classNames('sb-banner', tone === 'error' && 'sb-bannerError'), role:tone === 'error' ? 'alert' : 'status' },
        h('div', { style:{ flex:'1', minWidth:0 } }, children),
        onClose ? h('button', { type:'button', className:'sb-closeX', onClick:onClose, 'aria-label':'Close' }, '×') : null)
    }

    function StatusBadge({ status, t }) {
      return h('span', { className:'sb-statusBadge' }, h('span', { className:classNames('sb-dot', status), 'aria-hidden':'true' }), t(`status.${status}`))
    }

    function ExplanationBlocks({ blocks }) {
      return h('div', { className:'sb-stack' }, blocks.map((block, index) => {
        if (block.type === 'text') return h('p', { key:index, className:'sb-prose' }, block.text)
        if (block.type === 'callout') return h('div', { key:index, className:'sb-callout' }, block.text)
        if (block.type === 'bullets') return h('div', { key:index }, block.title ? h('strong', null, block.title) : null, h('ul', { className:'sb-bullets' }, block.items.map((item, i) => h('li', { key:i }, item))))
        if (block.type === 'steps') return h('div', { key:index },
          block.title ? h('strong', null, block.title) : null,
          h('ol', { className:'sb-stepsList' }, block.items.map((item, i) => h('li', { key:i }, h('span', { className:'sb-stepDot' }, String(i + 1)), h('span', { className:'sb-prose' }, item)))))
        if (block.type === 'flow') return h('div', { key:index },
          block.title ? h('strong', null, block.title) : null,
          h('div', { className:'sb-flow' }, block.items.map((item, i) => h('div', { key:i, className:'sb-flowItem' },
            h('div', { className:'sb-small sb-muted' }, `${i + 1} / ${block.items.length}`), h('div', null, item)))))
        if (block.type === 'table') return h('div', { key:index },
          block.title ? h('strong', null, block.title) : null,
          h('div', { className:'sb-tableWrap' }, h('table', { className:'sb-table' },
            h('thead', null, h('tr', null, block.headers.map((header, i) => h('th', { key:i, scope:'col' }, header)))),
            h('tbody', null, block.rows.map((row, r) => h('tr', { key:r }, row.map((cell, i) => h('td', { key:i }, cell))))))))
        return null
      }))
    }

    function chunkTitle(course, chunkId) {
      const chunk = course.chunks.find(item => item.id === chunkId)
      if (!chunk) return chunkId
      const source = course.sources.find(item => item.id === chunk.sourceId)
      return `${source?.name ?? chunk.sourceId} · ${chunk.id}`
    }

    function CitationButtons({ sourceIds, course, onCite, t }) {
      if (!Array.isArray(sourceIds) || sourceIds.length === 0) return null
      return h('div', null, sourceIds.map(id => h('button', { key:id, type:'button', className:'sb-citation', title:chunkTitle(course, id), onClick:() => onCite?.(id) }, `[${id}]`)))
    }

    function RelativeTime({ value, language }) {
      if (!value) return null
      try {
        const date = new Date(value)
        return h('span', null, new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en', { month:'short', day:'numeric' }).format(date))
      } catch { return h('span', null, String(value).slice(0, 10)) }
    }

    function studyError(t, error) {
      return apiErrorText(t, error)
    }
