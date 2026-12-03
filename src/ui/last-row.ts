/**
 * Puts `row` at the end of `items`, trimming items so the row survives a list
 * that shows at most `limit` rows (Obsidian's SuggestModal cuts at 100).
 * A limit of 0 or less means no limit.
 */
export function withLastRow<T>(items: T[], row: T, limit: number): T[] {
  return [...(limit > 0 ? items.slice(0, limit - 1) : items), row];
}

/** The evidence picker's switch row: where it goes, prefixed with a "no matches" note when the current view found nothing. */
export function switchRowLabel(switchTo: "course" | "all", folder: string, noMatches: boolean): string {
  if (switchTo === "all") return noMatches ? "No matches here · Show all vault files" : "Show all vault files";
  return noMatches ? `No matches · Only ${folder}` : `Only ${folder}`;
}
