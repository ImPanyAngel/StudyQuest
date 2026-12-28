const KEY = "studyquest-device";
const CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";

/**
 * This device's short id, made on first use. It stays in the device's own storage, not in
 * data.json, which Obsidian Sync would copy to every device. If it's ever lost, a new id just
 * starts new files.
 */
export function deviceId(storage: Pick<Storage, "getItem" | "setItem">, random: () => number = Math.random): string {
  const kept = storage.getItem(KEY);
  if (kept && /^[a-z0-9]{6}$/.test(kept)) return kept;
  const id = Array.from({ length: 6 }, () => CHARS[Math.floor(random() * CHARS.length)]).join("");
  storage.setItem(KEY, id);
  return id;
}
