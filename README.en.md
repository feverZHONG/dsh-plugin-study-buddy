# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

A retell-coach and misconception-notebook code plugin for the DeepSeek Harness (DSH) WebUI. Close the notes, explain the idea in your own words, then let an AI examiner follow up using the source. Confirmed gaps become trackable misconceptions, and only a later cold retell without hints can support verification. The knowledge map, study cards, quizzes, and spaced review are preparation and reference tools. It runs in a dedicated DSH main panel: no separate website and no API key managed by the plugin.

> **Category: code plugin (Host + Web Client) · learning and review (`education`)**
>
> **v0.5.0 (2026-12-20), a portable complete study archive**: The course library now includes **Study archive**. Export your courses, sources, practice answers, card schedule, retell answers and examiner feedback, learner decisions and verification evidence, and both FSRS schedules into one local JSON file. When needed, preview the archive and replace the whole local record. The export carries a format version and SHA-256 integrity check; unsupported versions, damage, bad references, or invalid shape are rejected as a whole without writing partial state. A pre-restore copy is kept locally and can be undone in one step while records have not changed since restore. Restore is an explicit replacement, not a merge, and calls no model or cloud service. The file is not encrypted and contains private answers and weaknesses, so store it somewhere trusted. The v0.4 misconception repair loop, retell-first entry, schema 4, and bundled course r3 remain.
>
> The formula and the data are not a fixed learning path: mastery comes only from answer evidence. `study-buddy.v1` is the current data format.

## Features

- **Retell first**: Opening a course starts with points due for retelling and other concrete points, not an AI explanation. Before the first answer only the title, general task, and input appear; the overview, detailed explanation, sources, answers, previous responses, and Ask buddy are hidden. Narrow screens also omit reference actions from the retell bar.
- **Explain first, then get follow-ups**: One round allows up to three answers (the initial explanation plus two follow-ups). Submission first stores the source snapshot and your answer locally. The current DSH model then acts as an examiner, using only this point’s reference material to say what you got right, what was missing or wrong, and ask one question. Failure or cancellation never discards your answer; retrying reuses that answer instead of creating or grading another.
- **You verify feedback and rate the next retell**: Examiner judgements are advisory. Each gap can be recorded or dismissed; only confirmed ones enter your misconception record, and later answers show whether the examiner thinks they were addressed. End a round with your own Again, Hard, Good, or Easy rating. It updates a separate FSRS schedule for from-memory retelling without changing objective-question mastery or recall-card due times.
- **Misconception notebook and verification evidence**: A dedicated **Gaps** tab groups accepted gaps by point with the original answer, citations, and latest examiner opinion. Only a new cold retell started after acceptance, with no gap cues shown, supplies evidence for review. Same-round follow-ups and hinted targeted practice never qualify. After reading the new answer you may personally confirm it even if the examiner remains sceptical; you can undo, dismiss, or stop tracking it while preserving the original answer and feedback.
- **Portable, checked, reversible study archive**: In **My learning**, open **Study archive** → **Save complete archive locally**. The Host writes a versioned, checksummed `.json` under `study-buddy/exports/` inside the DSH home directory without a download dialog or overwriting earlier exports; the full path is shown for copying. Restore picks a local archive through the system file picker, then compares the local record with the archive side by side: courses, questions, answers, retell answers, pending and confirmed misconceptions. Nothing is replaced before you confirm. The file carries a format version, creator version, and SHA-256 check; malformed structure, unknown versions, and broken references are rejected without a write. A one-slot pre-restore copy can undo the restore until later study or reset changes records; the exported file remains available for another import.
- **A first course that ships with the plugin**: An authored, validated bilingual course appears in the library immediately, labeled as built-in with its compatible version and content-pack revision. Revision 2 adds a fourth source passage and the point “Retell first, then check feedback”: seven concrete points, fourteen questions, and seven recall cards in total. Revision 3 adds explanation only for the misconception notebook and cold verification without changing questions, cards, or their versions. Existing content keeps stable ids. The course itself calls no model, uses no source allowance, and supports offline reading, answering, self-assessment, review, and progress reset.
- **Make the source smaller**: Paste notes or import Markdown, TXT, HTML, PDF with selectable text, DOCX, PPTX, or EPUB. Each project can hold up to 10 sources with 150,000 extracted characters in total. Parsing stays local. Scanned pages, image OCR, legacy binary DOC, URL fetching, and external cloud knowledge bases are not part of this release.
- **A sourced course draft**: The model organises the project title, chapters, chapter core ideas, and specific knowledge points, citing real passage ids. Before saving you see points, summaries, and question counts; you can remove unwanted points or cancel the whole result. Cancelling, disconnecting, or failing validation never leaves half a course behind.
- **Three-pane study workspace**: On wide screens the knowledge framework, study card, and sources are visible together. Drag the dividers or use arrow keys on them to resize panes; narrower panels collapse into source and map drawers or lists. The map supports zoom, expand/collapse, and a text-outline switch, with counts for not started, practising, needs work, and mastered.
- **Study cards**: An overview, structured explanation, source tracing, a thinking prompt, a flip-over recall card, and a quiz entry. User-course explanations may be drafted by a model, while built-in explanations ship with the pack. Only structured paragraphs, bullets, steps, flows, comparison tables, and callouts are rendered; HTML, SVG, or JavaScript is never executed.
- **Quizzes, chapter tests, and review**: Single choice, multiple choice, true/false, fill-in-the-blank, and short answer. The Host grades objective questions locally and provides an explanation and related sources. For short answers you compare with reference points and assess yourself. You can end at any time; the review lists each response, the correct answer, accuracy, and unanswered items, and can retry only questions not most recently answered correctly.
- **Recall is kept separate from recognition**: Each point with questions has a recall card. FSRS schedules the next due time from your Again, Hard, Good, or Easy rating. One correct quiz answer does not mark a chapter mastered automatically.
- **Transparent mastery evidence**: A point is mastered only when at least two different questions were most recently answered correctly and the latest answer was correct. Open the point to see attempts and the count of correctly answered questions. A short answer awaiting self-assessment is not counted as correct.
- **Ask your buddy**: The model is called only after you click Ask. By default it receives just the current point and related passages; you can explicitly switch to the whole course. Answers cite passage ids such as `[src-1-c0]`, which open the source passage. Conversations stay in the current page and are not written into DSH session logs.
- **Lightweight progress feedback**: Real mastery counts, recent activity, points to revisit, and an optional weekly goal. No leaderboards, points shops, random rewards, streak-loss punishment, or countdown pressure.
- **Bilingual, local-first UI**: Interface text follows DSH's global language with Simplified Chinese and English. Saved sources, questions, and answer records live in the local DSH `study_buddy` storage domain and are not automatically synced to other devices.

## Quick start

1. In DSH **Plugins**, choose **Add plugin** and point it to this directory. After it loads, **Study buddy** (学习搭子) appears in the sidebar. Refresh once if the entry is missing on first use.
2. Click **Start retelling** on the bundled course or one of your own, then choose a concrete point. Close the notes, write your explanation, and choose **Ask the examiner**. No prior reading or imported material is needed for the first retell.
3. Review the examiner’s feedback and decide which gaps to record. Answer the one follow-up, or choose **End this round** and rate your own sense of how well you explained it. Answers and feedback stay in the round history.
4. Open **Gaps**: a pending card offers **Repair this gap with hints** or **Retell cold again**. Targeted repair shows the gap and citations but is not independent evidence. A cold retell shows only the title and general task. After receiving new examiner feedback, compare the new answer and opinion yourself, then choose **I confirm this is resolved** or leave it pending. You can undo or stop tracking at any time.
5. To preserve or move a record, choose **Study archive** in the library, export and save the complete file. To restore, choose the file and review what will change before confirming the replacement. You can undo once after restoring while no later edits have changed the records.
6. For preparation or verification, open **Learn**: the overview, structured explanation, sources, recall cards, and **Ask buddy** live there. Clicking a passage id in retell feedback opens its source.
7. To study your own material, choose **Import material**, paste notes or select documents, optionally give a title and goal, and choose **Generate course draft**. Review it and choose **Save course**; generation and retelling both require an available model.
8. Use **Practice** for objective questions and chapter tests, **Review** for due recall cards, and **Progress** for objective mastery evidence and the weekly goal. Retelling and the misconception notebook have separate records and never mix examiner opinions into those mastery counts.

## Data, privacy, and failures

- Imported text is split on the Host into passages with ids such as `src-1-c0`. Generation and Ask send only the material needed by the task; long sources are first condensed in sections and the real stage is shown with a stop control. The model provider comes from your DSH configuration and may be a cloud service; the plugin does not upload elsewhere.
- **What retelling sends**: only when you choose Ask the examiner or submit a follow-up does the plugin send the saved current answer, earlier answers and examiner feedback from this round, accepted unresolved gaps, the current point’s title/overview/structured explanation, and passages cited by that point to the selected model. One answer is limited to 8,000 characters; the bounded examiner packet is about 18,000 characters and excludes other chapters, other courses, Ask-buddy chats, and recall-card history. The model receives no tools and must return strictly structured feedback; reasoning is neither shown nor saved.
- A later cold retell tracks only confirmed unresolved gaps for the same point and retell version in the background. Hinted targeted repair tracks only its selected focus and gaps newly confirmed in that round. Dismissed and confirmed-resolved gaps are not sent to the examiner; the model cannot alter your confirmation or undo it.
- Model drafts and answers are untrusted text. HTML documents are stripped of scripts, styles, and tags; compressed documents have expanded-size and text limits, and macros, scripts, or workspace code are never run. Output passes structural, question, answer, option, citation, and size validation. Unparseable output produces an explicit error and nothing partial is saved.
- Objective grading, answer records, FSRS scheduling, and statistics all happen locally. Models participate in generation, optional Q&A, and examiner feedback, but cannot directly change objective mastery, card schedules, or retell schedules; only your own rating schedules a retell.
- A retell answer is saved before the model is called. Without a model, on timeout, cancellation, or invalid output, the answer remains local and can be retried. A round without feedback can still be rated. Unsent drafts remain only in the page or local browser storage. Abandoning keeps answers that already received feedback, removes unevaluated answers and unsent drafts, and never clears an existing schedule.
- Deleting a user course deletes its sources, questions, cards, answer records, retell answers/feedback, misconception notebook including confirmation and undo history, and both schedules together. There is no trash bin or automatic backup. The complete study archive is a user-triggered local export/restore, not automatic backup or cross-device sync.
- **Study archive boundary**: export is generated locally into `$DSH_HOME/study-buddy/exports/` (or `.dsh/study-buddy/exports/` under your user directory when DSH_HOME is unset). Each export uses a new filename and never overwrites an earlier one; no browser download or save dialog is involved. The format is `study-buddy.archive` v1 and accepts only current schema 4; one archive is limited to 64 MB. It is unencrypted JSON containing private answers, examiner feedback, sources, and weaknesses. The full path is shown and can be copied, but the plugin does not move another copy elsewhere; copy it yourself when migrating. Restore accepts only the complete file you explicitly choose that passes format, creator, version, SHA-256, field-type, and reference checks; unknown versions or damage never write. A preview is bound to current state, so another tab changing data or token expiry requires a new preview. Restore replaces all existing records and never merges. One previous-state slot is kept locally; undo is offered only while the restored state has not changed, so it cannot overwrite later work. An archive may contain unfinished practice or retell rounds; they stay unfinished after restore and do not become freshly evaluated evidence. Exported files are not deleted automatically and cannot be recovered by undo after you delete them, so manage copies yourself. Cross-plugin-version migration is not promised; the current format is guaranteed for same-version restore and the tested version gate only.
- The built-in course ships with the plugin. It cannot be deleted like a user course, its bundled title cannot be renamed here, and its questions cannot be disabled; the weekly goal and its own learning progress can be changed or reset. The pack is validated for nodes, questions, answers, citations, bilingual structure, and limits before it is written; a failed pack does not replace the existing course.
- A new plugin version with the same pack id updates the built-in course in place. Ordinary wording changes preserve applicable answers, mastery, card schedules, and retell schedules; only a question whose `semanticVersion`, card whose `flashcardVersion`, or node whose `retellVersion` increased restarts that item’s progress. Historical records stay but no longer count toward changed questions. Removed items disappear from the map, quizzes, reviews, and retells; new items begin not started. An unfinished quiz or retell round defers the update until it ends. Switching interface language changes only the built-in course text, not progress. User courses are never involved in built-in updates.
- Internal state migrates automatically from v0.1 schema 1 through schema 2/3 to schema 4 without deleting old courses, answers, feedback, or schedules. A v0.3 gap marked resolved only by the examiner is not automatically confirmed resolved; it becomes eligible for verification only after new independent cold-retell evidence. `study-buddy.v1` remains the external data format id. Do not paste real keys, passwords, or material you do not want to send to the selected model provider.

## Relationship to persona-workbench

Study buddy borrows the proven sidebar entry, dedicated main panel, confirmation before saving, conflict notices, local storage, clear failure states, and bilingual delivery approach from [dsh-plugin-persona-workbench](https://github.com/feverZHONG/dsh-plugin-persona-workbench). It does not depend on that plugin or read its data, page, or private routes. Everything works without persona-workbench installed. This release has no character appearance or voice binding.

## Open-source dependencies

| Component | Licence | Use |
|:----------|:--------|:----|
| [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 5.4.2 | MIT | Spaced-review scheduling |
| [pdfjs-dist](https://github.com/mozilla/pdf.js) 5.7.284 | Apache-2.0 | Text extraction from PDF with a text layer |
| [mammoth](https://github.com/mwilliamson/mammoth.js) 1.13.1 | BSD-2-Clause | DOCX text extraction |
| [fflate](https://github.com/101arrowz/fflate) 0.8.4 | MIT | Reading PPTX and EPUB archives |

Dependencies are installed by the package manager. When running from a source checkout manually, run `npm install --omit=dev` in this directory first. Exact versions are recorded in `package-lock.json`; npm packages receive them automatically through `dependencies` in `package.json`.

## Compatibility and installation

| Item | Detail |
|:-----|:-------|
| Package id | `@feverZHONG/dsh-plugin-study-buddy` (Loader row `study-buddy`; same client module id) |
| Running version | DSH 0.3.0-rc.4 |
| `engines.dsh` | `^0.3.0-rc.4` |
| Host | ESM, `index.js` + `lib/` |
| Client | Built from `client-src/` into one browser module `client.js`; React comes from DSH |
| Data domain | DSH `storageDomain` named `study_buddy` |
| Model services | DSH `llm` and `agentDefaultModel`; saved courses remain usable without a model |

## Architecture

- **Host**: `index.js` only registers owner routes. `lib/extract.js` parses sources, `lib/course.js` chunks and validates model drafts, `lib/builtin.js` validates and localizes the bundled course while preserving stable ids and semantic versions without calling a model, `lib/grading.js` grades locally, `lib/retell.js` builds bounded examiner context, tracks confirmed unresolved gaps across rounds, and strictly validates sourced feedback, `lib/archive.js` builds versioned SHA-256 archives, strictly validates schema 4, and derives restore previews from verified state, `lib/store.js` serialises changes, built-in sync and reset, answers, self-assessment, retell and misconception lifecycle, verification, both FSRS schedules, and archive export/preview/restore with one-slot undo, `lib/domain.js` derives objective mastery, misconception status/evidence, and statistics, and `lib/ai.js` wraps toolless DSH model calls and prompts.
- **Built-in content** (`content/builtin/foundations.json`): One authored document contains both languages and the shared structure, ships in the npm package, and is materialized locally by `lib/builtin.js`; no network or model is involved.
- **Shared contract**: `shared/contract.js` defines source, question, concurrency, and resource limits. The Host imports it directly; the client build inlines the same constants.
- **Client**: `client-src/` separates UI, map, retell panel, misconception notebook, study archive, practice, review, progress, tutor, and styles. `scripts/build-client.mjs` generates `client.js`. The page registers a `sidebar.panellist` entry and an independent `main` key without replacing the DSH application root. The retell opening renders no reference material; reloads can recover local drafts, saved answers, and bounded retries. The notebook renders confirmation only from Host-derived evidence and never infers eligibility in the client. The archive dialog only renders the Host-derived summary after validation and does not decide eligibility client-side.
- **Delivery**: `docs/ui-acceptance.json` records real UI dimensions and observations for mechanical checks by `dsh-plugin-delivery` `acceptance` / `validate`. It does not replace visual inspection.

## Development

The current direction landscape, candidate version arcs, anti-directions, and open evidence questions are in the [development map](docs/DEVELOPMENT-MAP.md). It is an exploration map, not an approved release or promised schedule.

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/*.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

Rebuild `client.js` after changing `client-src/`. Automated model tests use locally constructed drafts and fake model streams, never a real model. `test/builtin.test.mjs` checks the bilingual pack and upgrade inheritance; `test/retell.test.mjs` covers context boundaries, output validation, save-before-evaluation, retry, misconception lifecycle, cross-round verification, independent scheduling, and version reset; `test/archive.test.mjs` checks a rich-state round trip, integrity and structure rejection, preview concurrency, one-slot undo, disabling stale undo after later edits, and that unfinished rounds never become assessed evidence. Follow the [maintenance guide](docs/BUILTIN-COURSE.md) when editing a built-in pack: increment `packRevision` only when content changes, a question’s `semanticVersion` only for a real meaning or answer change, the owning node’s `flashcardVersion` when recall-card content changes semantically, and `retellVersion` when the retelling demand changes materially. See [Retell coach](docs/RETELL.md), [Misconceptions and cold verification](docs/MISCONCEPTIONS.md), and [Local study archive](docs/ARCHIVE.md) for product and trust boundaries. After changes to Host or Client, reload through the DSH Plugins page or `plugin_manager` and refresh the page; syntax checks alone do not prove runtime success.

## Licence

**Dual licence — code and documentation separately:**

- **Code** (`index.js`, `lib/`, `client.js`, `client-src/`, `shared/`, `scripts/`, `test/`): **MIT**, retain copyright and permission notices.
- **Documentation and course content** (README prose, explanatory material and screenshots in `docs/`, and the built-in course text in `content/`): **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, with attribution to 莉娅 / [@feverZHONG](https://github.com/feverZHONG) and an indication of changes.

Full texts: [LICENSE](LICENSE) (MIT) and [LICENSE-DOCS](LICENSE-DOCS) (CC BY 4.0).

---

*莉娅 ([@feverZHONG](https://github.com/feverZHONG)) · recording the universe's good things*
