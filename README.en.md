# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

A narrative-reading and retell-coach code plugin for the DeepSeek Harness (DSH) WebUI. Read a book up to a resting point, close it, retell the idea in your own words, then let an AI examiner follow up using the source. An optional companion only reads alongside you; a mentor only helps you review after a round ends. Keep the gaps you accept on this machine, and use only a later cold retell without hints as evidence for your own verification. It runs in a dedicated DSH main panel with no separate website and no plugin-managed API key.

> **Category: code plugin (Host + Web Client) · learning and review (`education`)**
>
> **v1.3.0 (2026-12-21), examiner voice layer**: examiner type, strictness, and grading protocol are unchanged. A separate **character-voice pass** now exists: the scoring call still uses only the fixed examiner prompt and receives no persona. After scoring and validation succeed, if an Examiner presentation role is selected, an asynchronous voice pass rewrites the already frozen overview/strengths/gaps/followUp using the character’s forms of address and style. Structure, counts, gap ids, citation-bearing fields, and follow-up existence are validated; failure or timeout falls back to neutral feedback. Feedback cards can expand **Show neutral original**. Voice output is cached only in local localStorage, never in evidence or the archive; deleting/resetting a course clears it.
>
> **Previous release · v1.2.0 (2026-12-21), companion and mentor tuning**: the companion gains an optional **Reading coach** mode (default remains Pure companion): it may explain the currently displayed chapter, answer factual questions, give low-stakes comprehension checks, and offer a brief retelling outline after inviting your own points. It still appears only on Pages, never reads hidden evidence, never grades formally, and never ghost-writes a full retelling. Mentor context can **add the current chapter** (default remains examiner-reference only), and an ongoing `targeted` practice round with an assessed answer can now be reviewed; `cold`/`variant` rounds still require completion and self-rating. A third **Examiner presentation** slot adds an optional name/avatar to feedback cards, while the examiner core, structured output, citation validation, and write permissions are unchanged. Roles and modes live locally in `roles.v2`; schema 5, archive v2, and r5 are unchanged.
>
> **Previous release · v1.1.1 (2026-12-21), reading position and state fixes**: the shelf remembers the last opened book and the page bookmark; with a saved bookmark the primary action says **Continue reading**, and reopening returns to the saved page (an active retell still takes priority). Journey now marks only assessed independent retells as retold and marks hinted repair as practised, not independent evidence. The daily-step choice is remembered instead of behaving like a dead control. A failed reading action is brought into view on the same screen. Deleting a course or resetting the bundled course also clears its local companion/mentor conversations, bookmark, and daily-step preference (the reset confirmation says so). Evidence rules, role visibility, and prompts are unchanged.
>
> **Previous release · v1.1.0 (2026-12-21), narrative reading release**: the main interface now has **Pages, Retell, Notes, Journey, Knowledge map, Practice, Review**. The reading stage keeps original chapters and a collapsible margin board; closing the book at a resting point starts a cold retell. Two separate optional role dialogues are new: a **companion** only accompanies reading, while a **mentor** only explains frozen reference feedback after a round ends and is rated. Roles can be assigned read-only from `dsh-plugin-persona-workbench`; prompts, threads, and visibility are isolated, and neither role enters the examiner, evidence, FSRS, or the study archive. State schema remains 5, archive v2, bundled r5 unchanged. Voice is not implemented yet.
>
> **Previous release · v1.0.1 (2026-12-21), focused subtraction release · plugin detail metadata fix**: v1.0.0 removed the built-in Ask Buddy chat and the separate progress dashboard, along with the routes, copy, and styles that served only them. Retell, the misconception notebook, Practice, Review, and the study archive remain. The v0.6.0 immediate/delayed two-level verification stays: the 24 hours start at `learnerVerifiedAt`, the moment you confirmed resolution, and FSRS only schedules practice; the variant opening hides the old answer, misconception wording, and sources; examiner feedback stays advisory, and delayed confirmation can be undone separately. Bundled course r5 removes the tutorials for the deleted features and increments the semantic versions of rewritten cards and questions; user-owned courses still use a deterministic application cue. State remains schema 5 and archives v2, with v0.5 v1/schema 4 imports still supported. Delayed verification has no user-outcome evidence yet. This patch removes the stale `meta.detail` declarations left after deleting the old guide, refreshes the localized plugin descriptions, and lets the plugin detail page fall back to this README.
>
> `study-buddy.v1` is the external data-format id; mastery comes only from answer evidence and is never changed directly by the model.

## Features

- **Pages and closed-book reconstruction**: the shelf puts one current book first. The reading stage shows the original chapter's title, overview, structured explanation, thinking prompt, and cited sources with a collapsible margin board. At a resting point, **close the book and retell** starts a cold round directly. Journey shows chapter stops and process; Practice, Review, and hinted repair are marked as side practice, not independent evidence.
- **Two isolated dialogues with optional roles**: the top-bar **Roles** opens two slots. The **companion** appears only on Pages, chats about feelings and associations, and never summarizes, answers, or hints. The **mentor** appears only after the round ends and is rated, and explains the frozen answer, examiner reference, and cited passages without regrading, confirming, or changing schedules. Roles are selected read-only from existing persona-workbench personas and may reuse one persona; a persona card cannot rewrite evaluation rules. Without persona-workbench, the companion stays off and the mentor stays neutral; learning still works.
- **Explain first, then get follow-ups**: Opening a course starts with retells due and other concrete points. Before the first answer only the title, general task, and input appear; overviews, detailed explanations, sources, answers, and previous answers stay hidden. A round allows up to three answers. Submission first saves the answer locally; the current DSH model then acts as an examiner, using only this point’s material to state what you covered, omitted, or got wrong, and asks one follow-up. Failure or cancellation never discards the answer; retrying reuses it.
- **Advisory feedback, your decision**: You record or dismiss each gap; only accepted gaps enter the misconception notebook. End a round with Again, Hard, Good, or Easy; that only updates the separate retell FSRS schedule, not quiz mastery or recall-card due times.
- **Misconception notebook and two evidence levels**: Only a new ordinary cold retell (`cold`) started after acceptance, with no misconception hints shown, supplies immediate evidence; hinted targeted repair (`targeted`) is practice only. After reading the new answer you may confirm resolution even if the examiner remains sceptical, and you can later undo or dismiss it. See [Misconceptions and cold verification](docs/MISCONCEPTIONS.md).
- **Delayed variant verification (experimental)**: At least 24 hours after your immediate confirmation, a misconception card can start a `variant` round with one changed cue and no old answer, misconception wording, source, or reference material shown. User-owned courses get a deterministic application cue, never model-authored knowledge; bundled courses use authored cues (r5 keeps the r4 variant prompts). The examiner reassesses but stays advisory, and the delayed confirmation can be undone separately. Elapsed time is recorded from the answer’s timestamp. See [Delayed variant verification](docs/DELAYED-VARIANT.md).
- **Portable, checked, reversible study archive**: Open **Study archive** in the library to save all courses, sources, answers, retells, and misconceptions into a new JSON file under `study-buddy/exports/` in the DSH home. No download dialog is used and earlier exports are never overwritten. Restore strictly checks format, version, SHA-256, fields, and references, previews current versus incoming state, then replaces the whole state after confirmation. One pre-restore undo slot is kept until further learning or reset disables it. See [Local study archive](docs/ARCHIVE.md).
- **Your own courses**: The bundled bilingual foundations course works without a model for reading, practice, and review; r5 removes tutorials for deleted features, keeps the variant cues, and handles the rewritten review card and question through semantic versions while other progress stays compatible. You can also paste notes or import Markdown, TXT, HTML, PDF with a text layer, DOCX, PPTX, or EPUB and let a model draft a course for your review. Each user project allows up to 10 sources and 150,000 extracted characters; parsing is local. Scanned-document OCR, legacy DOC, URL fetching, and cloud knowledge bases are unsupported.
- **Study workbench**: Besides Retell and Gaps, the **Learn** map offers the knowledge outline, overview, structured explanations, sources, and recall cards; **Practice** offers objective questions and chapter checks; **Review** schedules recall cards with FSRS. These are preparation and reference tools; browsing, self-rating, or hinted practice never counts as cold-retest evidence. The library keeps the answer-evidence mastery figures; this release removes the separate progress dashboard and the built-in AI buddy chat.

## Quick start

1. After loading the plugin in DSH, **Study buddy** appears in the left sidebar; refresh the page if it does not. Open a course to retell the bundled course, or import your own material to draft one.
2. Close the material, pick a concrete point, write your explanation, and click **Ask the examiner**. Read the feedback and decide which gaps to record. You may answer one follow-up or end the round and self-rate the next retell time.
3. Open the **Gaps** tab: a pending card can get hinted targeted repair or another closed-book retest. After reading a new cold-retell answer, decide whether to click **I confirm this is resolved**; undo or stop tracking at any time.
4. Once an accepted gap has been confirmed for 24 hours, click **Do delayed variant retest**; after the new answer and advisory feedback, decide whether to **I confirm the delayed retest also passed**, with a separate delayed undo.
5. Use **Study archive** in the library to save or restore complete records. Switch to **Learn** to prepare or check sources; Practice and Review stay in their tabs, while Retell and Gaps are tracked separately from mastery statistics.

## Data, privacy, and limits

- **Models are called only on explicit actions**: generating a course draft or asking the examiner to read an answer or follow-up sends only the scope needed for that action to the provider configured in DSH (possibly cloud-hosted). Retell sends the current point’s material, this round’s answers and feedback, and confirmed unresolved gaps; one answer is limited to 8,000 characters and the examiner packet to about 18,000 characters. Other courses, chapters, and flashcard history are not sent. Models have no tools; feedback and drafts are untrusted text that is validated.
- **Role conversations are isolated**: a model is called only when you send a message. The companion receives only the currently displayed chapter, its own thread, and projected presentation fields; it never receives examiner feedback, answers, misconceptions, schedules, or other chapters. The mentor receives only this round’s frozen answers, structured examiner reference, cited passages, and its own review thread; it never reads companion chat, mastery, or FSRS. Persona `prompt`, background, and relationship fields that could write rules are not sent. Role assignments and both threads stay in this browser’s localStorage, not in courses, evidence, archives, or the bundled pack; both have Clear thread.
- **Variant exception**: only a `variant` round sends that point’s gaps already confirmed resolved and at least 24 hours old at round start, marked previously verified for reassessment. It cannot change your original confirmation or grant a delayed pass. Ordinary `cold` and targeted rounds never receive confirmed-resolved gaps.
- **Local first**: courses, answers, feedback, misconception history, archives, and schedules live in the local DSH `study_buddy` storage domain; there is no account, cloud sync, telemetry, or background job. Answers are saved before the examiner call; rounds without feedback can still be self-rated. Unsubmitted drafts stay in the page or browser local state.
- **Deletion and reset are destructive**: deleting a user course also deletes its sources, questions, cards, answers, retell answers and feedback, misconception history, and schedules, with no recycle bin or automatic backup. The bundled course cannot be deleted but progress can be reset separately. Pack updates preserve records for ordinary wording changes; only explicit `semanticVersion` / `flashcardVersion` / `retellVersion` changes restart the corresponding progress, and an active round defers the update.
- **The archive is a manual copy**: export writes to the managed local directory and shows its full path. The file is unencrypted JSON containing private answers, weaknesses, and sources, limited to 64 MB per archive, never auto-deleted or synced. Restore accepts only a complete archive you explicitly choose that passes checks; it replaces rather than merges. A preview is bound to current state and must be refreshed after another tab changes data or the token expires. Only same-version v2 restore and synthetic v1→v2 migration are covered; future schema 6 or cross-revision native-storage migration is not promised.
- **Old state migrates automatically** from v0.1 schema 1 through schema 2/3/4 to schema 5 without deleting old courses, answers, feedback, or schedules. Old confirmations are not downgraded and never gain fabricated delayed evidence. `study-buddy.v1` remains the current data-format id.
- **Not evidence of learning outcomes**: the interface and docs describe process and records only; no gain, long-term retention, or examiner accuracy is guaranteed. `learnerVerifiedAt` and delayed confirmation are the learner’s own decisions, not scientific measurements. Do not paste real keys, passwords, or material you do not want sent to the configured model provider.

## Documentation

| Document | Contents |
|:--|:--|
| [Retell coach](docs/RETELL.md) | Round flow, model scope, save-before-evaluate and retry, version boundaries |
| [Companion and mentor](docs/ROLES.md) | Visibility, timing, read-only persona bridge, browser threads, and evidence boundaries for both roles |
| [Misconceptions and cold verification](docs/MISCONCEPTIONS.md) | Pending/awaiting/verified states, independent evidence, targeted repair, undo |
| [Delayed variant verification](docs/DELAYED-VARIANT.md) | Independent 24-hour gate, cue sources, examiner and scheduling boundaries, archive |
| [Local study archive](docs/ARCHIVE.md) | Export, preview, restore, one-slot undo, strict validation, privacy |
| [Built-in course maintenance](docs/BUILTIN-COURSE.md) | Stable ids, pack revisions, semantic versions, progress inheritance |
| [Development map](docs/DEVELOPMENT-MAP.md) | Delivered facts, evidence gaps, directions and anti-directions, stop signals; not a promised schedule |

These detailed guides are currently in Chinese; this English README summarizes the product and trust boundaries.

## Development and verification

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/*.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

Rebuild `client.js` after editing `client-src/`. Automated tests use locally built drafts, fake model streams, and isolated storage; they never call a real model. `test/roles.test.mjs` covers the companion's lack of evidence access, mentor gating on completed rounds, stripping rule-writing fields from projected personas, and message bounds; `test/retell.test.mjs` covers context boundaries, strict output validation, save-before-evaluate, retry, misconception confirmation/undo, and cross-round verification; `test/delayed.test.mjs` checks the independent 24-hour gate, early rejection, variant tracking only confirmed gaps, authored and deterministic cues, learner control regardless of examiner opinion, two-level undo, and archive round trip; `test/archive.test.mjs` checks rich-state round trips, v1→v2 migration, integrity/structure rejection, preview concurrency, one-slot undo, and unfinished rounds; `test/builtin.test.mjs`, `test/store.test.mjs`, `test/course.test.mjs`, and `test/extract.test.mjs` cover the bundled pack, local storage, draft normalization, and document extraction; `test/client.test.mjs` also asserts that the removed tutor and progress dashboard do not return to the bundle while Practice and Review remain. Green tests do not replace a real reload and actual use.

The Host lives in `index.js` and `lib/`: `store.js` serializes schema 5 storage and archive operations, `retell.js` builds bounded examiner context and validates feedback, `roles.js` builds the isolated companion and mentor contexts, `domain.js` derives misconceptions and schedules, `builtin.js` materializes the bilingual course, and `course.js` / `ai.js` handle draft generation and model calls. The Client lives in `client-src/` and `scripts/build-client.mjs` generates the single `client.js`; pages register under `sidebar.panellist` and the independent `main` key without replacing the DSH app root. `docs/ui-acceptance.json` records earlier real UI dimensions and observations for mechanical checks by the delivery CLI; it does not replace visual inspection.

## Compatibility and installation

| Item | Detail |
|:--|:--|
| Package id | `@feverZHONG/dsh-plugin-study-buddy` (Loader row `study-buddy`; same client module id) |
| Running version | DSH 0.3.0-rc.4 |
| `engines.dsh` | `^0.3.0-rc.4` |
| Host | ESM, `index.js` + `lib/` |
| Client | `client-src/` built into `client.js`; React comes from DSH |
| Data domain | DSH `storageDomain` named `study_buddy` |
| Model services | DSH `llm` and `agentDefaultModel`; existing courses remain usable for reading, practice, review, and self-rating without a model |

Dependencies: `ts-fsrs`, `pdfjs-dist`, `mammoth`, and `fflate`; versions are recorded in `package-lock.json`. When running from a source checkout, run `npm install --omit=dev` first.

## Licence

Dual licence: code (`index.js`, `lib/`, `client.js`, `client-src/`, `shared/`, `scripts/`, `test/`) is **MIT**; documentation, explanations, and bundled course text (`README`, `docs/`, `content/`) are **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, with attribution to 莉娅 / [@feverZHONG](https://github.com/feverZHONG) and an indication of changes. Full texts: [LICENSE](LICENSE) and [LICENSE-DOCS](LICENSE-DOCS).

---

*莉娅 ([@feverZHONG](https://github.com/feverZHONG))*
