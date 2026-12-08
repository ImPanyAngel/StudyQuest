# Edit an Objective Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user change an objective's date (assignments, exams) and switch its type among lecture, lab and assignment, at any time while the run is open, recorded as a correction in the log.

**Architecture:** A new `objective_corrected` event carries the objective's full new kind and date. Replay validates it with the same date rules `objective_added` uses, which move into a shared helper. A `correctObjective` action plans it, and an Edit dialog opened from each objective's click menu sends it. Done objectives and open exams get a click menu for the first time.

**Tech Stack:** TypeScript, Obsidian plugin API, vitest (`npx vitest run`), esbuild (`npm run build`).

**Spec:** `docs/superpowers/specs/2026-12-08-edit-objective-design.md`

## Global Constraints

- Nothing is ever deleted: the 30-minute undo (`objective_undone`) stays exactly as it is.
- Switchable types: lecture, lab, assignment. Exams keep their type but their date can move. Readings and progress objectives can't be edited.
- Assignment due date: inside `run.start`…`run.end`; with no end set, any valid date. Exam date: inside `examWeek(run.end)`.
- Done lectures/labs/assignments stay editable; their completion and evidence stay attached. A sat (completed) exam can't be edited.
- Edits are refused on a closed run (replay) and on an ended run (planning), like every other change.
- Old logs load unchanged; the objective's id never changes.

## Review Focus

- A done lecture with evidence switched to a lab: stays DONE, keeps its evidence link, XP becomes 15. Test in Task 1.
- An assignment switched to a lecture loses its date and moves from Home's dated list to the anytime list. Test in Task 1 (date deleted from state).
- Switching to assignment with a blank date field: refused with "Assignments and exams need a date.", not saved as dateless. Test in Task 1 (action with `date: ""`).
- Run dates corrected after an assignment was moved: the moved date (not the original one) is what `datedObjectivesFit` checks. Test in Task 1.
- A log line `objective_corrected` with a non-string `date` or missing `kind` is skipped on load. Test in Task 1.

---

### Task 1: Core: event, replay rule, action

**Files:**
- Modify: `src/core/events.ts` (new `ObjectiveCorrected` interface, union, `EVENT_TYPES`, `SWITCHABLE_KINDS`)
- Modify: `src/core/log-format.ts` (`REQUIRED` entry, optional `date` string check)
- Modify: `src/core/replay.ts` (`editKinds`, shared `datedRuleError`, `objectiveCorrected`)
- Modify: `src/core/actions.ts` (`correctObjective` action)
- Modify: `tests/core/fixtures.ts` (`ev.objectiveCorrected`)
- Test: `tests/core/replay-objectives.test.ts`, `tests/core/actions.test.ts`, `tests/core/log-format.test.ts`, `tests/core/rewards.test.ts`

**Interfaces:**
- Produces:
  - `events.ts`: `export const SWITCHABLE_KINDS: Kind[] = ["lecture", "lab", "assignment"];` and
    `export interface ObjectiveCorrected extends Base { type: "objective_corrected"; obj: string; kind: Kind; /** Present exactly when kind is assignment or exam. */ date?: LocalDate }`
  - `replay.ts`: `export function editKinds(o: ObjectiveState): Kind[]`. Returns `SWITCHABLE_KINDS` for lecture/lab/assignment (done or not), `["exam"]` for an exam with no completion, and `[]` for everything else.
  - `actions.ts`: `Action` member `{ type: "correctObjective"; obj: string; kind: Kind; date?: LocalDate }`
  - fixtures: `ev.objectiveCorrected(obj: string, kind: Kind, t: string, date?: LocalDate): ObjectiveCorrected`

- [ ] **Step 1: Add the fixture and write the failing replay tests** in `tests/core/replay-objectives.test.ts`. Here `base()` creates Q2 (2026-11-09 → 2027-01-30, exam week 2027-01-23…2027-01-30) and course C1:
  - `"objective_corrected moves an assignment's due date inside the run only"`: add assignment 1 due 2026-12-01; a correction to 2027-01-15 applies (`o.date === "2027-01-15"`); a correction to 2027-01-31 → `applyEvent` returns a string and the date stays.
  - `"lecture, lab and assignment switch; assignment needs a date and loses it when switched away"`: lecture → lab applies (`kind: "lab"`, no `date` key); lab → assignment without a date is rejected; with 2026-12-10 it applies; assignment → lecture with a date is rejected; without one it applies and `"date" in o` is false.
  - `"an exam's date moves within exam week; its type can't change"`: exam on 2027-01-23 → 2027-01-28 applies; → 2027-01-20 rejected; exam → assignment rejected.
  - `"readings, progress and sat exams can't be edited"`: each correction is rejected.
  - `"a done lecture with evidence keeps its completion and evidence when it becomes a lab"`: `ev.completed(obj, "silver", at(3), "C1/notes.md")` then correct to lab at `at(100)` (past the undo window). The objective is `kind: "lab"`, `completed.evidence === "C1/notes.md"`, and `state.evidenceOwners.get("C1/notes.md") === obj`.
  - `"a correction that changes nothing is rejected"`: lecture → lecture; and assignment → assignment with the same date.
  - `"run date corrections check the moved due date"`: assignment due 2026-12-01 moved to 2027-01-29; then `ev.corrected(R, Q2.start, "2027-01-20", at(5))` is rejected. Use a run whose dates are still in their window (corrections at `at(3)`…`at(5)`).
  - `"closed runs refuse corrections"`: close the run with `ev.closed(R, 0, 1, 1, "2027-02-01T10:00:00.000Z")` (a close needs a time after the end date), then a correction at a later time is rejected.

- [ ] **Step 2: Run `npx vitest run tests/core/replay-objectives.test.ts`.** Expected: the new tests FAIL (unknown event type).

- [ ] **Step 3: Implement the event and replay rule.**
  - Add `ObjectiveCorrected` to the `QuestEvent` union and `"objective_corrected"` to `EVENT_TYPES` (after `"objective_undone"`).
  - Move the date checks in `objectiveAdded` (the `dated !== (e.date !== undefined)` check through the exam-week check) into `function datedRuleError(run: RunState, kind: Kind, date: LocalDate | undefined): string | null`, keeping every message word for word. `objectiveAdded` calls it. Existing tests must still pass.
  - `objectiveCorrected(state, e)` checks these in order, each with its own message: unknown objective (`"Unknown objective."`); `editKinds(o)` is empty (`"This objective can't be edited."`); `e.kind` not in `editKinds(o)` (`"This objective's type can't change to that."`); `datedRuleError(run, e.kind, e.date)`; same kind and same date (`"Nothing changed."`). Then it sets `o.kind` and sets or deletes `o.date`. The closed-run refusal already happens at the top of `applyEvent`.

- [ ] **Step 4: Run `npx vitest run tests/core/replay-objectives.test.ts`.** Expected: PASS.

- [ ] **Step 5: Write the failing log, action and XP tests.**
  - `tests/core/log-format.test.ts`: `"parseLog reads objective_corrected and checks its shape"`. Lines `{obj, kind:"lab"}` and `{obj, kind:"assignment", date:"2026-12-01"}` parse. `{obj}` (no kind), `{obj, kind:"lab", date: 5}` and `{kind:"lab"}` (no obj) are skipped.
  - `tests/core/actions.test.ts`:
    - `"correctObjective plans an objective_corrected event"`: on lecture 1, `{kind:"assignment", date:"2026-12-01"}` produces `[{ type: "objective_corrected", obj, kind: "assignment", date: "2026-12-01" }]`.
    - `"correctObjective treats a blank date as none"`: `{kind:"assignment", date:""}` gives the error `"Assignments and exams need a date."`.
    - `"correctObjective refuses on an ended run"`: plan at a `now` after 2027-01-30 gives `"This run has ended."`.
    - `"correctObjective on an unknown objective"` gives `"Unknown objective."`.
  - `tests/core/rewards.test.ts`: `"a done lecture switched to a lab earns lab XP"`. `runRewards(...).xp` goes from 10 to 15.

- [ ] **Step 6: Run `npx vitest run`.** Expected: the log and action tests FAIL. The rewards test may already pass, since XP is derived from the replayed state.

- [ ] **Step 7: Implement.**
  - `log-format.ts`: `objective_corrected: { obj: S, kind: S }`, plus an optional `date` that must be a string when present (same check as `objective_added`).
  - `actions.ts`, case `correctObjective`: look up the objective (`"Unknown objective."`), return `blocked(o.run)` if set, then draft `{ type: "objective_corrected", obj, kind, ...(a.date ? { date: a.date } : {}) }`. `planAction` applies it through replay, so every other rule and message comes from there.

- [ ] **Step 8: Run `npx vitest run && npx tsc --noEmit`.** Expected: all tests PASS, no type errors.

- [ ] **Step 9: Commit.**

```bash
git add src/core tests/core
git commit -m "feat: objective_corrected event to move a due date or switch lecture/lab/assignment"
```

### Task 2: UI: Edit dialog and menus

**Files:**
- Create: `src/ui/edit-objective.ts`
- Modify: `src/ui/complete-menu.ts` (Edit entry; menus for done objectives and open exams)
- Modify: `src/core/derive.ts` (`hasMenu`; drop `HomeRow.clickable`)
- Modify: `src/ui/course.ts`, `src/ui/home.ts` (who gets a click menu)
- Test: `tests/core/derive.test.ts`

**Interfaces:**
- Consumes: `editKinds(o)` from `src/core/replay.ts`, and the `correctObjective` action (Task 1).
- Produces:
  - `derive.ts`: `export function hasMenu(o: ObjectiveState): boolean`, which is `!o.completed || editKinds(o).length > 0`.
  - `edit-objective.ts`: `export function openEditObjective(app: App, store: QuestStore, obj: ObjectiveState): void`
  - `complete-menu.ts`: `openCompleteMenu(evt, obj, store, app)` keeps its signature, but now handles any objective where `hasMenu(obj)` is true.

- [ ] **Step 1: Write the failing test** in `tests/core/derive.test.ts`, `"hasMenu: open objectives and done lecture/lab/assignment have a menu; done reading and sat exam don't"`. Build the state with replay plus fixtures. Expect `true` for an open lecture, an open exam, an open reading and a done lab. Expect `false` for a finished reading and a sat exam. Update any existing `homeRows` assertions that mention `clickable` so they no longer do.

- [ ] **Step 2: Run `npx vitest run tests/core/derive.test.ts`.** Expected: FAIL (`hasMenu` not exported).

- [ ] **Step 3: Implement `hasMenu`** in `derive.ts`, and remove `clickable` from `HomeRow` and `homeRows`, since every open row now has a menu.

- [ ] **Step 4: Run `npx vitest run tests/core/derive.test.ts`.** Expected: PASS.

- [ ] **Step 5: Build the Edit dialog** in `src/ui/edit-objective.ts`. It's an Obsidian `Modal`, following `confirm-modal.ts`.
  - The title is `Edit · <obj.title>`.
  - **Type:** when `editKinds(obj)` has more than one entry, a `<select>` with options labelled by `KIND_NAMES`, preselecting `obj.kind`. With a single entry (an exam), plain text "Exam".
  - **Date:** an `<input type="date">` prefilled with `obj.date ?? ""`, labelled "Due date" for assignment and "Exam date" for exam. Shown only while the chosen type is in `DATED_KINDS`, and re-evaluated when the select changes.
  - **Buttons:** "Save" (`mod-cta`) and "Cancel". Save dispatches `{ type: "correctObjective", obj: obj.id, kind, date }`, where `date` is the input value when the date field is shown and `undefined` otherwise. On error it shows `new Notice(r.error)` and keeps the dialog open. On success it closes.

- [ ] **Step 6: Wire up the menus.**
  - `openCompleteMenu`, for a completed objective or an open exam: a menu whose only item is "Edit…" (icon `pencil`), labelled with the title via `setIsLabel` like the reading menu.
  - For open objectives, add "Edit…" at the end of the existing menu (separator first) whenever `editKinds(obj).length > 0`. Readings and progress objectives get no Edit item.
  - `course.ts`: a row is clickable when `!ended && !closed && hasMenu(o)`. Done rows keep the `is-done` class and become clickable too.
  - `home.ts` `renderRow`: clickable whenever `!ended`, since Home lists only open objectives.

- [ ] **Step 7: Run `npx vitest run && npx tsc --noEmit && npm run build`.** Expected: all PASS, and the build writes `main.js` with no errors.

- [ ] **Step 8: Commit.**

```bash
git add src tests
git commit -m "feat: Edit dialog to change an objective's type or date, from every objective's menu"
```

- [ ] **Step 9: Manual check in Obsidian (the user's step).** Copy `main.js`, `manifest.json` and `styles.css` into the real vault's plugin folder. Then: move a delayed assignment's date, switch a done lecture to a lab (it stays DONE, its evidence link still works, XP goes up by 5), and try a date outside the run (a Notice explains why, and the dialog stays open).
