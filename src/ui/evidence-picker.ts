import { FuzzySuggestModal, Notice, TFile, TFolder, type App, type FuzzyMatch } from "obsidian";
import { evidenceOwner } from "../core/derive";
import { CHECKED_EXTENSIONS, checkEvidence } from "../core/file-checks";
import { inFolder, sameFolder } from "../core/folders";
import { switchRowLabel, withLastRow } from "./last-row";
import type { ObjectiveState } from "../core/state";
import { PROGRESS_DIR } from "../store/progress-log";
import type { QuestStore } from "../store/quest-store";

type View = "course" | "all";
/** The last row of the list: switches between the course folder's files and every vault file. */
type SwitchRow = { switchTo: View; noMatches: boolean };
type PickItem = TFile | SwitchRow;

/** Searchable list of vault files, starting with the course folder's; picking one completes the objective (DONE) with that file as evidence, after the file checks pass. */
export class EvidencePicker extends FuzzySuggestModal<PickItem> {
  private allFiles: TFile[] | null = null;
  private courseFiles: TFile[] | null = null;
  /** The course's folder as the vault has it, or null when the course has none or it isn't in the vault: then there's only the all-files view. */
  private folder: string | null;
  private view: View;
  /** A picked file is being read and checked; further picks wait. */
  private checking = false;
  private closed = false;

  constructor(
    app: App,
    private store: QuestStore,
    private obj: ObjectiveState,
  ) {
    super(app);
    this.setPlaceholder(`Pick the file that proves "${obj.title}"`);
    const folder = store.state.runs.get(obj.run)?.courses.get(obj.course)?.folder ?? "";
    const match = folder.trim() === "" ? undefined : app.vault.getAllLoadedFiles().find((f) => f instanceof TFolder && sameFolder(f.path, folder));
    // The vault's spelling, so the label shows the folder's real capitals.
    this.folder = match ? `${match.path}/` : null;
    this.view = this.folder ? "course" : "all";
    if (this.folder) this.setInstructions([{ command: "Last row", purpose: "switch between the course folder and all files" }]);
  }

  /** Called on every keystroke, so each view's sorted list is built once per opening. */
  getItems(): TFile[] {
    // Recently changed files first. StudyQuest's own progress files prove nothing, so they're left out.
    this.allFiles ??= this.app.vault.getFiles().filter((f) => !inFolder(f.path, PROGRESS_DIR)).sort((a, b) => b.stat.mtime - a.stat.mtime);
    if (this.view === "all" || !this.folder) return this.allFiles;
    const folder = this.folder;
    this.courseFiles ??= this.allFiles.filter((f) => inFolder(f.path, folder));
    return this.courseFiles;
  }

  getItemText(item: PickItem): string {
    return item instanceof TFile ? item.path : this.switchLabel(item);
  }

  private switchLabel(row: SwitchRow): string {
    return switchRowLabel(row.switchTo, this.folder ?? "", row.noMatches);
  }

  /** The fuzzy matches, then the switch row, which stays last whatever is typed. */
  getSuggestions(query: string): FuzzyMatch<PickItem>[] {
    const matches = super.getSuggestions(query);
    if (!this.folder) return matches;
    const row: SwitchRow = { switchTo: this.view === "course" ? "all" : "course", noMatches: matches.length === 0 };
    // The modal shows at most `limit` rows, so make room for the switch row inside them.
    return withLastRow<FuzzyMatch<PickItem>>(matches, { item: row, match: { score: 0, matches: [] } }, this.limit);
  }

  renderSuggestion(match: FuzzyMatch<PickItem>, el: HTMLElement): void {
    if (!(match.item instanceof TFile)) {
      el.addClass("sq-evidence-switch");
      el.setText(this.switchLabel(match.item));
      return;
    }
    super.renderSuggestion(match, el);
    const owner = evidenceOwner(this.store.state, match.item.path);
    if (owner) {
      el.addClass("sq-evidence-used");
      el.createDiv({ cls: "sq-evidence-owner", text: `used · ${owner.course} · ${owner.title}` });
    }
  }

  // Overrides the default so the switch row, a used file or a refused file keeps the picker open.
  selectSuggestion(match: FuzzyMatch<PickItem>, evt: MouseEvent | KeyboardEvent): void {
    if (!(match.item instanceof TFile)) {
      this.view = match.item.switchTo;
      // Re-run the search on what's typed, in the new view.
      this.inputEl.dispatchEvent(new Event("input"));
      // A mouse click on the row takes focus from the search box; give it back so typing goes on.
      this.inputEl.focus();
      return;
    }
    const owner = evidenceOwner(this.store.state, match.item.path);
    if (owner) {
      new Notice(`That file already proves ${owner.course} · ${owner.title}.`);
      return;
    }
    if (this.checking) {
      new Notice("Still checking the last file…");
      return;
    }
    if (!CHECKED_EXTENSIONS.includes(match.item.extension.toLowerCase())) {
      super.selectSuggestion(match, evt);
      return;
    }
    this.checking = true;
    const picked = match.item;
    void this.check(picked)
      .then((refusal) => {
        if (this.closed) return; // closed while reading: say nothing, complete nothing
        if (refusal) new Notice(refusal);
        else super.selectSuggestion(match, evt);
      })
      .finally(() => (this.checking = false));
  }

  /** Reads the picked file and runs its rule. Returns the reason it's refused, or null when it passes. */
  private async check(picked: TFile): Promise<string | null> {
    const f = this.app.vault.getFileByPath(picked.path);
    if (!f) return `"${picked.path}" is no longer in the vault.`;
    try {
      return checkEvidence(f.extension, await this.app.vault.cachedRead(f));
    } catch {
      return `Couldn't read "${f.path}".`;
    }
  }

  onClose(): void {
    this.closed = true;
    super.onClose();
  }

  onChooseItem(f: PickItem): void {
    if (!(f instanceof TFile)) return;
    // The list was built when the picker opened; the file may have gone since.
    if (!this.app.vault.getFileByPath(f.path)) {
      new Notice(`"${f.path}" is no longer in the vault.`);
      return;
    }
    void this.store.dispatch({ type: "completeWithEvidence", obj: this.obj.id, path: f.path }).then((r) => {
      if (!r.ok) new Notice(r.error);
    });
  }
}
