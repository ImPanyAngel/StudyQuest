import { deviceId } from "../../src/store/device";

test("a device makes its id once and keeps it", () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const id = deviceId(storage, () => 0.5);
  expect(id).toMatch(/^[a-z0-9]{6}$/);
  expect(deviceId(storage, () => 0.1)).toBe(id);
  kept.clear();
  expect(deviceId(storage, () => 0.1)).not.toBe(id);
});
