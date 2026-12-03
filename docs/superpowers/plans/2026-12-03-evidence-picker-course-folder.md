# Evidence Picker Starts in the Course Folder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Mark Done" opens on the objective's course-folder files only, with a last row that switches to every vault file and back.

**Architecture:** A pure `inFolder(path, folder)` helper in `src/core/folders.ts` decides membership. `EvidencePicker` keeps a `scope` ("course" | "all"), builds each view's file list once, and appends one always-present switch row to the fuzzy results by overriding `getSuggestions`.

**Tech Stack:** TypeScript, Obsidian plugin API (`FuzzySuggestModal`), Vitest (`npm test`), `npm run build` (tsc + esbuild).

**Spec:** `docs/superpowers/specs/2026-12-03-evidence-picker-course-folder-design.md`

## Global Constraints

- Switch row copy: `Show all vault files` in the course view; `Only <folder>/` in the all view (e.g. `Only Courses/DSAIT4015/`).
- Folder matching ignores case and slashes, like `sameFolder`.
- Fallback: course has no folder, or no vault folder matches it → open on all files with no switch row.
- Placeholder, "used · …" marking, file checks, refusals keeping the picker open, and completion are unchanged.
- Files sorted most recently changed first in both views.

## Review Focus

1. A sibling folder with a shared prefix (`Courses/DSAIT40` vs `Courses/DSAIT4015/…`) must not count as inside — test in Task 1.
2. Typed text that matches no file must still show the switch row, so the user can escape an empty list — manual check in Task 2.
3. Switching views keeps the typed query and refreshes the list immediately — manual check in Task 2.
4. Choosing the switch row must never close the picker or dispatch a completion — manual check in Task 2.
5. A course folder that exists but is empty opens on the course view showing only the switch row (honest, not a fallback) — manual check in Task 2.

---

### Task 1: `inFolder` helper

**Files:**
- Modify: `src/core/folders.ts`
- Test: `tests/core/folders.test.ts`

**Interfaces:**
- Produces: `export function inFolder(path: string, folder: string): boolean` — true when the vault file `path` is inside `folder` at any depth. Folder normalised with `folderChain(folder).at(-1)`; comparison lowercased; an empty/blank folder → `false`.

- [ ] **Step 1: Write the failing test** in `tests/core/folders.test.ts` (add `inFolder` to the import):

```ts
test("inFolder matches files at any depth, ignoring case and slashes", () => {
  expect(inFolder("Courses/DSAIT4015/notes.md", "Courses/DSAIT4015/")).toBe(true);
  expect(inFolder("Courses/DSAIT4015/Labs/lab3.ipynb", "Courses/DSAIT4015/")).toBe(true);
  expect(inFolder("courses/dsait4015/a.md", " /Courses//DSAIT4015 ")).toBe(true);
});

test("inFolder refuses siblings with a shared prefix, outside files and blank folders", () => {
  expect(inFolder("Courses/DSAIT4015/a.md", "Courses/DSAIT40/")).toBe(false);
  expect(inFolder("Attachments/a.png", "Courses/DSAIT4015/")).toBe(false);
  expect(inFolder("Courses/DSAIT4015", "Courses/DSAIT4015/")).toBe(false);
  expect(inFolder("Courses/X/a.md", "")).toBe(false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/core/folders.test.ts`
Expected: FAIL — `inFolder` is not exported.

- [ ] **Step 3: Implement `inFolder(path: string, folder: string): boolean` in `src/core/folders.ts`** — `path.toLowerCase().startsWith(key + "/")` where `key` is the normalised folder lowercased.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/core/folders.ts tests/core/folders.test.ts
git commit -m "feat: inFolder helper for course folder membership"
```

### Task 2: Picker opens on the course folder, with a switch row

**Files:**
- Modify: `src/ui/evidence-picker.ts`
- Modify: `styles.css` (one class for the switch row)

**Interfaces:**
- Consumes: `inFolder(path, folder)` and `sameFolder(a, b)`, `folderChain(path)` from `src/core/folders.ts`.

- [ ] **Step 1: Find the course folder and the starting view.** In the constructor, read `store.state.runs.get(obj.run)?.courses.get(obj.course)?.folder`. Keep it as `private folder: string | null` — `null` when blank or when no loaded `TFolder` (`app.vault.getAllLoadedFiles()`) satisfies `sameFolder(f.path, folder)`. `private scope: "course" | "all"` starts at `"course"` when `folder` is set, else `"all"`.

- [ ] **Step 2: Items are files or the switch row.** Change the modal's type to `FuzzySuggestModal<PickItem>` with `type PickItem = TFile | { switchTo: "course" | "all" }`. `getItems()` returns the current view's files (all files sorted by mtime once, the course view filtered from it with `inFolder` once). `getItemText` returns `f.path` for files, the row's label for the switch row.

- [ ] **Step 3: Always append the switch row.** Override `getSuggestions(query)`: `super.getSuggestions(query)` then, when `folder` is set, push `{ item: { switchTo: other scope }, match: { score: 0, matches: [] } }` last, whatever the query. When `folder` is null, return the super result unchanged.

- [ ] **Step 4: Render and select the row.** `renderSuggestion`: switch row → its label with class `sq-evidence-switch` (muted, italic in `styles.css`); files unchanged. `selectSuggestion`: switch row first — set `scope`, then `this.inputEl.dispatchEvent(new Event("input"))` to refresh with the typed text kept; never call `super`, so the picker stays open. Files go through the existing path unchanged. `onChooseItem` ignores the switch row.

- [ ] **Step 5: Hint.** When `folder` is set, `this.setInstructions([{ command: "Last row", purpose: "switch between course folder and all files" }])`.

- [ ] **Step 6: Build and test**

Run: `npm run build && npm test`
Expected: no type errors; all tests pass.

- [ ] **Step 7: Manual check in the real vault** (install the built plugin as before):
  - Mark Done on a DSAIT4015 objective lists only `Courses/DSAIT4015/…` files, newest first, with `Show all vault files` last.
  - Type text that matches nothing → the list shows only the switch row.
  - Type `lab`, choose `Show all vault files` → all vault files matching `lab`, query kept, last row `Only Courses/DSAIT4015/`; choose it → back to the course view.
  - A used file still shows "used · …" and refuses; a good file still completes the objective.
  - A course whose folder was removed from the vault → all files, no switch row.

- [ ] **Step 8: Commit**

```bash
git add src/ui/evidence-picker.ts styles.css
git commit -m "feat: Mark Done picker starts in the course folder, with a switch to all files"
```
