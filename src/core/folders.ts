/** Vault folder paths for courses. Pure: the vault side lives in src/store/course-folders.ts. */

const FORBIDDEN = ["\\", ":", "*", "?", '"', "<", ">", "|"];

const ROOT = "Courses";

/** Where a course's folder goes: always inside Courses/. An empty field gives Courses/<CODE>/; a typed "Courses/" prefix isn't doubled. */
export function courseFolder(typed: string, code: string): string {
  const parts = folderChain(typed).at(-1)?.split("/") ?? [];
  if (parts[0]?.toLowerCase() === ROOT.toLowerCase()) parts.shift();
  return `${[ROOT, ...(parts.length ? parts : [code.trim()])].join("/")}/`;
}

/** The normalised path and each of its parents, outermost first: "Courses/X/" → ["Courses", "Courses/X"]. */
export function folderChain(path: string): string[] {
  const parts = path
    .split("/")
    .map((p) => p.trim())
    .filter((p) => p !== "");
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

export function folderError(path: string): string | null {
  const full = folderChain(path).at(-1);
  if (!full) return "A course folder needs a name.";
  const parts = full.split("/");
  if (parts.some((p) => p === "." || p === "..")) return "A folder path can't contain . or .. parts.";
  const ch = FORBIDDEN.find((c) => path.includes(c));
  return ch ? `A folder name can't contain ${ch}.` : null;
}

/** Two paths name the same folder: slashes and spaces normalised, compared ignoring case (macOS folders are case-insensitive). */
export function sameFolder(a: string, b: string): boolean {
  const key = (p: string) => (folderChain(p).at(-1) ?? "").toLowerCase();
  return key(a) === key(b);
}

/** The vault file `path` is inside `folder`, at any depth: slashes and spaces normalised, case ignored, like `sameFolder`. */
export function inFolder(path: string, folder: string): boolean {
  const key = folderChain(folder).at(-1)?.toLowerCase();
  return key !== undefined && path.toLowerCase().startsWith(`${key}/`);
}
