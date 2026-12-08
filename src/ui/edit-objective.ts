import { Modal, Notice, Setting, type App } from "obsidian";
import { DATED_KINDS, KIND_NAMES, type Kind } from "../core/events";
import { editKinds } from "../core/replay";
import type { ObjectiveState } from "../core/state";
import type { QuestStore } from "../store/quest-store";
import { editDateFrom, editDateHint } from "./parts";

/** A small dialog to fix an objective's type (lecture/lab/assignment) or its date. */
export function openEditObjective(app: App, store: QuestStore, obj: ObjectiveState): void {
  new EditObjectiveModal(app, store, obj).open();
}

class EditObjectiveModal extends Modal {
  private kind: Kind;
  private date: string;
  private saving = false;
  private dateInput: HTMLInputElement | null = null;

  constructor(
    app: App,
    private store: QuestStore,
    private obj: ObjectiveState,
  ) {
    super(app);
    this.kind = obj.kind;
    this.date = obj.date ?? "";
  }

  onOpen(): void {
    this.titleEl.setText(`Edit · ${this.obj.title}`);
    this.render();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    const el = this.contentEl;
    el.empty();
    const kinds = editKinds(this.obj);

    const type = new Setting(el).setName("Type");
    if (kinds.length > 1) {
      type.addDropdown((d) => {
        for (const k of kinds) d.addOption(k, KIND_NAMES[k]);
        d.setValue(this.kind).onChange((v) => {
          this.kind = v as Kind;
          this.render();
        });
      });
    } else {
      type.setDesc(KIND_NAMES[this.kind]);
    }

    this.dateInput = null;
    if (DATED_KINDS.includes(this.kind)) {
      const date = new Setting(el).setName(this.kind === "exam" ? "Exam date" : "Due date").addText((t) => {
        t.inputEl.type = "date";
        t.setValue(this.date).onChange((v) => (this.date = v));
        this.dateInput = t.inputEl;
      });
      const run = this.store.state.runs.get(this.obj.run);
      if (run) date.setDesc(editDateHint(run, this.kind));
    }

    new Setting(el)
      .addButton((b) => b.setButtonText("Save").setCta().onClick(() => void this.save()))
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }

  private async save(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    try {
      const field = this.dateInput ? editDateFrom(this.date, this.dateInput.validity.badInput) : null;
      if (field && !field.ok) {
        new Notice(field.error);
        return;
      }
      const date = field?.value;
      const r = await this.store.dispatch({ type: "correctObjective", obj: this.obj.id, kind: this.kind, date });
      if (r.ok) this.close();
      else new Notice(r.error);
    } finally {
      this.saving = false;
    }
  }
}
