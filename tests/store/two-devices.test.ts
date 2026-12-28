import { ProgressLog, type Files } from "../../src/store/progress-log";
import { QuestStore } from "../../src/store/quest-store";
import { runScore } from "../../src/core/derive";
import { Q2 } from "../core/fixtures";

/** One device's copy of the vault. */
function vault(): Files & { data: Map<string, string> } {
  const data = new Map<string, string>();
  let made = false;
  return {
    data,
    exists: async (p) => data.has(p) || made,
    mkdir: async () => void (made = true),
    list: async () => ({ files: [...data.keys()], folders: [] }),
    read: async (p) => data.get(p) ?? "",
    write: async (p, text) => void data.set(p, text),
  };
}

let now: Date;
const clock = () => now;
const later = (min: number) => (now = new Date(now.getTime() + min * 60_000));

/** A Mac holding a run with one lecture, and a tablet that has synced it. */
async function pair() {
  now = new Date("2026-11-16T10:00:00.000Z");
  const files = { mac: vault(), tab: vault() };
  const make = (d: "mac" | "tab") => new QuestStore(new ProgressLog(files[d], "P", d), clock, undefined, d);
  const mac = make("mac");
  const tab = make("tab");
  const sync = async () => {
    for (const [k, v] of files.mac.data) if (k.endsWith(".mac.md")) await files.tab.write(k, v);
    for (const [k, v] of files.tab.data) if (k.endsWith(".tab.md")) await files.mac.write(k, v);
    await files.mac.mkdir("P");
    await files.tab.mkdir("P");
    await mac.load();
    await tab.load();
  };
  await mac.dispatch({ type: "createRun", name: Q2.name, start: Q2.start, end: Q2.end });
  await mac.dispatch({ type: "addCourse", run: Q2.run, code: "C1", name: "Course", folder: "C1/" });
  await mac.dispatch({ type: "addObjective", run: Q2.run, course: "C1", kind: "lecture", title: "L1" });
  later(1);
  await sync();
  return { mac, tab, sync };
}
const lecture1 = (s: QuestStore) => [...s.state.objectives.values()].find((o) => o.title === "L1")!;

test("work done on the tablet shows up on the Mac", async () => {
  const { mac, tab, sync } = await pair();
  expect((await tab.dispatch({ type: "completeWithEvidence", obj: lecture1(tab).id, path: "C1/A.md" })).ok).toBe(true);
  await sync();
  expect(lecture1(mac).completed?.evidence).toBe("C1/A.md");
});

test("objectives added on both devices while offline are both kept", async () => {
  const { mac, tab, sync } = await pair();
  await mac.dispatch({ type: "addObjective", run: Q2.run, course: "C1", kind: "lecture", title: "From Mac" });
  await tab.dispatch({ type: "addObjective", run: Q2.run, course: "C1", kind: "lecture", title: "From tablet" });
  await sync();
  for (const s of [mac, tab]) expect([...s.state.objectives.values()].map((o) => o.title).sort()).toEqual(["From Mac", "From tablet", "L1"]);
});

test("a device that closes a run before syncing doesn't lose the other's finished work", async () => {
  const { mac, tab, sync } = await pair();
  await mac.dispatch({ type: "completeWithEvidence", obj: lecture1(mac).id, path: "C1/A.md" });
  now = new Date("2027-01-31T08:00:00.000Z");
  await tab.runDailyCheck();
  expect(runScore(tab.state, Q2.run).done).toBe(0);
  await sync();
  for (const s of [mac, tab]) expect(runScore(s.state, Q2.run)).toEqual({ done: 1, total: 1, pct: 100, tier: 5 });
});

test("re-reading a log with nothing new doesn't redraw", async () => {
  const { tab } = await pair();
  let calls = 0;
  tab.subscribe(() => calls++);
  await tab.load();
  expect(calls).toBe(0);
});
