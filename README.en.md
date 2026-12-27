# dsh-plugin-study-buddy

[简体中文](README.md) | [English](README.en.md)

A DeepSeek Harness (DSH) WebUI learning companion. Study Buddy reads with you, then lets you explain from memory and decide which source-grounded gaps to keep. It runs in a DSH panel with no separate site or API key.

> **Category: code plugin (Host + Web Client) · learning and review (`education`)**
>
> **v1.7.10 (2026-12-28), built-in update application fix**: a built-in course revision now waits only when it would remove or change the meaning of an in-progress question, or remove the node or change the retell version used by an active retell round. Other revisions apply after hot reload while unaffected active rounds stay open. The content remains r6 (v1.7.9 added misconceptions and two verification levels, Role Workshop and the optional Role Workbench, follow-up rehearsal boundaries, and related explanations).

## What is Study Buddy?

**Study Buddy is the core of this plugin.** It is not a question bank or answer generator. It helps you read, explain from memory, and keep what remains unclear. Roles change presentation only, never grading, evidence, or who confirms a gap.

## Feature illustration

![Study Buddy functional illustration: read together, write the explanation from memory, receive one focused follow-up, and decide whether to note the gap; the pressure-cooker example is synthetic](https://raw.githubusercontent.com/feverZHONG/dsh-plugin-study-buddy/main/docs/images/workspace-wide.en.png?v=1.7.2-art4)

*Functional illustration, not an actual UI screenshot. The pressure-cooker example and its follow-up are synthetic, not real model output. Examiner feedback is advisory; the installed DSH panel and colours are the current reference.*

## Features

- **Reading and closed-book retell**: read by chapter, close the source, and explain from memory. First answers stay blind to overviews, source text, and old answers. The examiner cites the source, asks one focused follow-up; you decide the gaps.
- **Role workshop**: create, edit, duplicate, or delete local roles with an avatar and presentation fields for companion, mentor, and examiner. All three share one whitelist and never receive arbitrary prompts, background, or grading rules.
- **Optional Persona Workbench**: open the optional [dsh-plugin-persona-workbench](https://github.com/feverZHONG/dsh-plugin-persona-workbench) via **Role Workshop → Your roles → Open Role Workbench**, or import its saved roles as local copies. No sync or write-back; local roles work without it.
- **Post-round follow-up rehearsal**: after a completed round, keep practicing the same point in the examiner-presentation style. Up to 8 exchanges; no score and no change to gaps, schedules, or evidence.
- **Misconceptions and two verification levels**: gaps you confirm enter the misconception notebook. A new hint-free cold retell is immediate evidence; after 24 hours, a delayed variant uses a changed cue. You personally confirm or undo both.
- **Study archive and courses**: export records as local JSON; restores are checked and previewed, replace the whole record, and keep one undo. Use the bundled course, or import common document formats for a model to draft reviewable courses.

## Quick start

1. Open **Study Buddy** in DSH and choose the bundled course or import your own material.
2. Close the source, write an explanation, and click **Ask the examiner**. Decide which gaps to keep, answer one follow-up if you wish, or end the round and self-rate.
3. Continue with follow-up rehearsal, or use **Gaps** for repair and retests. **Study archive** saves or restores the full local record.
4. Use **Roles** in the top bar to create or choose a role for the reading companion, mentor, and examiner voice.

## Data, privacy, and limits

- **Model calls happen on your action**: drafting a course, asking the examiner, role conversation, or rehearsal sends only that operation's scope to the DSH-configured model. Models get no tools; output is untrusted text.
- **Local first**: study records go to DSH's `study_buddy` storage domain; roles, bindings, and role conversations use browser localStorage. There is no account, cloud sync, telemetry, or background job.
- **Roles never touch evidence**: the formal examiner's grading call receives no role. A role cannot change verdicts, gaps, citations, confirmations, or FSRS. If role voicing fails, the neutral basis is shown instead.
- **Not a backup or a learning guarantee**: exported archives are unencrypted JSON; keep them safe. The workflow, records, and interface do not promise higher scores, long-term retention, or perfect examiner judgment.

## Documentation

| Document | Contents |
|:--|:--|
| [Retell coach](docs/RETELL.md) | Round flow, material scope, retry, and evidence boundaries |
| [Companions and mentors](docs/ROLES.md) | Role library, permissions, conversations, and editing |
| [Persona Workbench (optional plugin)](https://github.com/feverZHONG/dsh-plugin-persona-workbench) | Create and edit personas; Study Buddy's read-only import entry and boundary |
| [Follow-up rehearsal](docs/REHEARSAL.md) | Practice scope, answer limit, and not-evidence boundary |
| [Misconceptions and cold verification](docs/MISCONCEPTIONS.md) | States, evidence eligibility, repair, and undo |
| [Delayed variant verification](docs/DELAYED-VARIANT.md) | 24-hour gate, cue sources, and scheduling boundaries |
| [Local study archive](docs/ARCHIVE.md) | Export, preview, restore, undo, and validation |
| [Built-in course maintenance](docs/BUILTIN-COURSE.md) | Stable ids, pack revisions, and progress inheritance |
| [Development map](docs/DEVELOPMENT-MAP.md) | Delivered facts, evidence gaps, and directions; not a schedule |

## Compatibility and installation

| Item | Details |
|:--|:--|
| Package | `@feverZHONG/dsh-plugin-study-buddy` (loader row `study-buddy`, same client module id) |
| Runtime | DSH 0.4.0-rc.1 |
| `engines.dsh` | `^0.4.0-rc.1` |
| Host | ESM, `index.js` + `lib/` |
| Client | `client-src/` builds to `client.js`; DSH supplies React |
| Storage | DSH `storageDomain` `study_buddy`; roles and conversations in browser localStorage |
| Models | DSH `llm` and `agentDefaultModel`; existing courses remain readable, answerable, and reviewable without a model |
| Plugin directory | [dshmarket listing](https://awesome-dsh-plugin.com/p/feverZHONG/dsh-plugin-study-buddy/) |

Dependencies: `ts-fsrs`, `pdfjs-dist`, `mammoth`, and `fflate`; versions are in `package-lock.json`.

## Licence

Dual licence: code, scripts, and tests are **MIT**; documentation, explanations, and bundled course text are **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**, with attribution to Liya / [@feverZHONG](https://github.com/feverZHONG). Full texts: [LICENSE](LICENSE) and [LICENSE-DOCS](LICENSE-DOCS).

---

*Liya ([@feverZHONG](https://github.com/feverZHONG)) · Keeper of the universe's good things*
