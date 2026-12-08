import { replay } from "../../src/core/replay";
import { badgesEarnedBy, levelFor, objectiveXp, permanentBadges, runBadges, runRewards } from "../../src/core/rewards";
import { Q2, at, ev } from "./fixtures";

const R = Q2.run;
const start = () => [ev.created(), ev.course(R, "C1")];
const xpOf = (events: Parameters<typeof replay>[0], obj: string) => objectiveXp(replay(events).objectives.get(obj)!);

describe("XP per objective", () => {
  test("lecture, lab and assignment earn 10, 15 and 40 when done; open earns 0", () => {
    const l = ev.objective(R, "C1", "lecture", 1);
    const b = ev.objective(R, "C1", "lab", 1);
    const a = ev.objective(R, "C1", "assignment", 1, at(2), { date: "2026-12-01" });
    const done = [...start(), l, b, a, ev.completed(l.obj, "silver", at(3), "L.md"), ev.completed(b.obj, "silver", at(3), "B.md"), ev.completed(a.obj, "silver", at(3), "A.md")];
    expect([xpOf(done, l.obj), xpOf(done, b.obj), xpOf(done, a.obj)]).toEqual([10, 15, 40]);
    expect(xpOf([...start(), l], l.obj)).toBe(0);
  });

  test("a sat exam earns 50", () => {
    const x = ev.objective(R, "C1", "exam", 1, at(2), { date: "2027-01-27" });
    expect(xpOf([...start(), x, ev.completed(x.obj, "sat", "2027-01-28T08:00:00.000Z")], x.obj)).toBe(50);
  });

  test("a reading earns 5 per live bump and 20 when finished", () => {
    const r = ev.objective(R, "C1", "reading", 1, at(2), { levels: ["Chapter"] });
    const three = [...start(), r, ev.bump(r.obj, 0, at(3)), ev.bump(r.obj, 0, at(4)), ev.bump(r.obj, 0, at(5))];
    expect(xpOf(three, r.obj)).toBe(15);
    expect(xpOf([...three, ev.bumpUndone(r.obj, at(6))], r.obj)).toBe(10);
    expect(xpOf([...start(), r, ev.bump(r.obj, 0, at(3)), ev.bump(r.obj, 0, at(4)), ev.completed(r.obj, "silver", at(5))], r.obj)).toBe(30);
  });

  test("a legacy reading earns 20 when finished", () => {
    const r = ev.objective(R, "C1", "reading", 1);
    expect(xpOf([...start(), r, ev.completed(r.obj, "silver", at(3))], r.obj)).toBe(20);
  });

  test("a progress objective earns 15 when finished, nothing for steps", () => {
    const p = ev.objective(R, "C1", "progress", 1, at(2), { steps: ["a", "b"] });
    expect(xpOf([...start(), p, ev.step(p.obj, 0, at(3))], p.obj)).toBe(0);
    expect(xpOf([...start(), p, ev.step(p.obj, 0, at(3)), ev.step(p.obj, 1, at(4)), ev.completed(p.obj, "silver", at(4))], p.obj)).toBe(15);
  });
});

test("levelFor: 50 to reach level 2, then 10 more per level", () => {
  expect(levelFor(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 50 });
  expect(levelFor(49)).toEqual({ level: 1, xpIntoLevel: 49, xpForNextLevel: 50 });
  expect(levelFor(50)).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: 60 });
  expect(levelFor(109)).toEqual({ level: 2, xpIntoLevel: 59, xpForNextLevel: 60 });
  expect(levelFor(110)).toEqual({ level: 3, xpIntoLevel: 0, xpForNextLevel: 70 });
});

describe("runRewards", () => {
  test("overlapping runs keep separate XP; coins equal XP", () => {
    const career = ev.created("Career", "2026-09-01", "2027-07-15");
    const l = ev.objective(R, "C1", "lecture", 1);
    const k = ev.objective("Career", "CV", "lecture", 1);
    const s = replay([
      ...start(),
      career,
      ev.course("Career", "CV"),
      l,
      k,
      ev.completed(l.obj, "silver", at(3), "L.md"),
      ev.completed(k.obj, "silver", at(3), "K.md"),
    ]);
    expect(runRewards(s, R)).toEqual({ xp: 10, earned: 10, coins: 10, level: { level: 1, xpIntoLevel: 10, xpForNextLevel: 50 } });
    expect(runRewards(s, "Career").xp).toBe(10);
  });

  test("a run with no objectives starts at level 1 with nothing", () => {
    expect(runRewards(replay([ev.created()]), R)).toEqual({ xp: 0, earned: 0, coins: 0, level: { level: 1, xpIntoLevel: 0, xpForNextLevel: 50 } });
  });

  test("a closed run's stains add nothing", () => {
    const old = ev.created("Old", "2026-10-01", "2026-10-15", at(0));
    const l1 = ev.objective("Old", "C1", "lecture", 1, at(2));
    const l2 = ev.objective("Old", "C1", "lecture", 2, at(2));
    const s = replay([old, ev.course("Old", "C1", at(1)), l1, l2, ev.completed(l1.obj, "silver", at(3), "X.md"), ev.closed("Old", 1, 2, 0, at(4))]);
    expect(runRewards(s, "Old").xp).toBe(10);
  });
});

describe("in-run badges", () => {
  const ids = (s: ReturnType<typeof replay>) => runBadges(s, R).map((b) => `${b.id}:${b.course}`);

  test("Course complete holds while every objective is done, and lapses when one is added", () => {
    const l = ev.objective(R, "C1", "lecture", 1);
    const done = [...start(), l, ev.completed(l.obj, "silver", at(3), "L.md")];
    expect(ids(replay(done))).toEqual(["course-complete:C1", "lecture-sweep:C1"]);
    expect(runBadges(replay(done), R)[0].name).toBe("Course complete");
    expect(ids(replay([...done, ev.objective(R, "C1", "lab", 1, at(4))]))).toEqual(["lecture-sweep:C1"]);
  });

  test("Lecture sweep needs every lecture done, not the whole course", () => {
    const l = ev.objective(R, "C1", "lecture", 1);
    const a = ev.objective(R, "C1", "assignment", 1, at(2), { date: "2026-12-01" });
    expect(ids(replay([...start(), l, a, ev.completed(l.obj, "silver", at(3), "L.md")]))).toEqual(["lecture-sweep:C1"]);
  });

  test("a course without lectures never sweeps; an empty course earns nothing", () => {
    const a = ev.objective(R, "C1", "assignment", 1, at(2), { date: "2026-12-01" });
    expect(ids(replay([...start(), a, ev.completed(a.obj, "silver", at(3), "A.md")]))).toEqual(["course-complete:C1"]);
    expect(ids(replay(start()))).toEqual([]);
  });
});

describe("permanent badges", () => {
  // Two runs that ended in the autumn, closed on Nov 16.
  const A = ev.created("A", "2026-09-01", "2026-09-20", at(-200));
  const B = ev.created("B", "2026-10-01", "2026-10-20", at(-199));

  test("each goes to the first qualifying close and is credited to that run", () => {
    const s = replay([A, B, ev.closed("A", 3, 4, 1, at(3)), ev.closed("B", 1, 1, 5, at(4))]);
    expect(permanentBadges(s).map((b) => `${b.id}:${b.run}`)).toEqual(["first-prestige:A", "tier-3:B", "tier-5:B"]);
    expect(badgesEarnedBy(s, "B").map((b) => b.name)).toEqual(["Tier 3 run", "Tier 5 run"]);
    expect(badgesEarnedBy(s, "A").map((b) => b.name)).toEqual(["First prestige"]);
  });

  test("closes at the same moment go by run id", () => {
    const s = replay([B, A, ev.closed("B", 1, 1, 5, at(5)), ev.closed("A", 1, 1, 5, at(5))]);
    expect(permanentBadges(s).map((b) => b.run)).toEqual(["A", "A", "A"]);
  });

  test("none before any close; an Unranked close still earns First prestige", () => {
    expect(permanentBadges(replay([A]))).toEqual([]);
    expect(permanentBadges(replay([A, ev.closed("A", 0, 1, 0, at(3))])).map((b) => b.id)).toEqual(["first-prestige"]);
  });
});

test("a done lecture switched to a lab earns lab XP", () => {
  const l = ev.objective(R, "C1", "lecture", 1, at(2));
  const done = [...start(), l, ev.completed(l.obj, "silver", at(3), "C1/n.md")];
  expect(runRewards(replay(done), R).xp).toBe(10);
  expect(runRewards(replay([...done, ev.objectiveCorrected(l.obj, "lab", at(100))]), R).xp).toBe(15);
});

test("coins never go below 0 when a done objective is corrected to a cheaper type after shopping", () => {
  const a = ev.objective(R, "C1", "assignment", 1, at(2), { date: "2026-12-01" });
  const h = [...start(), a, ev.completed(a.obj, "silver", at(3), "C1/a.md"), ev.character(R, "male", undefined, at(4)), ev.bought(R, "x", 40, at(5))];
  expect(runRewards(replay(h), R).coins).toBe(0);
  const fixed = [...h, ev.objectiveCorrected(a.obj, "lecture", at(100))];
  expect(runRewards(replay(fixed), R)).toMatchObject({ xp: 10, coins: 0 });
});
