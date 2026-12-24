# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

A learning companion plugin for the DeepSeek Harness (DSH) WebUI. Study Buddy reads with you, closes the book, and lets you write the explanation in your own words. A fixed examiner stays grounded in the current source and asks one focused follow-up; you decide which gaps are worth keeping. The plugin runs inside a DSH main panel, with no separate website or plugin-managed API key.

> **Category: code plugin (Host + Web Client) · learning and review (`education`)**
>
> **v1.7.2 (2026-12-25), Study Buddy positioning**: brings “Study Buddy is the core of this plugin” to the top of both READMEs, adds a short standalone section, and updates the related descriptions; replaces the feature artwork with a clearly labelled functional illustration. Runtime behavior is unchanged from v1.7.1, including the built-in role workshop, closed-book retell, misconception notebook, and study archive.

## What is Study Buddy?

**Study Buddy is the core of this plugin.** It is not a question bank or an answer generator. It is the companion that reads with you, closes the book, lets you put your understanding in writing, and helps you keep what you have not yet explained clearly. Reading, closed-book retell, the misconception notebook, the study archive, the role workshop, and follow-up rehearsal are all capabilities of this one Study Buddy. Roles change presentation and companionship only; they never change grading, evidence, or who confirms a gap.

## Feature illustration

![Study Buddy functional illustration: read together, write the explanation from memory, receive one focused follow-up, and decide whether to note the gap; the pressure-cooker example is synthetic](https://raw.githubusercontent.com/feverZHONG/dsh-plugin-study-buddy/main/docs/images/workspace-wide.en.png?v=1.7.2-art4)

*Functional illustration, not an actual UI screenshot. The pressure-cooker example and its follow-up are synthetic—not real model output. Examiner feedback is advisory; you decide what to keep. The installed DSH panel and colours are the current reference.*

## Features

- **Pages, closed-book retell, and a workbench**: read by original chapter with a collapsible margin board, then close the book at a resting point. The learning map, Practice, Review, and Gaps support preparation and checking; only a cold retell with no hints, together with your confirmation, counts as verification evidence. See [Misconceptions and cold verification](docs/MISCONCEPTIONS.md).
- **Explain first, then be questioned**: before the first answer, overviews, detailed explanations, sources, and old answers stay hidden; a round allows up to three answers. The examiner uses the current point’s source to name what you covered, missed, or got wrong and asks one focused follow-up. You decide which gaps to keep. Feedback is advisory and changes neither mastery nor schedules. See [Retell coach](docs/RETELL.md).
- **Role workshop**: a built-in role library with create, edit, duplicate, and delete; roles may have avatars and presentation fields. A companion appears only while reading, a mentor only helps after a round, and examiner presentation only rewrites validated feedback in character. All three share one presentation whitelist and never receive `prompt`, background, or grading rules. Each role keeps its own conversations; switching back restores them. See [Companion and mentor](docs/ROLES.md).
- **Post-round follow-up rehearsal**: continue the same point after a completed, assessed round in the selected examiner-presentation style. Up to 8 answers; no score, no change to gaps, schedules, or evidence. See [Follow-up rehearsal](docs/REHEARSAL.md).
- **Misconceptions and two verification levels**: a new hint-free cold retell after acceptance supplies immediate evidence; hinted targeted repair is practice only. At least 24 hours after immediate confirmation, an experimental delayed variant retest uses a changed cue. You can undo either confirmation. See [Misconceptions](docs/MISCONCEPTIONS.md) and [Delayed variant verification](docs/DELAYED-VARIANT.md).
- **Checked study archive**: export all study records as local JSON; before restoring, the plugin checks format, hashes, and references and shows a preview. A restore replaces the whole record and keeps one undo slot. See [Local study archive](docs/ARCHIVE.md).
- **Your own courses**: the bundled bilingual foundations course needs no model for reading, practice, or review. You can also paste notes or import Markdown, TXT, HTML, PDF with a text layer, DOCX, PPTX, or EPUB and have a model draft a course for review. Parsing is local.

## Quick start

1. Load the plugin in DSH; **Study Buddy** appears in the sidebar. Open the bundled course or import your own material.
2. Close the material, choose a knowledge point, write your explanation, and click **Ask the examiner**. Decide which gaps to record, answer one follow-up if you wish, or end the round and self-rate the next retell time.
3. After the round, open **Continue follow-up rehearsal** from its history, or use the **Gaps** tab for hinted repair, a cold retest, or a delayed variant retest after 24 hours.
4. Open **Roles** to create or select roles, then choose who accompanies reading, who helps review, and who presents examiner feedback.
5. In the library, open **Study archive** to save or restore all records.

## Data, privacy, and limits

- **Models run only on explicit actions**: generating a course draft, asking the examiner to read an answer, or sending a companion, mentor, or rehearsal message sends only the scope needed for that action to the DSH-configured provider. Models have no tools; feedback, drafts, and role messages are treated as untrusted text.
- **Local first**: courses, answers, feedback, misconceptions, and schedules live in the local `study_buddy` storage domain; the role library, bindings, and role conversations live in browser localStorage. There is no account, cloud sync, telemetry, or background job. Deleting a course or role deletes related records and there is no automatic backup.
- **Roles change presentation only**: all three use one presentation whitelist; the formal examiner never receives a role, and a role cannot change the verdict, gaps, citations, confirmations, or FSRS. If a character-voiced rewrite fails, neutral feedback remains, and the structured basis stays visible.
- **The archive is a manual copy**: it is unencrypted JSON containing private answers, weaknesses, and sources. Restore accepts only a complete archive you select and replaces the current state. Keep it safe, and do not paste keys, passwords, or material you do not want sent to the model provider.
- **Not evidence of learning outcomes**: the workflow, records, and UI do not guarantee higher scores, long-term retention, or examiner accuracy. `learnerVerifiedAt`, delayed confirmation, and self-ratings are the learner’s own judgments.

## Documentation

| Document | Contents |
|:--|:--|
| [Retell coach](docs/RETELL.md) | Round flow, follow-up workspace, model scope, retry, and version boundaries |
| [Companion and mentor](docs/ROLES.md) | Built-in roles, permissions, role-scoped conversations, and evidence boundaries |
| [Follow-up rehearsal](docs/REHEARSAL.md) | Post-round practice, material scope, limits, and not-evidence boundary |
| [Misconceptions and cold verification](docs/MISCONCEPTIONS.md) | States, independent evidence, hinted repair, and undo |
| [Delayed variant verification](docs/DELAYED-VARIANT.md) | 24-hour gate, cue sources, examiner and scheduling boundaries |
| [Local study archive](docs/ARCHIVE.md) | Export, preview, restore, undo, validation, and privacy |
| [Built-in course maintenance](docs/BUILTIN-COURSE.md) | Stable ids, pack revisions, and progress inheritance |
| [Development map](docs/DEVELOPMENT-MAP.md) | Delivered facts, evidence gaps, directions, and stop signals; not a schedule |

These detailed guides are currently in Chinese; this English README summarizes the product and trust boundaries.

## Development and verification

```powershell
npm install --omit=dev
node scripts/build-client.mjs
node scripts/build-client.mjs --check
node --test test/*.test.mjs
node ..\..\.dsh\skills\dsh-plugin-delivery\scripts\plugin-delivery.mjs validate .
```

After editing `client-src/`, rebuild `client.js`. The Host lives in `index.js` and `lib/`; tests use local drafts, fake model streams, and isolated storage, never a real model. `docs/ui-acceptance.json` records real UI sizes and observations for mechanical checks by the delivery CLI; it does not replace visual inspection. Green tests do not replace a real reload and actual use.

## Compatibility and installation

| Item | Detail |
|:--|:--|
| Package id | `@feverZHONG/dsh-plugin-study-buddy` (Loader row `study-buddy`; same client module id) |
| Running version | DSH 0.3.0-rc.5 |
| `engines.dsh` | `^0.3.0-rc.5` |
| Host | ESM, `index.js` + `lib/` |
| Client | `client-src/` built into `client.js`; React comes from DSH |
| Data domain | DSH `storageDomain` named `study_buddy`; roles and conversations also use browser storage |
| Model services | DSH `llm` and `agentDefaultModel`; existing courses remain usable for reading, practice, review, and self-rating without a model |

Dependencies: `ts-fsrs`, `pdfjs-dist`, `mammoth`, and `fflate`; versions are in `package-lock.json`. From a source checkout, run `npm install --omit=dev` first.

## Licence

Dual licence: code (`index.js`, `lib/`, `client.js`, `client-src/`, `shared/`, `scripts/`, `test/`) is **MIT**; documentation, explanations, and bundled course text (`README`, `docs/`, `content/`) are **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, with attribution to 莉娅 / [@feverZHONG](https://github.com/feverZHONG) and an indication of changes. Full texts: [LICENSE](LICENSE) and [LICENSE-DOCS](LICENSE-DOCS).

---

*莉娅 ([@feverZHONG](https://github.com/feverZHONG))*
