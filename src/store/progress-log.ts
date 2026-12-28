import { joinForAppend, type LogPort } from "./quest-store";

/** The file access the log needs. */
export interface Files {
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<void>;
  list(path: string): Promise<{ files: string[]; folders: string[] }>;
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
}

/** Where progress lives: an ordinary vault folder, so every kind of sync carries it. */
export const PROGRESS_DIR = "StudyQuest/progress";

/**
 * The event log, one JSON event per line, in `<dir>/<run>.<device>.md`. Each device writes only
 * its own files and reads everyone's, so syncing never has two versions of one file to merge.
 * The files are `.md` because Obsidian Sync leaves out unknown file types unless told otherwise.
 */
export class ProgressLog implements LogPort {
  constructor(
    private files: Files,
    readonly dir: string,
    private device: string,
  ) {}

  async readAll(): Promise<string[]> {
    if (!(await this.files.exists(this.dir))) return [];
    const { files } = await this.files.list(this.dir);
    return Promise.all(files.filter((p) => p.endsWith(".md")).map((p) => this.files.read(p)));
  }

  async append(runId: string, lines: string[]): Promise<void> {
    if (!(await this.files.exists(this.dir))) await this.files.mkdir(this.dir);
    const path = `${this.dir}/${runId}.${this.device}.md`;
    const existing = (await this.files.exists(path)) ? await this.files.read(path) : "";
    await this.files.write(path, existing + joinForAppend(existing, lines));
  }

  /** Adds an older log's text for a run. Duplicate events are harmless: replay dedupes by id. */
  async importText(runId: string, text: string): Promise<void> {
    const lines = linesOf(text);
    if (lines.length) await this.append(runId, lines);
  }

  /** A progress file some other device wrote, so a change to it is news here. */
  isIncoming(path: string): boolean {
    return path.startsWith(`${this.dir}/`) && path.endsWith(".md") && !path.endsWith(`.${this.device}.md`);
  }
}

const linesOf = (text: string) => text.split(/\r?\n/).filter((l) => l.trim() !== "");

/**
 * Copies the log that 1.0.0 kept in the plugin's own folder into `log`, then renames the old
 * folder to a backup so it's only read once. Resolves to the number of files copied.
 */
export async function adoptOldLog(files: Files & { rename(from: string, to: string): Promise<void> }, oldDir: string, log: ProgressLog): Promise<number> {
  if (!(await files.exists(oldDir))) return 0;
  const old = (await files.list(oldDir)).files.filter((p) => p.endsWith(".jsonl"));
  const wanted: string[] = [];
  for (const p of old) {
    const text = await files.read(p);
    wanted.push(...linesOf(text));
    await log.importText(p.slice(p.lastIndexOf("/") + 1, -".jsonl".length), text);
  }
  const copied = new Set((await log.readAll()).flatMap(linesOf));
  if (!wanted.every((l) => copied.has(l))) throw new Error("the old log didn't copy over completely");
  let backup = `${oldDir}-backup`;
  for (let n = 2; await files.exists(backup); n++) backup = `${oldDir}-backup-${n}`;
  await files.rename(oldDir, backup);
  return old.length;
}
