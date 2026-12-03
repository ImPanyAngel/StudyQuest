import { withLastRow } from "../../src/ui/last-row";

test("withLastRow keeps the row last and inside the list limit", () => {
  const many = Array.from({ length: 150 }, (_, i) => i);
  const out = withLastRow(many, -1, 100);
  expect(out).toHaveLength(100);
  expect(out.at(-1)).toBe(-1);
  expect(out[98]).toBe(98);
});

test("withLastRow appends to a short list, an empty one, or with no limit", () => {
  expect(withLastRow([1, 2], -1, 100)).toEqual([1, 2, -1]);
  expect(withLastRow([], -1, 100)).toEqual([-1]);
  expect(withLastRow([1, 2, 3], -1, 0)).toEqual([1, 2, 3, -1]);
});
