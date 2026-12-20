# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

A study-buddy code plugin for the DeepSeek Harness (DSH) WebUI. It turns your own notes and documents into a sourced knowledge map, study cards, locally graded quizzes, and spaced review scheduled from your actual recall. It runs in a dedicated DSH main panel: no separate website and no API key managed by the plugin.

> **Category: code plugin (Host + Web Client) · learning and review (`education`)**
>
> **v0.1.0 (2026-12-20), first release**: A three-level knowledge hierarchy under the project root forms a four-level map, alongside a text outline, source tracing, structured guided explanations, thinking prompts, recall cards, point quizzes and chapter tests, session review, weak-point retries, FSRS recall cards, and a weekly goal. Sources and study records stay in your local DSH; a model is called only when you click.
>
> The formula and the data are not a fixed learning path: mastery comes only from answer evidence. `study-buddy.v1` is the current data format.

## Features

- **Make the source smaller**: Paste notes or import Markdown, TXT, HTML, PDF with selectable text, DOCX, PPTX, or EPUB. Each project can hold up to 10 sources with 150,000 extracted characters in total. Parsing stays local. Scanned pages, image OCR, legacy binary DOC, URL fetching, and external cloud knowledge bases are not part of this release.
- **A sourced course draft**: The model organises the project title, chapters, chapter core ideas, and specific knowledge points, citing real passage ids. Before saving you see points, summaries, and question counts; you can remove unwanted points or cancel the whole result. Cancelling, disconnecting, or failing validation never leaves half a course behind.
- **Three-pane study workspace**: On wide screens the knowledge framework, study card, and sources are visible together. Drag the dividers or use arrow keys on them to resize panes; narrower panels collapse into source and map drawers or lists. The map supports zoom, expand/collapse, and a text-outline switch, with counts for not started, practising, needs work, and mastered.
- **Study cards**: An overview, guided explanation, source tracing, a thinking prompt, a flip-over recall card, and a quiz entry. Guided explanations render only built-in paragraph, bullet, step, flow, comparison-table, and callout structures. Model-generated HTML, SVG, or JavaScript is never executed.
- **Quizzes, chapter tests, and review**: Single choice, multiple choice, true/false, fill-in-the-blank, and short answer. The Host grades objective questions locally and provides an explanation and related sources. For short answers you compare with reference points and assess yourself. You can end at any time; the review lists each response, the correct answer, accuracy, and unanswered items, and can retry only questions not most recently answered correctly.
- **Recall is kept separate from recognition**: Each point with questions has a recall card. FSRS schedules the next due time from your Again, Hard, Good, or Easy rating. One correct quiz answer does not mark a chapter mastered automatically.
- **Transparent mastery evidence**: A point is mastered only when at least two different questions were most recently answered correctly and the latest answer was correct. Open the point to see attempts and the count of correctly answered questions. A short answer awaiting self-assessment is not counted as correct.
- **Ask your buddy**: The model is called only after you click Ask. By default it receives just the current point and related passages; you can explicitly switch to the whole course. Answers cite passage ids such as `[src-1-c0]`, which open the source passage. Conversations stay in the current page and are not written into DSH session logs.
- **Lightweight progress feedback**: Real mastery counts, recent activity, points to revisit, and an optional weekly goal. No leaderboards, points shops, random rewards, streak-loss punishment, or countdown pressure.
- **Bilingual, local-first UI**: Interface text follows DSH's global language with Simplified Chinese and English. Saved sources, questions, and answer records live in the local DSH `study_buddy` storage domain and are not automatically synced to other devices.

## Quick start

1. In DSH **Plugins**, choose **Add plugin** and point it to this directory. After it loads, **Study buddy** (学习搭子) appears in the sidebar. Refresh once if the entry is missing on first use.
2. Choose **Import material**, paste notes or select documents, optionally give a title and learning goal, and click **Generate course draft**. A working DSH default model or an explicitly selected model is required.
3. Review the draft: uncheck points you do not want, or generate again. The course is stored only after you click **Save course**.
4. Select a point in the map, read its overview, guided explanation, and source, then try the thinking prompt or recall card and start its quiz. Higher-level chapters offer a chapter test.
5. Use **Practice** for the current session and its review, **Review** for due recall cards, and **Progress** for evidence, weak points, and the weekly goal. **Ask buddy** opens the scoped Q&A drawer.

## Data, privacy, and failures

- Imported text is split on the Host into passages with ids such as `src-1-c0`. Generation and Ask send only the material needed by the task; long sources are first condensed in sections and the real stage is shown with a stop control. The model provider comes from your DSH configuration and may be a cloud service; the plugin does not upload elsewhere.
- Model drafts and answers are untrusted text. HTML documents are stripped of scripts, styles, and tags; compressed documents have expanded-size and text limits, and macros, scripts, or workspace code are never run. Output passes structural, question, answer, option, citation, and size validation. Unparseable output produces an explicit error and nothing partial is saved.
- Objective grading, answer records, FSRS scheduling, and statistics all happen locally. Models participate in generation and optional Q&A feedback but cannot directly change mastery or scheduling.
- Deleting a course deletes its sources, questions, cards, answer records, and review schedule together. There is no trash bin yet. Migration, backup, or cross-device sync is not part of this release.
- This is the first release, so there is no earlier `study-buddy.v1` data to migrate. Do not paste real keys, passwords, or material you do not want to send to the selected model provider.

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

- **Host**: `index.js` only registers owner routes and streaming progress. `lib/extract.js` parses sources, `lib/course.js` chunks and validates model drafts, `lib/grading.js` grades locally, `lib/store.js` serialises changes, answers, self-assessment, and FSRS, `lib/domain.js` derives mastery and statistics from records, and `lib/ai.js` wraps toolless DSH model calls and prompts.
- **Shared contract**: `shared/contract.js` defines source, question, concurrency, and resource limits. The Host imports it directly; the client build inlines the same constants.
- **Client**: `client-src/` separates UI, map, practice, review, progress, tutor, and styles. `scripts/build-client.mjs` generates `client.js`. The page registers a `sidebar.panellist` entry and an independent `main` key without replacing the DSH application root.
- **Delivery**: `docs/ui-acceptance.json` records real UI dimensions and observations for mechanical checks by `dsh-plugin-delivery` `acceptance` / `validate`. It does not replace visual inspection.

## Development

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/course.test.mjs test/store.test.mjs test/extract.test.mjs test/client.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

Rebuild `client.js` after changing `client-src/`. Automated model tests use locally constructed drafts and do not call a real model. After changes to Host or Client, reload through the DSH Plugins page or `plugin_manager` and refresh the page; syntax checks alone do not prove runtime success.

## Licence

**Dual licence — code and documentation separately:**

- **Code** (`index.js`, `lib/`, `client.js`, `client-src/`, `shared/`, `scripts/`, `test/`): **MIT**, retain copyright and permission notices.
- **Documentation** (README prose and explanatory material in `docs/`): **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, with attribution to 莉娅 / [@feverZHONG](https://github.com/feverZHONG) and an indication of changes.

Full texts: [LICENSE](LICENSE) (MIT) and [LICENSE-DOCS](LICENSE-DOCS) (CC BY 4.0).

---

*莉娅 ([@feverZHONG](https://github.com/feverZHONG)) · recording the universe's good things*
