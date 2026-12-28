import { ProgressLog, adoptOldLog, type Files } from "../../src/store/progress-log";

/** In-memory stand-in for Obsidian's file adapter. */
function fakeFiles(): Files & { rename(from: string, to: string): Promise<void>; data: Map<string, string>; dirs: Set<string> } {
  const data = new Map<string, string>();
  const dirs = new Set<string>();
  return {
    data,
    dirs,
    exists: async (p) => data.has(p) || dirs.has(p),
    mkdir: async (p) => void dirs.add(p),
    list: async (p) => ({ files: [...data.keys()].filter((f) => f.startsWith(p + "/") && !f.slice(p.length + 1).includes("/")), folders: [] }),
    read: async (p) => {
      if (!data.has(p)) throw new Error(`no ${p}`);
      return data.get(p)!;
    },
    write: async (p, text) => void data.set(p, text),
    rename: async (from, to) => {
      if (dirs.has(to)) throw new Error("exists");
      dirs.delete(from);
      dirs.add(to);
      for (const [k, v] of [...data]) {
        if (!k.startsWith(from + "/")) continue;
        data.delete(k);
        data.set(to + k.slice(from.length), v);
      }
    },
  };
}

const DIR = "StudyQuest/progress";
const OLD = ".obsidian/plugins/studyquest/log";

test("append creates the folder and this device's file for the run, then adds lines on new lines", async () => {
  const f = fakeFiles();
  const log = new ProgressLog(f, DIR, "mac1");
  await log.append("R", ['{"a":1}']);
  await log.append("R", ['{"b":2}', '{"c":3}']);
  expect(f.dirs.has(DIR)).toBe(true);
  expect(f.data.get(`${DIR}/R.mac1.md`)).toBe('{"a":1}\n{"b":2}\n{"c":3}\n');
});

test("two devices write separate files and each reads both", async () => {
  const f = fakeFiles();
  const mac = new ProgressLog(f, DIR, "mac1");
  const tab = new ProgressLog(f, DIR, "tab1");
  await mac.append("R", ["1"]);
  await tab.append("R", ["2"]);
  expect([...f.data.keys()].sort()).toEqual([`${DIR}/R.mac1.md`, `${DIR}/R.tab1.md`]);
  expect((await mac.readAll()).sort()).toEqual(["1\n", "2\n"]);
  expect((await tab.readAll()).sort()).toEqual(["1\n", "2\n"]);
});

test("readAll ignores other files and a missing folder", async () => {
  const f = fakeFiles();
  const log = new ProgressLog(f, DIR, "mac1");
  expect(await log.readAll()).toEqual([]);
  await log.append("A", ["1"]);
  f.data.set(`${DIR}/notes.txt`, "x");
  expect(await log.readAll()).toEqual(["1\n"]);
});

test("only another device's progress files count as incoming", () => {
  const log = new ProgressLog(fakeFiles(), DIR, "mac1");
  expect(log.isIncoming(`${DIR}/R.tab1.md`)).toBe(true);
  expect(log.isIncoming(`${DIR}/R.mac1.md`)).toBe(false);
  expect(log.isIncoming("Courses/C1/R.tab1.md")).toBe(false);
});

test("importing merges into an existing file without gluing lines together", async () => {
  const f = fakeFiles();
  const log = new ProgressLog(f, DIR, "mac1");
  await log.append("R", ["new"]);
  await log.importText("R", "old1\nold2");
  expect(f.data.get(`${DIR}/R.mac1.md`)).toBe("new\nold1\nold2\n");
});

test("the old plugin-folder log is copied over and kept as a backup, once", async () => {
  const f = fakeFiles();
  f.dirs.add(OLD);
  f.data.set(`${OLD}/A.jsonl`, "1\n2\n");
  f.data.set(`${OLD}/B.jsonl`, "3");
  const log = new ProgressLog(f, DIR, "mac1");
  expect(await adoptOldLog(f, OLD, log)).toBe(2);
  expect(f.data.get(`${DIR}/A.mac1.md`)).toBe("1\n2\n");
  expect(f.data.get(`${DIR}/B.mac1.md`)).toBe("3\n");
  expect(f.data.get(`${OLD}-backup/A.jsonl`)).toBe("1\n2\n");
  expect(f.data.get(`${OLD}-backup/B.jsonl`)).toBe("3");
  expect(await adoptOldLog(f, OLD, log)).toBe(0);
  expect(f.data.get(`${DIR}/A.mac1.md`)).toBe("1\n2\n");
});

test("an earlier backup is never overwritten", async () => {
  const f = fakeFiles();
  f.dirs.add(OLD).add(`${OLD}-backup`);
  f.data.set(`${OLD}-backup/A.jsonl`, "first");
  f.data.set(`${OLD}/A.jsonl`, "second");
  await adoptOldLog(f, OLD, new ProgressLog(f, DIR, "mac1"));
  expect(f.data.get(`${OLD}-backup/A.jsonl`)).toBe("first");
  expect(f.data.get(`${OLD}-backup-2/A.jsonl`)).toBe("second");
});

test("a copy that doesn't read back leaves the old log where it was", async () => {
  const f = fakeFiles();
  f.dirs.add(OLD);
  f.data.set(`${OLD}/A.jsonl`, "1\n");
  f.write = async () => undefined;
  await expect(adoptOldLog(f, OLD, new ProgressLog(f, DIR, "mac1"))).rejects.toThrow();
  expect(f.data.get(`${OLD}/A.jsonl`)).toBe("1\n");
});
