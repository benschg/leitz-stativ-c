import { describe, expect, it } from "vitest";
import { lightPath, pass, STATIONS } from "./lightpath";
import { fineOffset } from "./optics";
import { SLIDE } from "./specs";
import { AS_FOUND, IDEAL } from "./store";

const near = (y: number) => (q: { p: number[] }) => Math.abs(q.p[1] - y) < 0.2;

describe("light path", () => {
  const good = lightPath(IDEAL);

  it("sends daylight straight up when the mirror is right", () => {
    expect(good.outbound[0]).toBeCloseTo(0, 5);
    expect(good.outbound[1]).toBeCloseTo(1, 3);
    expect(good.through).toBeGreaterThan(0.2);
  });

  it("brings all rays of a field point together on the slide and again at the stop, upside down", () => {
    for (const field of [-1, 0, 1]) {
      const bundle = good.rays.filter((r) => r.field === field && r.at.length > 6);
      const low = bundle.map((r) => r.at.find(near(SLIDE + 0.03))!.p[2]), high = bundle.map((r) => r.at.find(near(good.stations.image[1]))!.p[2]);
      expect(Math.max(...low) - Math.min(...low)).toBeLessThan(0.01);
      expect(Math.max(...high) - Math.min(...high)).toBeLessThan(0.1);
      if (field) expect(Math.sign(low[0])).toBe(-Math.sign(high[0]));
    }
  });

  it("does not bring them together when the lens is out of focus", () => {
    const p = lightPath({ ...IDEAL, coarse: 0.6 });
    const high = p.rays.filter((r) => r.field === 0 && r.at.length > 6).map((r) => r.at.find(near(p.stations.image[1]))!.p[2]);
    expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(2);
  });

  it("loses the light when the mirror is off", () => {
    expect(lightPath({ ...IDEAL, mirrorX: 25 }).through).toBeLessThan(0.02);
    expect(lightPath({ ...IDEAL, ...AS_FOUND }).through).toBeLessThan(good.through);
  });

  it("narrows with the iris, whose leaves stop the outer rays", () => {
    const tight = lightPath({ ...IDEAL, iris: 0.2 });
    const at = (p: typeof good, y: number) => p.levels.find((l) => l.y > y)!.r;
    expect(at(tight, tight.stations.iris[1])).toBeLessThan(at(good, good.stations.iris[1]));
    expect(tight.rays.some((r) => r.at.length === 4)).toBe(true);
  });

  it("passes the lens by with the iris far off centre", () => {
    const dark = lightPath({ ...IDEAL, iris: 0.2, irisOffset: 1 });
    expect(dark.through).toBeLessThan(0.02);
  });

  it("follows the tube and lists its levels and stations from below", () => {
    const raised = lightPath({ ...IDEAL, coarse: 10, fineTurns: 9 });
    expect(raised.stations.eyepiece[1] - good.stations.eyepiece[1]).toBeCloseTo(10 - IDEAL.coarse + fineOffset(9), 5);
    for (const p of [good, raised, lightPath({ ...IDEAL, condenserIn: false }), lightPath({ ...IDEAL, condenserDrop: 12 }), lightPath({ ...IDEAL, objective: "1/12", oil: true })]) {
      for (let i = 1; i < p.levels.length; i++) expect(p.levels[i].y).toBeGreaterThanOrEqual(p.levels[i - 1].y);
      for (const l of p.levels) expect(Number.isFinite(l.r + l.x + l.z + l.power)).toBe(true);
      for (let i = 2; i < STATIONS.length; i++) expect(p.stations[STATIONS[i]][1]).toBeGreaterThan(p.stations[STATIONS[i - 1]][1]);
    }
  });
});

describe("pass", () => {
  it("keeps the smaller disc inside the larger, nothing beside it, and part of it in between", () => {
    const light = { x: 0, z: 0, r: 10 };
    expect(pass(light, { x: 2, z: 0, r: 4 })!.r).toBe(4);
    expect(pass(light, { x: 30, z: 0, r: 4 })).toBeNull();
    const part = pass(light, { x: 10, z: 0, r: 4 })!;
    expect(part.r).toBeGreaterThan(1);
    expect(part.r).toBeLessThan(4);
  });
});
