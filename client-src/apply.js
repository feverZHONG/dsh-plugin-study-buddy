    function StudyPanelIcon({ size }) {
      return h(StudyGlyph, { size })
    }

    function openPersonaWorkbench(layout) {
      if (!layout || typeof layout.selectPanel !== 'function') return false
      try {
        layout.selectPanel('persona-workbench')
        return true
      } catch {
        return false
      }
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'study-buddy: dictionaries')
      const t = ctx.locale.bind(NS)
      ctx.effect(() => () => {
        try { if (ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID) ctx.layout.selectPanel(null) } catch { /* layout may be disposing */ }
      }, 'study-buddy: leave panel on dispose')
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name:'sidebar.panellist', id:PANEL_ID, order:40, locale:NS,
        label:() => t('app.name'),
      }, StudyPanelIcon))
      ctx.slots.inject('main', () => ctx.slots.register({
        name:'main', key:PANEL_ID, locale:NS,
        inject: () => ({
          getLocaleSnapshot: () => ctx.locale.getSnapshot(),
          subscribeLocale: listener => ctx.locale.subscribe(listener),
          openWorkbench: () => openPersonaWorkbench(ctx.layout),
        }),
      }, StudyBuddyPage))
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply,
      __test: {
        languages: { zh, en },
        languageOf, makeT, interpolate, apiErrorText,
        classNames, answerForDisplay, chunkTitle,
        descendantIds: nodeDescendants, nodePath,
        storyNodes, storyLastNodeId, savedStoryNodeId, loadStoryPosition, saveStoryPosition, loadStoryStep, saveStoryStep,
        clearCourseStoryPrefs, clearCourseRolePrefs,
        normalizeRoleBindings, normalizeRoleState, loadRoleState, saveRoleState, normalizeRoleProfile,
        normalizeRoleRef, normalizeRoleAvatar, resolveRole, saveLocalRole, duplicateLocalRole, removeLocalRole,
        importBoundWorkbenchRoles, roleFromWorkbench, roleThreadKey, encodeRoleRef,
        rolePreviewLines,
        migrateLegacyRoleThreads, rekeyRoleThreads, clearRoleLocalData, newRoleId, ROLE_LIMIT, ROLE_AVATAR_MAX,
        mentorReviewSessions,
        openPersonaWorkbench,
        rehearsalThreadKey, loadRehearsalThread, saveRehearsalThread, clearCourseRehearsalPrefs,
        rehearsalSourceAttempt, rehearsalEligibleSession, rehearsalProgress,
        paneModeForWidth, retellLayoutForWidth, retellActionPhase, retellPromptCopy,
        LIMITS,
      },
    }
  },
})
