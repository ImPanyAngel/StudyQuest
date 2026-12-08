import { Modal, Notice, Setting, type App } from "obsidian";
import { DATED_KINDS, KIND_NAMES, type Kind } from "../core/events";
import { editKinds } from "../core/replay";
import type { ObjectiveState } from "../core/state";
import type { QuestStore } from "../store/quest-store";

/** A small dialog to fix an objective's type (lecture/lab/assignment) or its date. */
export function openEditObjective(app: App, store: QuestStore, obj: ObjectiveState): void {
  new EditObjectiveModal(app, store, obj).open();
}

class EditObjectiveModal extends Modal {
  private kind: Kind;
  private date: string;
  private saving = false;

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

    if (DATED_KINDS.includes(this.kind)) {
      new Setting(el).setName(this.kind === "exam" ? "Exam date" : "Due date").addText((t) => {
        t.inputEl.type = "date";
        t.setValue(this.date).onChange((v) => (this.date = v));
      });
    }

    new Setting(el)
      .addButton((b) => b.setButtonText("Save").setCta().onClick(() => void this.save()))
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }

  private async save(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    try {
      const date = DATED_KINDS.includes(this.kind) ? this.date : undefined;
      const r = await this.store.dispatch({ type: "correctObjective", obj: this.obj.id, kind: this.kind, date });
      if (r.ok) this.close();
      else new Notice(r.error);
    } finally {
      this.saving = false;
    }
  }
}
