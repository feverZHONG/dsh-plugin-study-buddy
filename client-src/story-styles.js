    const STORY_CSS = `
.sb-host { position:relative; }
.sb-workspace { position:relative; }
.sb-storyShelf { background:radial-gradient(1100px 480px at 12% -8%, color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent), transparent 68%), var(--dsw-alias-bg-base); }
.sb-storyShelfInner { width:min(1180px,100%); margin:0 auto; }
.sb-storyShelfHead { display:flex; align-items:flex-end; justify-content:space-between; gap:22px; flex-wrap:wrap; margin-bottom:24px; }
.sb-storyShelfTitle, .sb-storyBookTitle, .sb-storyReadingTitle, .sb-storyPaperTitle, .sb-storyJourneyHead h2 { font-family:"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif; letter-spacing:-.025em; }
.sb-storyShelfTitle { margin:0; font-size:clamp(30px,4.2vw,52px); line-height:1.12; font-weight:650; }
.sb-storyShelfLead { margin:10px 0 0; max-width:62ch; color:var(--dsw-alias-label-secondary); }
.sb-storyShelfTools { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.sb-storyBook { display:grid; grid-template-columns:minmax(170px,240px) minmax(0,1fr); gap:clamp(22px,4vw,56px); align-items:center; padding:clamp(20px,3vw,36px); border:1px solid var(--dsw-alias-border-l1); border-radius:22px; background:linear-gradient(125deg, var(--dsw-alias-bg-layer-1), color-mix(in srgb, var(--dsw-alias-bg-layer-2) 68%, var(--dsw-alias-bg-layer-1))); box-shadow:0 18px 44px color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent); }
.sb-storyBookMain { margin-bottom:12px; }
.sb-storyCover { position:relative; display:flex; flex-direction:column; justify-content:space-between; aspect-ratio:.72; width:min(230px,100%); justify-self:center; padding:19px 17px; border-radius:6px 15px 15px 6px; color:#f5ecd9; background:radial-gradient(circle at 82% 12%, rgba(205,162,90,.26), transparent 31%), linear-gradient(155deg, #294254, #172b3a 63%, #101c26); box-shadow:9px 14px 24px rgba(3,10,18,.35); overflow:hidden; }
.sb-storyCover::before { content:""; position:absolute; inset:7px auto 7px 7px; width:5px; border-radius:3px; background:rgba(0,0,0,.2); box-shadow:5px 0 0 rgba(255,255,255,.1); }
.sb-storyCover::after { content:""; position:absolute; right:18px; bottom:44px; width:2px; height:35%; background:linear-gradient(var(--dsw-alias-brand-primary), transparent); opacity:.7; }
.sb-storyCoverKicker { font-size:10px; letter-spacing:.16em; opacity:.82; }
.sb-storyCoverLetter { font-family:"Songti SC","STSong","SimSun",serif; font-size:64px; line-height:1; opacity:.25; }
.sb-storyCoverTitle { font-family:"Songti SC","STSong","SimSun",serif; font-size:clamp(20px,2.2vw,28px); line-height:1.25; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.sb-storyCoverFoot { font-size:10px; letter-spacing:.12em; opacity:.74; }
.sb-storyBookBody { min-width:0; display:flex; flex-direction:column; gap:10px; }
.sb-storyBookMeta { display:flex; flex-wrap:wrap; gap:8px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-storyBadge { display:inline-flex; align-items:center; padding:2px 8px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); border-radius:99px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); font-size:11px; }
.sb-storyBookTitle { margin:0; font-size:clamp(26px,3.4vw,42px); line-height:1.15; }
.sb-storyBookDesc { margin:0; max-width:66ch; color:var(--dsw-alias-label-secondary); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.sb-storyBookStats { display:flex; flex-wrap:wrap; gap:8px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-storyBookStats span { padding:2px 8px; border-radius:99px; background:var(--dsw-alias-bg-layer-2); }
.sb-storyCompanion { display:inline-flex; align-items:center; gap:7px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-storyBookActions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:5px; }
.sb-storyShelfFoot { margin:12px 4px 0; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-storyOther { margin-top:28px; }
.sb-storyOther h2 { margin:0 0 12px; font-size:14px; color:var(--dsw-alias-label-secondary); }
.sb-storyOtherGrid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr)); gap:16px; }
.sb-storyOther .sb-storyBook { grid-template-columns:100px minmax(0,1fr); gap:17px; padding:15px; border-radius:16px; box-shadow:none; }
.sb-storyOther .sb-storyCover { width:100px; padding:10px; border-radius:4px 9px 9px 4px; }
.sb-storyOther .sb-storyCoverLetter { font-size:26px; }
.sb-storyOther .sb-storyCoverTitle { font-size:13px; }
.sb-storyOther .sb-storyCoverKicker, .sb-storyOther .sb-storyCoverFoot { display:none; }
.sb-storyOther .sb-storyBookTitle { font-size:19px; }
.sb-storyOther .sb-storyBookDesc { font-size:12px; -webkit-line-clamp:2; }

.sb-storyReading { flex:1; min-height:0; overflow:auto; padding:24px clamp(15px,3vw,38px) 42px; background:radial-gradient(900px 440px at 50% -10%, color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent), transparent 72%), var(--dsw-alias-bg-base); }
.sb-storyReadingHead { display:flex; align-items:flex-end; justify-content:space-between; gap:14px; flex-wrap:wrap; width:min(1200px,100%); margin:0 auto 18px; }
.sb-storyReadingTitle { margin:0; font-size:clamp(23px,2.8vw,34px); line-height:1.2; }
.sb-storyReadingTools { display:flex; align-items:center; gap:7px; flex-wrap:wrap; }
.sb-storyReadingGrid { display:grid; grid-template-columns:minmax(125px,170px) minmax(0,760px) minmax(200px,270px); justify-content:center; align-items:start; gap:clamp(14px,2.5vw,30px); width:100%; }
.sb-storyReadingGrid.notes-collapsed { grid-template-columns:minmax(125px,170px) minmax(0,760px); }
.sb-storySpine { display:flex; flex-direction:column; gap:3px; position:sticky; top:0; }
.sb-storySpineLabel { margin:0 0 6px; color:var(--dsw-alias-label-secondary); font-size:10px; letter-spacing:.13em; }
.sb-storySpineItem { display:flex; align-items:flex-start; gap:8px; width:100%; padding:7px 8px; border:0; border-left:2px solid transparent; border-radius:0 8px 8px 0; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; text-align:left; font-size:12px; line-height:1.45; }
.sb-storySpineItem:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.sb-storySpineItem.active { border-left-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); font-weight:650; }
.sb-storySpineNo { flex:none; font-variant-numeric:tabular-nums; opacity:.7; }
.sb-storyPaper { min-width:0; padding:clamp(23px,3.8vw,46px); border:1px solid var(--dsw-alias-border-l1); border-radius:4px 16px 16px 4px; background:linear-gradient(180deg, color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, var(--dsw-alias-brand-primary) 6%), var(--dsw-alias-bg-layer-1) 45%); box-shadow:0 18px 46px color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent); }
.sb-storyPaperHead { display:flex; align-items:center; justify-content:space-between; gap:9px; flex-wrap:wrap; margin-bottom:8px; }
.sb-storyPageNo { color:var(--dsw-alias-brand-primary); font-size:11px; letter-spacing:.09em; }
.sb-storyPaperTitle { margin:0 0 10px; font-size:clamp(26px,3.3vw,40px); line-height:1.17; }
.sb-storyPaperSummary { margin:0 0 19px; color:var(--dsw-alias-label-secondary); font-size:15px; }
.sb-storyBlocks { font-size:15px; line-height:1.9; }
.sb-storyBlocks .sb-prose { font-size:15px; line-height:1.9; }
.sb-storyThink { margin-top:21px; padding:12px 14px; border-left:2px solid var(--dsw-alias-brand-primary); border-radius:0 10px 10px 0; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-base)); }
.sb-storyThink strong { display:block; margin-bottom:2px; font-size:12px; color:var(--dsw-alias-brand-primary); }
.sb-storyThink p { margin:0; font-family:"Songti SC","STSong","SimSun",serif; line-height:1.75; }
.sb-storyPaperFoot { display:flex; align-items:center; justify-content:space-between; gap:11px; flex-wrap:wrap; margin-top:24px; padding-top:15px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-storyNotes { position:sticky; top:0; padding:15px; border:1px solid var(--dsw-alias-border-l1); border-radius:14px; background:var(--dsw-alias-bg-layer-1); }
.sb-storyNotesHead { display:flex; align-items:flex-start; gap:9px; margin-bottom:9px; }
.sb-storyNotesGlyph { display:grid; place-items:center; flex:none; width:25px; height:25px; border-radius:8px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-storyNotesHead h3 { margin:0; font-size:13px; }
.sb-storyNotesHead p { margin:2px 0 0; }
.sb-storySourceIds { margin-bottom:6px; }
.sb-storySource { margin-top:7px; border-radius:8px; background:var(--dsw-alias-bg-layer-2); }
.sb-storySource summary { padding:7px 9px; cursor:pointer; color:var(--dsw-alias-label-secondary); font-size:11px; }
.sb-storySource p { margin:0; padding:0 9px 9px; max-height:170px; overflow:auto; color:var(--dsw-alias-label-secondary); font-size:11px; white-space:pre-wrap; }
.sb-storyNotesPrivacy { margin:11px 0 0; padding-top:9px; border-top:1px dashed var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); font-size:11px; }

.sb-storyJourney { flex:1; min-height:0; overflow:auto; padding:25px clamp(16px,3.3vw,40px) 44px; }
.sb-storyJourneyHead { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; flex-wrap:wrap; max-width:1060px; margin:0 auto 19px; }
.sb-storyJourneyHead h2 { margin:0; font-size:clamp(28px,3.4vw,42px); line-height:1.15; }
.sb-storyJourneyHead p { margin:8px 0 0; }
.sb-storyJourneyGrid { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(250px,.75fr); gap:17px; align-items:start; max-width:1060px; margin:0 auto; }
.sb-storyJourneyMain, .sb-storyEvidenceCard { padding:clamp(17px,2.4vw,26px); border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
.sb-storyJourneyStats { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; }
.sb-storyJourneyStats span { padding:3px 9px; border-radius:99px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); font-size:12px; }
.sb-storyJourneyMain h3, .sb-storyEvidenceCard h3 { margin:0 0 7px; font-size:15px; }
.sb-storyTrail { display:flex; flex-direction:column; gap:3px; }
.sb-storyTrailItem { display:flex; align-items:center; gap:11px; width:100%; padding:8px 8px; border:0; border-radius:9px; background:transparent; color:var(--dsw-alias-label-primary); cursor:pointer; text-align:left; }
.sb-storyTrailItem:hover { background:var(--dsw-alias-bg-layer-2); }
.sb-storyTrailDot { flex:none; display:grid; place-items:center; width:24px; height:24px; border-radius:50%; border:1px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); font-size:11px; }
.sb-storyTrailDot.done { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
.sb-storyTrailDot.due { border-color:var(--dsw-alias-state-warn-primary); color:var(--dsw-alias-state-warn-primary); }
.sb-storyTrailDot.practiced { border-style:dashed; border-color:var(--dsw-alias-border-l2); color:var(--dsw-alias-label-secondary); }
.sb-storyTrailCopy { flex:1; min-width:0; display:flex; flex-direction:column; }
.sb-storyTrailCopy strong { font-size:13px; }
.sb-storyTrailCopy span { color:var(--dsw-alias-label-secondary); font-size:11px; }
.sb-storyToday { margin-top:18px; padding-top:15px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-storyToday p { margin:3px 0 8px; }
.sb-storyChip { min-height:29px; padding:3px 10px; border:1px solid var(--dsw-alias-border-l2); border-radius:99px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:11px; }
.sb-storyChip.active { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); font-weight:600; }
.sb-storyJourneyActions { display:flex; flex-wrap:wrap; gap:7px; margin-top:17px; }
.sb-storyEvidenceStat { margin:12px 0 4px; color:var(--dsw-alias-brand-primary); font-family:"Songti SC","STSong","SimSun",serif; font-size:20px; }
.sb-storyQuest { margin-top:17px; padding-top:14px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-storyQuest > p { margin:3px 0 9px; }
.sb-storyQuestCard { display:flex; flex-direction:column; gap:2px; width:100%; margin-top:7px; padding:10px 11px; border:1px dashed var(--dsw-alias-border-l2); border-radius:10px; background:color-mix(in srgb, var(--dsw-alias-bg-layer-2) 58%, transparent); color:var(--dsw-alias-label-primary); cursor:pointer; text-align:left; }
.sb-storyQuestCard:hover { border-color:var(--dsw-alias-brand-primary); }
.sb-storyQuestCard > span:last-child { color:var(--dsw-alias-label-secondary); font-size:11px; }

.sb-roleAvatar { flex:none; display:inline-grid; place-items:center; border-radius:50%; object-fit:cover; line-height:1; overflow:hidden; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, var(--dsw-alias-bg-layer-2)); color:var(--dsw-alias-brand-primary); }
.sb-roleAvatarFallback { font-weight:700; }
.sb-roleIdentity { display:flex; align-items:center; gap:8px; min-width:0; }
.sb-roleIdentity > div > span { display:block; line-height:1.2; }
.sb-roleIdentity > div > strong { display:block; font-size:13px; line-height:1.3; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sb-roleOverlay { position:absolute; inset:0; z-index:70; display:flex; align-items:center; justify-content:center; padding:clamp(8px,2vw,18px); background:color-mix(in srgb, var(--dsw-alias-bg-base) 76%, rgba(0,0,0,.45)); }
.sb-roleModal { width:min(760px,100%); max-height:100%; min-height:0; display:flex; flex-direction:column; border:1px solid var(--dsw-alias-border-l2); border-radius:19px; background:var(--dsw-alias-bg-layer-1); box-shadow:0 22px 70px rgba(0,0,0,.38); overflow:hidden; }
.sb-roleModal:focus, .sb-roleHead h2:focus { outline:none; }
.sb-roleHead { flex:none; display:flex; align-items:flex-start; justify-content:space-between; gap:15px; padding:20px 22px 14px; }
.sb-roleHead > div:first-child { min-width:0; }
.sb-roleHead h2 { margin:0; font-family:"Songti SC","STSong","SimSun",serif; font-size:25px; line-height:1.2; overflow-wrap:anywhere; }
.sb-roleHead p { overflow-wrap:anywhere; }
.sb-roleBody { flex:1 1 auto; min-height:0; overflow:auto; overscroll-behavior:contain; display:flex; flex-direction:column; gap:13px; padding:0 22px 15px; }
.sb-roleBoundary { padding:11px 13px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:12px; overflow-wrap:anywhere; }
.sb-roleNotice { padding:12px 13px; border:1px dashed var(--dsw-alias-border-l2); border-radius:10px; }
.sb-roleNotice p { margin:4px 0 10px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-roleNoticeBar { flex:none; margin:0 22px 11px; padding:9px 12px; border:1px dashed var(--dsw-alias-border-l2); border-radius:10px; background:var(--dsw-alias-bg-layer-2); }
.sb-roleNoticeBar p { margin:0; color:var(--dsw-alias-label-primary); font-size:12px; line-height:1.55; overflow-wrap:anywhere; }
.sb-roleHint { margin:0; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; }
.sb-roleFoot { flex:none; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:12px 22px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-roleFoot > * { min-width:0; }
.sb-roleWorkshop { width:min(900px,100%); max-height:100%; }
.sb-roleTabs { display:flex; flex:none; gap:3px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.sb-roleTab { padding:8px 12px; border:0; border-bottom:2px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:12px; }
.sb-roleTabActive { border-bottom-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-label-primary); font-weight:600; }
.sb-roleAssignView, .sb-roleLibraryView, .sb-roleEditorView, .sb-rolePickerView { display:flex; flex-direction:column; gap:13px; }
.sb-roleAssignBar, .sb-roleLibraryBar { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
.sb-roleAssignBar p, .sb-roleLibraryBar p { margin:0; }
.sb-roleLibraryBar h3 { margin:0 0 3px; font-size:15px; }
.sb-roleSlots { display:flex; flex-direction:column; gap:12px; }
.sb-roleSlotCard { display:flex; flex-direction:column; gap:9px; padding:14px; border:1px solid var(--dsw-alias-border-l1); border-radius:14px; background:var(--dsw-alias-bg-base); }
.sb-roleSlotTop { display:flex; align-items:flex-start; gap:11px; }
.sb-roleSlotInfo { min-width:0; flex:1; }
.sb-roleSlotInfo h3 { margin:2px 0; font-size:16px; overflow-wrap:anywhere; }
.sb-roleSlotInfo p { margin:0; }
.sb-roleEyebrow { color:var(--dsw-alias-label-secondary); font-size:10px; letter-spacing:.04em; }
.sb-roleSlotActions, .sb-roleCardActions { display:flex; flex-wrap:wrap; gap:7px; }
.sb-roleMode { margin:0; }
.sb-roleMissing { margin:0; padding:7px 9px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary, var(--dsw-alias-brand-primary)) 40%, var(--dsw-alias-border-l1)); border-radius:8px; color:var(--dsw-alias-label-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 6%, transparent); font-size:11px; line-height:1.55; }
.sb-roleEmptyHint { margin:0; }
.sb-roleCards { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.sb-roleCard { display:flex; flex-direction:column; gap:10px; padding:12px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-base); }
.sb-roleCardHead { display:flex; align-items:flex-start; gap:10px; }
.sb-roleCardText { min-width:0; flex:1; }
.sb-roleCardText h3 { margin:0 0 2px; font-size:14px; overflow-wrap:anywhere; }
.sb-roleCardText p { margin:0; }
.sb-roleImportBox { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:12px 13px; border:1px dashed var(--dsw-alias-border-l2); border-radius:11px; }
.sb-roleImportCopy { flex:1 1 280px; min-width:0; }
.sb-roleImportActions { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:7px; flex:0 1 auto; max-width:100%; }
.sb-roleImportBox p { margin:3px 0 0; }
.sb-roleOption { display:flex; align-items:flex-start; gap:9px; width:100%; padding:10px 11px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); cursor:pointer; text-align:left; }
.sb-roleOption:hover { border-color:var(--dsw-alias-brand-primary); }
.sb-roleOptionText { display:flex; flex-direction:column; gap:2px; min-width:0; flex:1; }
.sb-roleOptionSelected { border-color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-base)); }
.sb-roleImportOption { cursor:default; align-items:center; }
.sb-roleOption button { flex:none; }
.sb-rolePickerList { display:flex; flex-direction:column; gap:8px; }
.sb-rolePickerView h3 { margin:0; font-size:17px; }
.sb-roleBack { align-self:flex-start; padding:0; border:0; background:transparent; color:var(--dsw-alias-brand-primary); cursor:pointer; font-size:12px; }
.sb-roleEditorView { container-type:inline-size; container-name:sb-role-editor; }
.sb-roleEditorIntro { display:flex; flex-direction:column; gap:3px; min-width:0; }
.sb-roleEditorIntro h3 { margin:0; font-size:17px; line-height:1.35; }
.sb-roleEditorIntro p { margin:0; }
.sb-roleEditor { display:grid; grid-template-columns:minmax(0,1fr) minmax(220px,300px); gap:20px; align-items:start; min-width:0; }
.sb-roleWorkshop, .sb-roleWorkshop *, .sb-roleWorkshop *::before, .sb-roleWorkshop *::after { box-sizing:border-box; }
.sb-roleWorkshop .sb-input, .sb-roleWorkshop .sb-textarea, .sb-roleWorkshop .sb-select { box-sizing:border-box; max-width:100%; }
.sb-roleForm { display:flex; flex-direction:column; gap:10px; min-width:0; }
.sb-roleField { margin:0; min-width:0; }
.sb-roleFieldLabel { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.sb-roleRequired { padding:1px 6px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 32%, var(--dsw-alias-border-l1)); border-radius:99px; color:var(--dsw-alias-brand-primary); font-size:10px; line-height:1.5; white-space:nowrap; }
.sb-roleFieldError { margin:0; color:var(--dsw-alias-state-error-primary); font-size:11px; line-height:1.55; overflow-wrap:anywhere; }
.sb-roleNameField .sb-input[aria-invalid="true"] { border-color:var(--dsw-alias-state-error-primary); }
.sb-roleFieldGrid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.sb-roleFieldGrid > * { min-width:0; }
.sb-roleAvatarEdit { display:flex; align-items:center; gap:12px; }
.sb-roleAvatarEdit strong { display:block; margin-bottom:4px; font-size:12px; }
.sb-roleAvatarPick { cursor:pointer; }
.sb-rolePreview { min-width:0; max-width:100%; display:flex; flex-direction:column; gap:9px; padding:13px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-2); }
.sb-rolePreviewIdentity { display:flex; align-items:flex-start; gap:12px; min-width:0; }
.sb-rolePreviewIdentityText { min-width:0; flex:1; }
.sb-rolePreviewIdentity h3 { margin:0 0 2px; font-size:16px; line-height:1.4; overflow-wrap:anywhere; }
.sb-rolePreview p { margin:0; font-size:12px; line-height:1.65; overflow-wrap:anywhere; }
.sb-rolePreviewList { margin:0; display:flex; flex-direction:column; gap:8px; min-width:0; }
.sb-rolePreviewRow { min-width:0; }
.sb-rolePreviewRow dt { color:var(--dsw-alias-label-secondary); font-size:10px; letter-spacing:.04em; line-height:1.4; }
.sb-rolePreviewRow dd { margin:2px 0 0; font-size:12px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.sb-rolePreviewNote { padding-top:9px; border-top:1px solid var(--dsw-alias-border-l1); }
@container sb-role-editor (max-width: 720px) {
  .sb-roleEditor { grid-template-columns:minmax(0,1fr); }
  .sb-roleFieldGrid { grid-template-columns:minmax(0,1fr); }
}
.sb-roleDock { position:absolute; top:0; right:0; bottom:0; z-index:40; width:min(370px,42%); min-width:310px; display:flex; flex-direction:column; gap:10px; padding:14px; border-left:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); box-shadow:-14px 0 40px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
.sb-roleDockHead { flex:none; display:flex; align-items:center; justify-content:space-between; gap:8px; }
.sb-roleDockActions { display:flex; align-items:center; gap:4px; flex:none; }
.sb-roleClear { min-height:26px; padding:2px 7px; border:0; border-radius:7px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:11px; }
.sb-roleClear:hover { color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
.sb-roleDockNote { flex:none; margin:0; padding:9px 10px; border-radius:9px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; }
.sb-roleThread { flex:1; min-height:0; overflow:auto; display:flex; flex-direction:column; gap:10px; padding:3px 1px; }
.sb-roleIntro { display:flex; flex-direction:column; align-items:flex-start; gap:6px; padding:14px 6px; }
.sb-roleIntro p { margin:0; font-size:13px; }
.sb-roleMsg { display:flex; align-items:flex-start; gap:7px; max-width:100%; }
.sb-roleMsgUser { justify-content:flex-end; }
.sb-roleBubble { min-width:0; max-width:calc(100% - 32px); padding:8px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:4px 12px 12px 12px; background:var(--dsw-alias-bg-base); }
.sb-roleMsgUser .sb-roleBubble { border-radius:12px 4px 12px 12px; border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); }
.sb-roleBubble p { margin:3px 0 0; white-space:pre-wrap; overflow-wrap:anywhere; font-size:13px; line-height:1.65; }
.sb-roleError { flex:none; padding:8px 10px; border:1px solid var(--dsw-alias-state-error-primary); border-radius:9px; color:var(--dsw-alias-state-error-primary); font-size:12px; }
.sb-roleCompose { flex:none; display:flex; flex-direction:column; gap:6px; padding-top:9px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-roleCompose .sb-textarea { min-height:62px; resize:vertical; font-size:13px; }
.sb-mentorPick { flex:none; }
.sb-retellExaminer { display:flex; align-items:center; gap:7px; margin-bottom:6px; }
.sb-voiceBadge { display:inline-block; padding:1px 7px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); border-radius:99px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); font-size:10px; white-space:nowrap; }
.sb-examinerSpeech { margin:9px 0 12px; padding:11px 14px 12px; border-left:3px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 62%, var(--dsw-alias-border-l1)); border-radius:0 11px 11px 0; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); }
.sb-examinerSpeech p { margin:0; font-size:15px; line-height:1.82; white-space:pre-wrap; }
.sb-examinerNeutral { margin-top:10px; padding:8px 10px; border:1px dashed var(--dsw-alias-border-l2); border-radius:9px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-examinerNeutral summary { cursor:pointer; }
.sb-examinerNeutral p { margin:7px 0 0; white-space:pre-wrap; }
.sb-examinerNeutral ul { margin:7px 0 0; padding-left:18px; }
.sb-rehearsalEntry { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:12px 14px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, var(--dsw-alias-border-l1)); border-radius:12px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-base)); }
.sb-rehearsalEntry p { margin:3px 0 0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; }
.sb-rehearsalPane { overflow:hidden; }
.sb-rehearsalHead { flex:none; display:flex; align-items:flex-start; justify-content:space-between; gap:14px; }
.sb-rehearsalHead h2 { font-size:22px; }
.sb-rehearsalNotice { flex:none; display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:11px; background:var(--dsw-alias-bg-layer-2); }
.sb-rehearsalNotice p { margin:1px 0 0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.55; }
.sb-rehearsalBadge { flex:none; padding:2px 8px; border-radius:99px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); font-size:11px; font-weight:600; white-space:nowrap; }
.sb-rehearsalMeta { flex:none; display:flex; flex-wrap:wrap; gap:6px 16px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.sb-rehearsalThread { min-height:180px; padding:8px 2px; }
.sb-rehearsalCompose { flex:none; display:flex; flex-direction:column; gap:6px; padding-top:10px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-rehearsalTextarea { min-height:78px; resize:vertical; font-size:14px; }
.sb-rehearsalComposeBar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; }
.sb-rehearsalLimit { flex:none; padding:12px 14px; border:1px dashed var(--dsw-alias-border-l2); border-radius:11px; background:var(--dsw-alias-bg-layer-2); }
.sb-rehearsalLimit p { margin:0 0 3px; font-size:13px; }

@media (max-width: 1100px) {
  .sb-storyReadingGrid, .sb-storyReadingGrid.notes-collapsed { grid-template-columns:minmax(0,1fr); }
  .sb-storySpine { position:static; flex-direction:row; flex-wrap:wrap; gap:5px; }
  .sb-storySpineLabel { width:100%; }
  .sb-storySpineItem { width:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:99px; padding:5px 9px; }
  .sb-storySpineItem.active { border-color:var(--dsw-alias-brand-primary); }
  .sb-storyNotes { position:static; }
}
@media (max-width: 880px) {
  .sb-storyBook { grid-template-columns:minmax(0,1fr); }
  .sb-storyCover { width:min(180px,68%); padding:14px; }
  .sb-storyJourneyGrid { grid-template-columns:minmax(0,1fr); }
  .sb-roleDock { width:min(390px,100%); min-width:0; }
  .sb-rehearsalEntry { align-items:flex-start; }
  .sb-storyOther .sb-storyBook { grid-template-columns:82px minmax(0,1fr); }
  .sb-storyOther .sb-storyCover { width:82px; }
}
@media (max-width: 620px) {
  .sb-storyShelf { padding:17px 14px; }
  .sb-storyShelfHead { margin-bottom:16px; }
  .sb-storyShelfTitle { font-size:31px; }
  .sb-storyBook { padding:18px 16px; gap:19px; }
  .sb-storyReading { padding:16px 12px 30px; }
  .sb-storyPaper { padding:20px 17px; border-radius:12px; }
  .sb-storyPaperTitle { font-size:27px; }
  .sb-storyPaperFoot .sb-btn { width:100%; }
  .sb-storyJourney { padding:19px 13px 32px; }
  .sb-roleOverlay { padding:7px; }
  .sb-roleModal { border-radius:14px; }
  .sb-roleHead { padding:16px 15px 12px; }
  .sb-roleBody { padding:0 15px 12px; }
  .sb-roleNoticeBar { margin:0 15px 10px; }
  .sb-roleFoot { padding:11px 15px; }
  .sb-roleDock { width:100%; border-left:0; }
  .sb-roleFoot > .sb-small { max-width:100%; }
  .sb-roleCards { grid-template-columns:1fr; }
  .sb-roleImportBox, .sb-roleAssignBar, .sb-roleLibraryBar { flex-direction:column; align-items:stretch; }
  .sb-roleImportCopy, .sb-roleImportActions { flex:none; }
  .sb-roleImportActions { justify-content:flex-start; }
  .sb-roleSlotCard { padding:12px; }
  .sb-rehearsalEntry { flex-direction:column; align-items:stretch; }
  .sb-rehearsalHead { flex-direction:column; }
  .sb-rehearsalNotice { flex-direction:column; }
  .sb-rehearsalComposeBar { align-items:flex-start; }
}
@media (max-width: 900px) {
  .sb-roleFoot { padding-right:64px; }
}
`
