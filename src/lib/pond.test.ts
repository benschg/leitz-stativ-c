import { describe, expect, it } from "vitest";
import { Pond, SPECIES, SPECIES_ORDER, type Creature } from "./pond";

const run = (p: Pond, seconds: number, each?: (p: Pond) => void, hand = 0) => {
  for (let i = 0; i < seconds * 60; i++) { p.step(1 / 60, hand); each?.(p); }
};
const by = (p: Pond, id: string) => p.creatures.find((c) => c.id === id)!;

describe("pond", () => {
  it("holds at least one of every kind", () => {
    const p = new Pond(3);
    for (const id of SPECIES_ORDER) expect(p.creatures.some((c) => c.id === id)).toBe(true);
  });

  it("keeps everything in the water and all numbers finite for five minutes", () => {
    const p = new Pond(7);
    run(p, 300, (q) => {
      for (const c of q.creatures) {
        if (!Number.isFinite(c.x + c.y + c.z + c.a + c.ph + c.k)) throw new Error(`${c.id} is lost`);
        if (Math.hypot(c.x, c.y) > q.radius + 60) throw new Error(`${c.id} left the drop: ${Math.hypot(c.x, c.y)}`);
      }
    });
  });

  it("stands still while the game is paused", () => {
    const p = new Pond(7);
    run(p, 1);
    const at = JSON.stringify(p.creatures);
    p.halted = true;
    run(p, 1);
    expect(JSON.stringify(p.creatures)).toBe(at);
  });

  it("herds them together as the drop dries", () => {
    const p = new Pond(11);
    run(p, 60, (q) => { q.radius = Math.max(1000, q.radius - (1600 / 45) / 60); });
    for (const c of p.creatures.filter((x) => x.id !== "vorticella" && x.id !== "amoeba")) expect(Math.hypot(c.x, c.y)).toBeLessThan(1150);
  });

  it("moves each at its own pace", () => {
    const p = new Pond(5);
    const before = new Map<Creature, [number, number]>(), way = new Map<Creature, number>();
    for (const c of p.creatures) before.set(c, [c.x, c.y]);
    run(p, 60, (q) => {
      for (const c of q.creatures) {
        const [x, y] = before.get(c)!;
        way.set(c, (way.get(c) ?? 0) + Math.hypot(c.x - x, c.y - y));
        before.set(c, [c.x, c.y]);
      }
    });
    const speed = (id: string) => way.get(by(p, id))! / 60;
    expect(speed("amoeba")).toBeLessThan(20);
    expect(speed("paramecium")).toBeGreaterThan(150);
    expect(speed("paramecium")).toBeLessThan(SPECIES.paramecium.speed + 5);
    expect(speed("nauplius")).toBeGreaterThan(60);
  });

  it("startles the bell animal only when the slide is pushed fast close by", () => {
    const calm = new Pond(9), c = by(calm, "vorticella");
    c.clock = 99;
    for (let i = 0; i < 60; i++) calm.step(1 / 60, 100, [c.x, c.y]);
    expect(c.k).toBeLessThan(0.05);
    for (let i = 0; i < 12; i++) calm.step(1 / 60, 500, [c.x, c.y]);
    expect(c.k).toBeGreaterThan(0.8);
  });
});
