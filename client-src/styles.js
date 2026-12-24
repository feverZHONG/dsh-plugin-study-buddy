    const CSS = `
.sb-host { display:flex; width:100%; height:100%; min-width:0; min-height:0; }
.sb-host > .sb-root { flex:1; width:100%; height:100%; }
.sb-root { position:relative; display:flex; flex-direction:column; width:100%; height:100%; min-width:0; min-height:0; overflow:hidden; box-sizing:border-box; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); font-size:14px; line-height:1.65; }
.sb-root *, .sb-root *::before, .sb-root *::after { box-sizing:border-box; }
.sb-root button, .sb-root input, .sb-root textarea, .sb-root select { font:inherit; }
.sb-root :focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.sb-topbar { flex:none; display:flex; align-items:center; justify-content:space-between; gap:16px; min-height:64px; padding:12px clamp(18px,2.5vw,32px); border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.sb-brand { display:flex; align-items:center; gap:11px; min-width:0; }
.sb-brandMark { flex:none; display:grid; place-items:center; width:36px; height:36px; border-radius:12px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-brandName { font-size:17px; font-weight:700; letter-spacing:-.01em; }
.sb-brandTag { color:var(--dsw-alias-label-secondary); font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sb-topbarActions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.sb-btn { appearance:none; display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:34px; padding:6px 13px; border:1px solid var(--dsw-alias-border-l2); border-radius:9px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); cursor:pointer; white-space:nowrap; text-decoration:none; transition:background .15s ease, border-color .15s ease; }
.sb-btn:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); border-color:var(--dsw-alias-label-secondary); }
.sb-btn:disabled { opacity:.45; cursor:not-allowed; }
.sb-btnPrimary { border-color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-brand-primary); color:var(--dsw-alias-bg-layer-1); font-weight:600; }
.sb-btnPrimary:hover:not(:disabled) { background:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); filter:brightness(1.06); }
.sb-btnDanger { color:var(--dsw-alias-state-error-primary); }
.sb-btnGhost { border-color:transparent; background:transparent; }
.sb-btnGhost:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); border-color:var(--dsw-alias-border-l1); }
.sb-btnSmall { min-height:28px; padding:3px 9px; font-size:12px; border-radius:7px; }
.sb-iconBtn { width:34px; padding:0; }
.sb-page { flex:1; min-height:0; overflow:auto; padding:clamp(22px,3.2vw,44px); }
.sb-library { max-width:1600px; margin:0 auto; width:100%; }
.sb-hero { display:flex; align-items:flex-start; justify-content:space-between; gap:24px; margin-bottom:28px; }
.sb-kicker { margin:0 0 6px; color:var(--dsw-alias-brand-primary); font-size:12px; font-weight:700; letter-spacing:.09em; text-transform:uppercase; }
.sb-title { margin:0; font-size:clamp(25px,3vw,38px); line-height:1.22; letter-spacing:-.025em; }
.sb-subtitle { margin:9px 0 0; max-width:70ch; color:var(--dsw-alias-label-secondary); }
.sb-muted { color:var(--dsw-alias-label-secondary); }
.sb-small { font-size:12px; }
.sb-courseGrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr)); gap:16px; }
.sb-courseCard { display:flex; flex-direction:column; gap:12px; min-height:210px; padding:19px; border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); box-shadow:0 1px 1px rgba(0,0,0,.03); }
.sb-courseCard:hover { border-color:var(--dsw-alias-border-l2); }
.sb-courseTop { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; }
.sb-courseTitle { margin:0; font-size:17px; line-height:1.4; }
.sb-courseDesc { margin:0; color:var(--dsw-alias-label-secondary); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.sb-progressTrack { height:7px; border-radius:99px; background:var(--dsw-alias-bg-layer-2); overflow:hidden; }
.sb-progressFill { height:100%; border-radius:inherit; background:var(--dsw-alias-brand-primary); transition:width .25s ease; }
.sb-metaRow { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-cardActions { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:auto; padding-top:4px; }
.sb-empty { display:flex; align-items:center; justify-content:center; min-height:55vh; text-align:center; padding:24px; }
.sb-emptyInner { max-width:560px; padding:34px; border:1px dashed var(--dsw-alias-border-l2); border-radius:22px; background:var(--dsw-alias-bg-layer-1); }
.sb-emptyArt { width:76px; height:76px; display:grid; place-items:center; margin:0 auto 16px; border-radius:24px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-empty h2 { margin:0 0 8px; font-size:23px; }
.sb-empty p { margin:0 0 19px; color:var(--dsw-alias-label-secondary); }
.sb-banner { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:11px 13px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-layer-2); }
.sb-bannerError { color:var(--dsw-alias-state-error-primary); border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, var(--dsw-alias-border-l1)); }
.sb-warn { color:var(--dsw-alias-state-warn-primary); }
.sb-ok { color:var(--dsw-alias-state-success-primary); }
.sb-errorText { color:var(--dsw-alias-state-error-primary); }
.sb-importGrid { display:grid; grid-template-columns:minmax(0,1fr) minmax(280px,360px); gap:20px; align-items:start; max-width:1400px; margin:0 auto; }
.sb-panel { border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); padding:18px; min-width:0; }
.sb-panel h3 { margin:0 0 10px; font-size:15px; }
.sb-stack { display:flex; flex-direction:column; gap:12px; }
.sb-row { display:flex; align-items:center; gap:9px; flex-wrap:wrap; }
.sb-field { display:flex; flex-direction:column; gap:5px; }
.sb-field > span { font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-input, .sb-textarea, .sb-select { width:100%; min-width:0; border:1px solid var(--dsw-alias-border-l2); border-radius:9px; padding:8px 10px; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); }
.sb-textarea { resize:vertical; min-height:100px; }
.sb-input:focus, .sb-textarea:focus, .sb-select:focus { border-color:var(--dsw-alias-brand-primary); outline:none; box-shadow:0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.sb-drop { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:15px; border:1px dashed var(--dsw-alias-border-l2); border-radius:13px; background:var(--dsw-alias-bg-base); }
.sb-dropActive { border-color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-base)); }
.sb-sourceItem { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:10px 0; border-bottom:1px solid var(--dsw-alias-border-l1); }
.sb-sourceItem:last-child { border-bottom:0; }
.sb-sourceName { font-weight:600; overflow-wrap:anywhere; }
.sb-pill { display:inline-flex; align-items:center; gap:5px; padding:2px 8px; border:1px solid var(--dsw-alias-border-l1); border-radius:99px; font-size:11px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-layer-2); }
.sb-progressBox { padding:14px 16px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-2); }
.sb-dot { display:inline-block; flex:none; width:8px; height:8px; border-radius:50%; background:var(--dsw-alias-state-idle-primary); }
.sb-dot.practicing { background:var(--dsw-alias-brand-primary); }
.sb-dot.mastered { background:var(--dsw-alias-state-success-primary); }
.sb-dot.weak { background:var(--dsw-alias-state-error-primary); }
.sb-previewList { display:flex; flex-direction:column; gap:8px; }
.sb-previewNode { padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-base); }
.sb-previewNode label { display:flex; align-items:flex-start; gap:8px; cursor:pointer; }
.sb-previewNode input { margin-top:4px; }
.sb-workspace { flex:1; display:flex; flex-direction:column; min-height:0; min-width:0; }
.sb-courseBar { flex:none; display:flex; align-items:center; gap:12px; padding:10px clamp(14px,2vw,24px); border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.sb-courseBarMain { flex:1; min-width:0; display:flex; align-items:center; gap:10px; }
.sb-courseBarTitle { margin:0; font-size:16px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sb-tabs { flex:none; display:flex; gap:2px; padding:0 clamp(12px,2vw,24px); border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); overflow:auto; }
.sb-tab { appearance:none; padding:10px 14px; border:0; border-bottom:2px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; white-space:nowrap; }
.sb-tab:hover { color:var(--dsw-alias-label-primary); }
.sb-tab.active { color:var(--dsw-alias-brand-primary); border-bottom-color:var(--dsw-alias-brand-primary); font-weight:600; }
.sb-tabCount { margin-left:5px; opacity:.75; font-size:11px; }
.sb-workspaceBody { flex:1; min-height:0; min-width:0; display:flex; flex-direction:column; overflow:hidden; }
.sb-paneGrid { flex:1; min-height:0; min-width:0; display:grid; overflow:hidden; }
.sb-pane { min-width:0; min-height:0; overflow:auto; padding:16px; }
.sb-mapPane { background:var(--dsw-alias-bg-base); }
.sb-centerPane { background:var(--dsw-alias-bg-base); padding:clamp(18px,2.4vw,30px); }
.sb-sourcePane { background:var(--dsw-alias-bg-layer-1); border-left:1px solid var(--dsw-alias-border-l1); padding:15px 17px; }
.sb-resizer { min-width:6px; cursor:col-resize; background:var(--dsw-alias-border-l1); border-left:2px solid var(--dsw-alias-bg-base); border-right:2px solid var(--dsw-alias-bg-base); touch-action:none; }
.sb-resizer:hover, .sb-resizer:focus-visible { background:var(--dsw-alias-brand-primary); outline-offset:-2px; }
.sb-paneHeader { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px; }
.sb-paneTitle { margin:0; font-size:13px; color:var(--dsw-alias-label-secondary); letter-spacing:.02em; }
.sb-seg { display:inline-flex; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; overflow:hidden; background:var(--dsw-alias-bg-layer-2); }
.sb-seg button { appearance:none; padding:3px 8px; border:0; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:11px; }
.sb-seg button.active { color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-1); font-weight:600; }
.sb-tree { font-size:calc(13px * var(--sb-map-zoom,1)); }
.sb-treeRoot { display:flex; align-items:center; gap:7px; font-weight:700; padding:4px 6px 8px; }
.sb-treeChildren { margin-left:10px; padding-left:10px; border-left:1px solid var(--dsw-alias-border-l1); }
.sb-treeRow { display:flex; align-items:flex-start; gap:3px; }
.sb-treeCaret { appearance:none; flex:none; width:18px; height:24px; border:0; padding:0; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.sb-treeNode { appearance:none; flex:1; min-width:0; display:flex; align-items:flex-start; gap:7px; text-align:left; border:1px solid transparent; border-radius:7px; padding:4px 6px; margin:1px 0; background:transparent; color:inherit; cursor:pointer; }
.sb-treeNode:hover { background:var(--dsw-alias-bg-layer-2); }
.sb-treeNode.active { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent); }
.sb-treeNode .sb-dot { margin-top:6px; }
.sb-treeText { min-width:0; overflow-wrap:anywhere; }
.sb-treeSub { display:block; color:var(--dsw-alias-label-secondary); font-size:.84em; line-height:1.45; margin-top:2px; }
.sb-outline { display:flex; flex-direction:column; gap:12px; }
.sb-outlineChapter { border-bottom:1px solid var(--dsw-alias-border-l1); padding-bottom:12px; }
.sb-outlineChapter:last-child { border-bottom:0; }
.sb-outlineHead { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.sb-outlinePoints { display:flex; flex-direction:column; gap:4px; margin-top:8px; }
.sb-outlinePoint { appearance:none; display:flex; align-items:flex-start; gap:7px; width:100%; text-align:left; padding:6px 8px; border:1px solid transparent; border-radius:8px; background:transparent; color:inherit; cursor:pointer; }
.sb-outlinePoint:hover { background:var(--dsw-alias-bg-layer-2); }
.sb-outlinePoint.active { border-color:var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); }
.sb-outlinePoint .sb-dot { margin-top:6px; }
.sb-cardHead { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:5px; }
.sb-cardTitle { margin:0; font-size:clamp(21px,2.2vw,28px); line-height:1.3; letter-spacing:-.02em; }
.sb-breadcrumb { margin:0 0 6px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-statusBadge { flex:none; display:inline-flex; align-items:center; gap:6px; border:1px solid var(--dsw-alias-border-l1); border-radius:99px; padding:3px 9px; font-size:12px; background:var(--dsw-alias-bg-layer-1); white-space:nowrap; }
.sb-section { margin-top:24px; }
.sb-sectionTitle { display:flex; align-items:center; gap:8px; margin:0 0 9px; font-size:14px; }
.sb-sectionTitle .sb-stepNo { display:grid; place-items:center; width:20px; height:20px; border-radius:6px; font-size:11px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-prose { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; }
.sb-summaryBox { padding:16px 18px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); }
.sb-callout { padding:11px 13px; border-left:3px solid var(--dsw-alias-brand-primary); border-radius:0 9px 9px 0; background:var(--dsw-alias-bg-layer-2); }
.sb-flow { display:flex; align-items:stretch; flex-wrap:wrap; gap:7px; margin-top:10px; }
.sb-flowItem { flex:1 1 130px; padding:9px 11px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:var(--dsw-alias-bg-layer-1); }
.sb-tableWrap { overflow:auto; margin-top:10px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; }
.sb-table { width:100%; border-collapse:collapse; min-width:360px; }
.sb-table th, .sb-table td { padding:8px 10px; border-bottom:1px solid var(--dsw-alias-border-l1); text-align:left; vertical-align:top; overflow-wrap:anywhere; }
.sb-table th { background:var(--dsw-alias-bg-layer-2); font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-table tr:last-child td { border-bottom:0; }
.sb-questionBox { padding:15px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); }
.sb-questionText { font-size:16px; font-weight:600; margin:0 0 12px; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; }
.sb-option { display:flex; align-items:flex-start; gap:9px; padding:9px 11px; margin:7px 0; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; cursor:pointer; background:var(--dsw-alias-bg-base); overflow-wrap:anywhere; }
.sb-option:hover { border-color:var(--dsw-alias-border-l2); }
.sb-option.selected { border-color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-base)); }
.sb-option input { margin-top:4px; accent-color:var(--dsw-alias-brand-primary); }
.sb-feedback { margin-top:14px; padding:13px; border:1px solid var(--dsw-alias-border-l1); border-radius:11px; background:var(--dsw-alias-bg-base); }
.sb-feedback.good { border-color:color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, var(--dsw-alias-border-l1)); }
.sb-feedback.bad { border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, var(--dsw-alias-border-l1)); }
.sb-feedbackHead { display:flex; align-items:center; gap:8px; font-weight:700; margin-bottom:5px; }
.sb-linkBtn { appearance:none; border:0; padding:0; background:transparent; color:var(--dsw-alias-brand-primary); cursor:pointer; text-align:left; text-decoration:underline; text-underline-offset:2px; overflow-wrap:anywhere; }
.sb-citation { display:inline-block; max-width:100%; margin:3px 4px 0 0; padding:2px 7px; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; font-size:11px; color:var(--dsw-alias-brand-primary); background:var(--dsw-alias-bg-layer-2); cursor:pointer; overflow-wrap:anywhere; }
.sb-flashWrap { perspective:1200px; }
.sb-flash { min-height:136px; display:flex; flex-direction:column; justify-content:center; gap:8px; padding:19px; border:1px solid var(--dsw-alias-border-l2); border-radius:15px; background:linear-gradient(135deg,color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1)); }
.sb-flashLabel { font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:var(--dsw-alias-brand-primary); }
.sb-flashText { font-size:16px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
.sb-practiceView { flex:1; min-height:0; overflow:auto; padding:clamp(20px,3.5vw,44px); }
.sb-practiceInner { width:100%; max-width:1060px; margin:0 auto; }
.sb-practiceHead { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-bottom:15px; }
.sb-practiceHead h2 { margin:0; font-size:24px; letter-spacing:-.02em; }
.sb-progressLine { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:8px; color:var(--dsw-alias-label-secondary); font-size:12px; }
.sb-reviewCard { max-width:800px; margin:0 auto; }
.sb-dueHero { display:flex; align-items:center; gap:15px; margin-bottom:17px; padding:18px; border:1px solid var(--dsw-alias-border-l1); border-radius:15px; background:var(--dsw-alias-bg-layer-1); }
.sb-dueNumber { flex:none; display:grid; place-items:center; width:65px; height:65px; border-radius:20px; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-size:27px; font-weight:750; }
.sb-ratingGrid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; margin-top:13px; }
.sb-ratingGrid .sb-btn { height:auto; min-height:56px; flex-direction:column; align-items:flex-start; white-space:normal; text-align:left; }
.sb-kv { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid var(--dsw-alias-border-l1); }
.sb-kv:last-child { border-bottom:0; }
.sb-overlay { position:absolute; inset:0; z-index:35; display:flex; background:var(--dsw-alias-bg-base); }
.sb-overlayPanel { min-width:0; min-height:0; display:flex; flex-direction:column; flex:1; overflow:hidden; }
.sb-drawerHead { flex:none; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:13px 15px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.sb-spinner { display:inline-block; width:15px; height:15px; border:2px solid var(--dsw-alias-border-l2); border-top-color:var(--dsw-alias-brand-primary); border-radius:50%; animation:sbSpin .8s linear infinite; vertical-align:middle; }
.sb-loading { display:flex; align-items:center; justify-content:center; gap:10px; min-height:220px; color:var(--dsw-alias-label-secondary); }
.sb-toast { position:absolute; z-index:80; left:50%; bottom:22px; transform:translateX(-50%); max-width:calc(100% - 30px); padding:9px 14px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; background:var(--dsw-alias-bg-overlay); box-shadow:0 8px 24px rgba(0,0,0,.18); }
.sb-hidden { display:none !important; }
.sb-closeX { appearance:none; border:0; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font-size:20px; line-height:1; padding:2px 4px; }
.sb-bullets { margin:7px 0 0; padding-left:21px; }
.sb-bullets li { margin:3px 0; overflow-wrap:anywhere; }
.sb-stepsList { margin:8px 0 0; padding:0; list-style:none; display:flex; flex-direction:column; gap:6px; }
.sb-stepsList li { display:flex; gap:8px; align-items:flex-start; }
.sb-stepDot { flex:none; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); font-size:11px; font-weight:700; }
.sb-builtinBadge { flex:none; color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
@keyframes sbSpin { to { transform:rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .sb-root *, .sb-root *::before, .sb-root *::after { animation-duration:.001ms !important; transition-duration:.001ms !important; scroll-behavior:auto !important; } }
@media (max-width: 900px) {
  .sb-importGrid { grid-template-columns:minmax(0,1fr); }
  .sb-ratingGrid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .sb-hero { flex-direction:column; }
}
@media (max-width: 560px) {
  .sb-page { padding:16px; }
  .sb-topbar { padding:10px 14px; align-items:flex-start; }
  .sb-brandTag { display:none; }
  .sb-drop { flex-direction:column; align-items:stretch; }
  .sb-courseBar { padding:8px 10px; gap:5px; }
  .sb-tabs { padding:0 6px; }
  .sb-tab { padding:9px 8px; font-size:12px; }
  .sb-pane { padding:12px; }
  .sb-centerPane { padding:16px; }
}
.sb-retellWrap { flex:1; min-height:0; width:100%; max-width:980px; margin:0 auto; padding:28px clamp(16px,4vw,46px) 48px; overflow:auto; display:flex; flex-direction:column; gap:16px; }
.sb-retellHomeBar { display:flex; align-items:flex-start; gap:10px; }
.sb-retellHero { padding:8px 0 24px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.sb-retellEyebrow { font-size:11px; font-weight:700; letter-spacing:.11em; text-transform:uppercase; color:var(--dsw-alias-brand-primary); }
.sb-retellHeroTitle { margin:8px 0 6px; font-size:clamp(34px,5vw,54px); line-height:1.08; letter-spacing:-.04em; }
.sb-retellHeroLead { margin:0 0 10px; font-size:clamp(17px,2vw,23px); font-weight:650; color:var(--dsw-alias-label-primary); }
.sb-retellTop { display:flex; align-items:flex-start; justify-content:space-between; gap:14px; }
.sb-retellTitle { margin:5px 0 0; font-size:clamp(23px,3vw,32px); line-height:1.25; letter-spacing:-.025em; }
.sb-retellPill { display:inline-flex; align-items:center; padding:5px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); font-size:12px; white-space:nowrap; }
.sb-retellClosed { display:flex; gap:10px; align-items:baseline; padding:11px 14px; border-radius:11px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, var(--dsw-alias-bg-layer-1)); color:var(--dsw-alias-label-secondary); font-size:13px; }
.sb-retellClosed strong { color:var(--dsw-alias-brand-primary); white-space:nowrap; }
.sb-retellPrompt { padding:24px; border:1px solid var(--dsw-alias-border-l1); border-radius:18px; background:var(--dsw-alias-bg-layer-1); }
.sb-retellPrompt h3 { margin:0 0 8px; font-size:clamp(20px,2.5vw,27px); line-height:1.35; }
.sb-retellPrompt p { margin-top:0; }
.sb-retellCompose { display:flex; flex-direction:column; gap:8px; padding:18px; border:1px solid var(--dsw-alias-border-l2); border-radius:18px; background:var(--dsw-alias-bg-layer-1); box-shadow:0 1px 1px rgba(0,0,0,.03); }
.sb-retellTextarea { min-height:112px !important; max-height:220px; font-size:16px; line-height:1.65; resize:vertical; }
.sb-retellComposeBar { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; }
.sb-retellEndBar { display:flex; align-items:center; flex-wrap:wrap; gap:10px; }
.sb-retellStats { display:flex; flex-wrap:wrap; gap:8px 16px; font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-retellList h3 { margin:0 0 10px; font-size:15px; }
.sb-retellPoints { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); gap:10px; }
.sb-retellPoint { display:flex; align-items:center; justify-content:space-between; gap:12px; width:100%; padding:15px 16px; text-align:left; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1); border:1px solid var(--dsw-alias-border-l1); border-radius:14px; cursor:pointer; transition:border-color .15s ease, transform .15s ease; }
.sb-retellPoint:hover:not(:disabled) { border-color:var(--dsw-alias-brand-primary); transform:translateY(-1px); }
.sb-retellPoint:disabled { opacity:.6; cursor:wait; }
.sb-retellPoint strong { display:block; font-size:15px; line-height:1.45; }
.sb-retellPointMeta { display:block; margin-top:4px; font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-retellRecent { display:flex; flex-direction:column; gap:6px; }
.sb-retellRecentRow { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:transparent; color:var(--dsw-alias-label-primary); text-align:left; cursor:pointer; }
.sb-retellRecentRow:hover { border-color:var(--dsw-alias-brand-primary); }
.sb-retellHistory { display:flex; flex-direction:column; gap:12px; }
.sb-retellAttempt { display:flex; flex-direction:column; gap:8px; padding:18px; border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
.sb-retellAttemptHead { display:flex; align-items:center; justify-content:space-between; gap:10px; }
.sb-retellAnswer { padding:12px 14px; border-left:3px solid var(--dsw-alias-border-l2); border-radius:0 9px 9px 0; background:var(--dsw-alias-bg-base); font-size:15px; line-height:1.65; }
.sb-retellFeedback { padding:15px; border-radius:12px; background:color-mix(in srgb, var(--dsw-alias-bg-layer-2) 86%, var(--dsw-alias-bg-base)); border:1px solid var(--dsw-alias-border-l1); }
.sb-retellVerdict { font-size:14px; font-weight:700; color:var(--dsw-alias-label-primary); }
.sb-retellSection { margin-top:15px; }
.sb-retellSection h4 { margin:0 0 7px; font-size:13px; letter-spacing:.02em; }
.sb-retellGap { padding:10px 11px; border:1px solid var(--dsw-alias-border-l1); border-left:3px solid var(--dsw-alias-state-warn-primary); border-radius:8px; background:var(--dsw-alias-bg-layer-1); }
.sb-retellKind { font-size:11px; font-weight:700; padding:2px 6px; border-radius:5px; color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.sb-retellGapState { font-size:11px; color:var(--dsw-alias-label-secondary); }
.sb-retellWaiting { display:flex; flex-wrap:wrap; align-items:center; gap:9px; }
.sb-retellFollowUp { padding:16px 18px; border-radius:14px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, var(--dsw-alias-bg-layer-1)); }
.sb-retellRating { display:flex; flex-direction:column; gap:8px; padding:18px; border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
.sb-retellRating h3 { margin:0; font-size:18px; }
.sb-retellRatings { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
.sb-retellDone { padding:20px; border-radius:18px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.sb-retellDone h3 { margin:0 0 6px; font-size:20px; }
.sb-retellNextDue { font-weight:650; color:var(--dsw-alias-brand-primary); }
.sb-retellWrap.sb-retellRound { max-width:980px; gap:12px; padding-bottom:18px; overflow:hidden; }
.sb-retellWrap.sb-retellRoundWide { max-width:1280px; }
.sb-retellRoundHead { flex:none; min-width:0; display:flex; flex-direction:column; gap:12px; }
.sb-retellRoundBody { flex:1; min-width:0; min-height:0; }
.sb-retellRoundBodyWide { display:grid; grid-template-columns:minmax(0,1.45fr) minmax(350px,.9fr); gap:14px; align-items:stretch; }
.sb-retellRoundBodyCompact { display:flex; flex-direction:column; gap:10px; }
.sb-retellLane { min-width:0; min-height:0; display:flex; flex-direction:column; overflow:hidden; border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
.sb-retellLaneLearner { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 3%, var(--dsw-alias-bg-layer-1)); }
.sb-retellLaneHead { flex:none; padding:9px 13px; border-bottom:1px solid var(--dsw-alias-border-l1); color:var(--dsw-alias-label-secondary); font-size:11px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
.sb-retellLaneLearner .sb-retellLaneHead { color:var(--dsw-alias-brand-primary); border-bottom-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, var(--dsw-alias-border-l1)); }
.sb-retellLaneScroll { position:relative; flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; display:flex; flex-direction:column; gap:12px; padding:11px 12px 14px; }
.sb-retellCurrentPrompt { flex:none; max-height:38%; overflow:auto; overscroll-behavior:contain; padding:11px 12px 12px; border-bottom:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.sb-retellCurrentPrompt .sb-retellFollowUp { padding:0; border:0; border-radius:0; background:transparent; }
.sb-retellLaneEmpty { margin:16px 4px; color:var(--dsw-alias-label-secondary); font-size:13px; }
.sb-retellTurn { min-width:0; }
.sb-retellTurnExaminer { align-self:flex-start; width:100%; }
.sb-retellTurnLearner { align-self:flex-end; width:min(90%,560px); padding:11px 13px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, var(--dsw-alias-border-l1)); border-radius:14px 5px 14px 14px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.sb-retellTurnHead { display:flex; align-items:baseline; flex-wrap:wrap; gap:5px 9px; margin-bottom:5px; }
.sb-retellSpeaker { color:var(--dsw-alias-brand-primary); font-size:11px; font-weight:700; letter-spacing:.06em; }
.sb-retellTurnText { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; font-size:15px; line-height:1.68; }
.sb-retellActionDock { flex:none; min-width:0; max-height:68%; overflow:auto; overscroll-behavior:contain; display:flex; flex-direction:column; gap:10px; padding:12px 12px 13px; border-top:1px solid var(--dsw-alias-border-l1); background:color-mix(in srgb, var(--dsw-alias-bg-base) 42%, var(--dsw-alias-bg-layer-1)); }
.sb-retellActionDock .sb-retellCompose { padding:0; border:0; border-radius:0; background:transparent; box-shadow:none; gap:7px; }
.sb-retellActionDock .sb-retellRating { padding:0; border:0; border-radius:0; background:transparent; }
.sb-retellRoundBodyCompact .sb-retellConversation { position:relative; flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; display:flex; flex-direction:column; gap:12px; padding:2px; }
.sb-retellRoundBodyCompact .sb-retellActionDock { max-height:min(42vh,52%); border:1px solid var(--dsw-alias-border-l2); border-radius:14px; background:var(--dsw-alias-bg-layer-1); padding:11px 12px; }
.sb-retellRoundCompact .sb-retellActionDock { padding-right:52px; }
@media (max-width: 620px) {
  .sb-retellWrap { padding:18px 14px 38px; }
  .sb-retellTop { flex-direction:column; }
  .sb-retellTop > .sb-row { justify-content:flex-start !important; }
  .sb-retellClosed { align-items:flex-start; flex-direction:column; gap:3px; }
  .sb-retellRatings { grid-template-columns:1fr; }
  .sb-retellPrompt, .sb-retellCompose, .sb-retellAttempt, .sb-retellDone { padding:15px; }
  .sb-retellTextarea { min-height:96px !important; }
}
.sb-retellTargeted { display:flex; flex-direction:column; padding:14px 16px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, var(--dsw-alias-border-l1)); border-radius:12px; background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.sb-retellTargetedBadge { display:inline-flex; align-items:center; align-self:center; padding:3px 8px; border-radius:999px; color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); font-size:11px; font-weight:700; }
.sb-retellVariant { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); }
.sb-retellVariant .sb-retellTargetedBadge { color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-retellVariantCue { margin:2px 0 0; padding:10px 12px; border-left:3px solid var(--dsw-alias-brand-primary); border-radius:0 8px 8px 0; background:var(--dsw-alias-bg-base); font-size:15px; }
.sb-retellFocus { padding:10px 12px; border-radius:9px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-base); }
.sb-misWrap { max-width:1060px; }
.sb-misCounts { display:flex; flex-wrap:wrap; gap:8px; }
.sb-misCount { display:inline-flex; align-items:center; padding:6px 11px; border-radius:999px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); font-size:12px; font-weight:650; }
.sb-misCount.needs-work { color:var(--dsw-alias-state-warn-primary); }
.sb-misCount.awaiting-check { color:var(--dsw-alias-info-primary, var(--dsw-alias-brand-primary)); }
.sb-misCount.verified { color:var(--dsw-alias-state-success-primary, var(--dsw-alias-brand-primary)); }
.sb-misEmpty { padding:28px; border:1px dashed var(--dsw-alias-border-l2); border-radius:16px; text-align:center; }
.sb-misEmpty h3 { margin:0 0 6px; }
.sb-misGroup { padding:17px; border:1px solid var(--dsw-alias-border-l1); border-radius:16px; background:var(--dsw-alias-bg-layer-1); }
.sb-misGroupHead { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:12px; }
.sb-misGroupHead h3 { margin:0 0 4px; font-size:18px; }
.sb-misCards { display:flex; flex-direction:column; gap:10px; }
.sb-misCard { display:flex; flex-direction:column; gap:10px; padding:15px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-base); }
.sb-misCard.verified { background:var(--dsw-alias-bg-layer-1); }
.sb-misCardHead { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
.sb-misStatus { display:inline-flex; padding:2px 7px; border-radius:6px; font-size:11px; font-weight:700; color:var(--dsw-alias-label-secondary); background:color-mix(in srgb, var(--dsw-alias-label-secondary) 11%, transparent); }
.sb-misStatus.needs-work { color:var(--dsw-alias-state-warn-primary); background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); }
.sb-misStatus.awaiting-check { color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }
.sb-misStatus.verified { color:var(--dsw-alias-state-success-primary, var(--dsw-alias-brand-primary)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent); }
.sb-misPoint { font-size:15px; font-weight:600; line-height:1.6; }
.sb-misDetails { font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-misDetails summary { cursor:pointer; user-select:none; }
.sb-misAnswer { margin:7px 0 4px; padding:9px 11px; border-left:3px solid var(--dsw-alias-border-l2); border-radius:0 8px 8px 0; background:var(--dsw-alias-bg-layer-2); font-size:14px; line-height:1.6; }
.sb-misExaminer { display:flex; align-items:center; gap:7px; font-size:12px; color:var(--dsw-alias-label-secondary); }
.sb-misBadge { display:inline-flex; align-self:flex-start; padding:2px 7px; border-radius:6px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); color:var(--dsw-alias-brand-primary); font-size:11px; font-weight:700; }
.sb-misDelayedEvidence { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, var(--dsw-alias-border-l1)); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.sb-misDelayedBadge { color:var(--dsw-alias-brand-primary); background:color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.sb-misEvidence { padding:12px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, var(--dsw-alias-border-l1)); border-radius:10px; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }
.sb-misEvidenceHead { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
.sb-misNoEvidence { border-style:dashed; background:var(--dsw-alias-bg-base); }
.sb-misVerifiedMeta { display:flex; flex-direction:column; gap:3px; font-size:13px; }
.sb-misActions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding-top:4px; }
.sb-misArchive { padding:15px 17px; border:1px solid var(--dsw-alias-border-l1); border-radius:14px; background:var(--dsw-alias-bg-layer-1); }
.sb-misArchive > summary { cursor:pointer; font-weight:650; }
.sb-misArchive[open] > summary { margin-bottom:7px; }
@media (max-width: 620px) {
  .sb-misGroupHead { flex-direction:column; }
  .sb-misGroup { padding:12px; }
  .sb-misCard { padding:12px; }
}
.sb-heroActions { display:flex; align-items:center; justify-content:flex-end; flex-wrap:wrap; gap:8px; }
.sb-emptyActions { justify-content:center; }
.sb-archiveOverlay { position:fixed; inset:0; z-index:1200; display:flex; align-items:center; justify-content:center; padding:18px; background:rgba(4,10,24,.74); backdrop-filter:blur(5px); }
.sb-archiveModal { display:flex; flex-direction:column; width:min(900px,100%); max-height:calc(100vh - 36px); min-height:0; overflow:hidden; border:1px solid var(--dsw-alias-border-l2); border-radius:18px; background:var(--dsw-alias-bg-base); box-shadow:0 24px 80px rgba(0,0,0,.4); }
.sb-archiveHead { flex:none; display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:20px 22px 15px; border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.sb-archiveHead h2 { margin:0; font-size:clamp(22px,2.5vw,29px); line-height:1.25; }
.sb-archiveHead .sb-kicker { margin-bottom:4px; }
.sb-archiveSubtitle { margin:6px 0 0; max-width:70ch; color:var(--dsw-alias-label-secondary); }
.sb-archiveBody { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:18px 22px; display:flex; flex-direction:column; gap:14px; }
.sb-archiveNotice { display:flex; flex-direction:column; gap:2px; padding:11px 13px; border-left:3px solid var(--dsw-alias-brand-primary); border-radius:0 10px 10px 0; background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1)); font-size:13px; }
.sb-archiveNotice span { color:var(--dsw-alias-label-secondary); }
.sb-archiveSuccess { padding:11px 13px; border:1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, var(--dsw-alias-brand-primary)) 45%, var(--dsw-alias-border-l1)); border-radius:10px; background:color-mix(in srgb, var(--dsw-alias-state-success-primary, var(--dsw-alias-brand-primary)) 8%, var(--dsw-alias-bg-layer-1)); }
.sb-archivePathRow { display:flex; align-items:flex-start; gap:9px; margin-top:8px; flex-wrap:wrap; }
.sb-archivePath { flex:1; min-width:min(100%,240px); padding:6px 8px; border-radius:6px; background:var(--dsw-alias-bg-base); font-size:12px; overflow-wrap:anywhere; user-select:all; }
.sb-archiveGrid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.sb-archiveCard { display:flex; flex-direction:column; gap:9px; padding:15px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); }
.sb-archiveCard h3, .sb-archivePreview h3, .sb-archiveUndo h3 { margin:0; font-size:15px; }
.sb-archiveCard p { margin:0; color:var(--dsw-alias-label-secondary); }
.sb-archiveCardActions { margin-top:auto; padding-top:5px; display:flex; flex-wrap:wrap; gap:8px; }
.sb-archiveFine { line-height:1.6; }
.sb-archivePreview { display:flex; flex-direction:column; gap:13px; padding:16px; border:1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 42%, var(--dsw-alias-border-l1)); border-radius:14px; background:var(--dsw-alias-bg-layer-1); }
.sb-archivePreviewHead { display:flex; align-items:flex-start; justify-content:space-between; flex-wrap:wrap; gap:8px; }
.sb-archivePreviewHead p { margin:4px 0 0; overflow-wrap:anywhere; }
.sb-archiveCompare { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.sb-archiveSide { min-width:0; padding:12px; border:1px solid var(--dsw-alias-border-l1); border-radius:10px; background:var(--dsw-alias-bg-base); }
.sb-archiveSide h4 { margin:0 0 8px; font-size:13px; }
.sb-archiveIncoming { border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 34%, var(--dsw-alias-border-l1)); }
.sb-archiveStats { display:flex; flex-wrap:wrap; gap:6px; }
.sb-archiveCourses { display:flex; flex-direction:column; gap:7px; margin-top:10px; }
.sb-archiveCourse { padding-top:7px; border-top:1px solid var(--dsw-alias-border-l1); }
.sb-archiveCourseName { display:flex; align-items:flex-start; justify-content:space-between; gap:7px; font-size:13px; overflow-wrap:anywhere; }
.sb-archiveCourseMeta { margin-top:3px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; }
.sb-archiveWarning { margin:0; padding:9px 11px; border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); color:var(--dsw-alias-state-warn-primary); font-size:13px; }
.sb-archiveConfirmActions { display:flex; align-items:center; justify-content:flex-end; flex-wrap:wrap; gap:8px; }
.sb-archiveUndo { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; padding:14px 16px; border:1px solid var(--dsw-alias-border-l1); border-radius:13px; background:var(--dsw-alias-bg-layer-1); }
.sb-archiveUndo > div { flex:1; min-width:min(100%,260px); }
.sb-archiveUndo p { margin:4px 0 0; }
.sb-archiveFoot { flex:none; display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 22px; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
@media (max-width: 620px) {
  .sb-hero { flex-wrap:wrap; gap:14px; }
  .sb-heroActions { justify-content:flex-start; }
  .sb-archiveOverlay { padding:8px; }
  .sb-archiveModal { max-height:calc(100vh - 16px); border-radius:14px; }
  .sb-archiveHead { padding:15px 14px 12px; }
  .sb-archiveBody { padding:13px 14px; }
  .sb-archiveGrid, .sb-archiveCompare { grid-template-columns:minmax(0,1fr); }
  .sb-archiveFoot { padding:10px 14px; flex-wrap:wrap; }
}
`
