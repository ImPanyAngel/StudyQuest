import { examWeek, formatRunDates, formatShort, type LocalDate } from "../core/dates";
import { KIND_NAMES, type Kind } from "../core/events";
import type { Badge, BadgeId, RunRewards } from "../core/rewards";
import { err, ok, type Result } from "../core/result";
import type { ObjectiveState } from "../core/state";

/**
 * The End date field's value. Empty means no end date. A half-typed date input also reports
 * an empty value, but flags `badInput`, so it's refused rather than read as blank.
 */
export function endDateFrom(value: string, badInput: boolean): Result<string | undefined> {
  if (badInput) return err("Finish the End date, or clear it to leave the run without one.");
  return ok(value || undefined);
}

/** The Edit dialog's date field. A half-typed date reports an empty value but flags `badInput`. */
export function editDateFrom(value: string, badInput: boolean): Result<string | undefined> {
  if (badInput) return err("Finish typing the date first.");
  return ok(value || undefined);
}

/** The range a corrected date must fall in, shown under the Edit dialog's date field. */
export function editDateHint(run: { start: LocalDate; end?: LocalDate }, kind: Kind): string {
  if (run.end === undefined) return "Any date: the run has no end date yet";
  if (kind === "exam") {
    const week = examWeek(run.end);
    return `Within exam week: ${formatShort(week.from)} → ${formatShort(week.to)}, and not before today`;
  }
  return `Within the run: ${formatRunDates(run.start, run.end)}`;
}

/** For rows grouped by course: true at the first row of each course after the first. */
export function courseBreaks(courses: string[]): boolean[] {
  return courses.map((c, i) => i > 0 && c !== courses[i - 1]);
}

export type Route =
  | { tab: "home" }
  | { tab: "setup" }
  | { tab: "course"; run: string; course: string }
  | { tab: "hall" }
  | { tab: "run"; run: string }
  | { tab: "creation"; run: string }
  | { tab: "character"; run: string };
export type Navigate = (r: Route) => void;

export const KIND_LABELS: Record<Kind, string> = KIND_NAMES;

export function renderTypeTag(parent: HTMLElement, kind: Kind): void {
  parent.createSpan({ cls: "sq-tag", text: KIND_LABELS[kind].toUpperCase() });
}

/** Date (or "overdue") and step count, shared by Home and the course view. */
export function renderObjectiveMeta(parent: HTMLElement, o: ObjectiveState, overdue = false): void {
  if (o.steps) parent.createSpan({ cls: "sq-steps", text: `${o.stepsDone.filter(Boolean).length}/${o.steps.length}` });
  if (o.date) {
    const label = o.kind === "exam" ? "exam" : overdue ? "overdue · due" : "due";
    parent.createSpan({ cls: "sq-date", text: `${label} ${formatShort(o.date)}` });
  }
}

export function renderSprite(parent: HTMLElement): void {
  const sprite = parent.createDiv({ cls: "sq-sprite" });
  for (const part of ["head", "body", "leg-l", "leg-r"]) sprite.createDiv({ cls: `sq-sprite-${part}` });
}

/** DONE (stored as "silver") or SAT when complete; otherwise STAIN on a closed run, OPEN on a running one. */
export function markOf(o: ObjectiveState, closed: boolean): { kind: string; text: string } {
  const tier = o.completed?.tier;
  const kind = tier === "silver" ? "done" : (tier ?? (closed ? "stain" : "open"));
  return { kind, text: kind.toUpperCase() };
}

export function renderMark(parent: HTMLElement, o: ObjectiveState, closed: boolean): void {
  const m = markOf(o, closed);
  parent.createSpan({ cls: `sq-mark is-${m.kind}`, text: m.text });
}

export function stainLabel(n: number): string {
  return n === 0 ? "no stains" : n === 1 ? "1 stain" : `${n} stains`;
}

/** "Level N", coins, and the XP bar toward the next level. */
export function renderLevel(parent: HTMLElement, r: RunRewards): void {
  const box = parent.createDiv({ cls: "sq-level" });
  const line = box.createDiv({ cls: "sq-level-line" });
  line.createSpan({ cls: "sq-level-n", text: `Level ${r.level.level}` });
  line.createSpan({ cls: "sq-coins", text: `${r.coins} coins` });
  const bar = box.createDiv({ cls: "sq-xp-bar" });
  bar.setAttr("title", `${r.level.xpIntoLevel} / ${r.level.xpForNextLevel} XP to level ${r.level.level + 1}`);
  bar.createSpan({ cls: "sq-xp-fill" }).setCssStyles({ width: `${(100 * r.level.xpIntoLevel) / r.level.xpForNextLevel}%` });
}

/** Obsidian's built-in (Lucide) icon for each badge. */
export const BADGE_ICONS: Record<BadgeId, string> = {
  "course-complete": "graduation-cap",
  "lecture-sweep": "book-open",
  "first-prestige": "award",
  "tier-3": "medal",
  "tier-5": "crown",
};

/** Hover text: "Course complete · DSAIT4005" for in-run badges, the name alone for permanent ones. */
export function badgeLabel(b: Badge): string {
  return b.course ? `${b.name} · ${b.course}` : b.name;
}
