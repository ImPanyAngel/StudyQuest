# StudyQuest — Evidence Picker Starts in the Course Folder: Short Design

Dec 3, 2026 · small change.

## Intent

The "Mark Done" file picker lists every file in the vault, so finding the right one is slow. It should start with only the files from the objective's course folder (e.g. `Courses/DSAIT4015/`), which is where the evidence almost always is.

## Decided by the user

- **Approach A:** the picker shows only the course folder's files, with a way out to every vault file.

## Approaches

- **A. Course folder only, with a "Show all files" way out (chosen).** Short list in the common case; files kept elsewhere (e.g. Obsidian's shared attachments folder) can still be picked.
- B. Course folder files first, the rest of the vault below. Rejected: the long list is still there, so less tidy.
- C. Course folder only, no way out. Rejected: evidence kept outside the folder could never be used.

## Claude's calls

- **Which files:** every file under the course's folder, subfolders included, most recently changed first (same order as today). The folder is looked up from the objective's run and course (`state.runs.get(obj.run).courses.get(obj.course).folder`), matched to the vault ignoring case and slashes, the same way `sameFolder` compares folders.
- **The way out:** a last row, "Show all vault files", is always at the bottom of the list, whatever is typed. Choosing it switches the same picker to every vault file and keeps what was typed. In the all-files view the last row reads "Only Courses/DSAIT4015/" to switch back. A hint under the list says so.
- **Fallback:** if the course has no folder, or the folder isn't in the vault, the picker opens on all files, as today, with no switch row.
- **Unchanged:** the placeholder, the "used · …" marking, the file checks, refusals keeping the picker open, and how picking a file completes the objective.
- The pure part (is this path inside that folder) goes in `src/core/folders.ts` with unit tests; the picker change stays in `src/ui/evidence-picker.ts`.

## Non-goals

- Remembering the last view between openings.
- Changing where files are saved or how course folders are made.

## Testing

- Unit tests for the "path inside folder" helper: subfolders, case and slash differences, and `Courses/DSAIT40` not matching `Courses/DSAIT4015/...`.
- Manual check in the vault: Mark Done shows only the course folder's files; "Show all vault files" shows everything and keeps the typed text; switching back works; a course whose folder is missing opens on all files.
