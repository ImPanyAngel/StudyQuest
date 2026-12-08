# Edit an objective (due date and type)

## Why

Real life moves things: an assignment gets delayed, or a lab gets logged as a lecture by mistake. Today an objective can't be changed at all. The only way out is the 30-minute undo, which deletes it, and only while it has no progress. You should be able to fix the date or the type at any time, without giving up "Honest by design: no deleting."

## Goals

- Change an assignment's due date, or an exam's date, while the run is open.
- Switch an objective's type among lecture, lab and assignment, including objectives already marked done.
- Every change is recorded in the log as a correction, the same way run date corrections are.

## Non-goals

- Deleting objectives. The 30-minute undo stays exactly as it is.
- Changing the type of readings or exams, or changing anything else into one.
- Editing titles, steps or reading levels.
- Unlocking run dates.

## Anti-goals

- Anything that lets missed work disappear before a run closes.
- Losing a done objective's evidence file or completion because of an edit.

## Approaches

1. **Remove the locks.** Delete anything at any time, and fix mistakes by deleting and re-adding. Simple, but it drops the honesty rule and loses the evidence on anything deleted. Rejected.
2. **An Edit action that records a correction event (picked).** Fixes dates and types while missed work still shows and done work keeps its evidence.

## Rules

- **Allowed changes.**
  - Lecture, lab and assignment can switch among each other. Switching to assignment needs a due date. Switching away from assignment drops the date.
  - An assignment's due date can move. It has to stay inside the run's dates; with no end date set, any date is allowed (today's add rule).
  - An exam's date can move, but has to stay inside exam week (today's add rule). Its type can't change.
  - Readings (and the retired progress type) can't be edited, so they get no Edit entry.
- **Done objectives.** Done lectures, labs and assignments can still be edited. The completion and its evidence file stay attached (all three types take evidence). XP follows the new type, because XP is calculated by replaying the log.
- **Closed runs.** Edits are refused, like every other change to a closed run.
- **No-op.** An edit that changes nothing is refused.

## Design

- **New event `objective_corrected`** `{ obj, kind, date? }`. It carries the full new values, like `quarter_dates_corrected`. `date` is present only when the new type is assignment or exam. Replay checks the rules above against the run's dates at the event's time. Old logs load unchanged.
- **New action `correctObjective`** `{ obj, kind, date? }`. It plans the event and gives the same error messages replay would.
- **IDs don't change.** An objective's id keeps its original type code (e.g. a lecture's `L03` stays after it becomes a lab). Ids are internal, and numbering counts every id ever used, so new objectives never collide.
- **UI.** Each objective's click menu gets an **Edit…** entry that opens a small dialog with a type dropdown (lecture/lab/assignment, or just "Exam" shown as fixed) and a date field when the type needs one. Done objectives and exams have no click menu today, so they get one that holds Edit, on both the course page and Home, while the run hasn't ended or closed (the same rule that already decides whether rows are clickable).

## Left to the builder

- The dialog's exact layout and wording.
- Whether Edit sits above or below Mark Done in the menu.
- Whether open exams also show their "sat" state in the new menu (not required).
