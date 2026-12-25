import { describe, expect, it } from "vitest";
import { CARD, EYEPIECES, OBJECTIVES, TUBE, type EyepieceId, type ObjectiveId } from "./specs";
import {
  drumReading,
  evaluate,
  fieldDiameter,
  fineOffset,
  magnification,
  overlap,
  periodVisibility,
  resolution,
  type OpticalState,
} from "./optics";

const good: OpticalState = {
  objective: "3", eyepiece: "III", coarse: 0, fineTurns: 7.5, drawTube: TUBE.mark, condenserIn: true, condenserDrop: 2.4,
  iris: 0.18, irisOffset: 0, irisAzimuth: 0, cylinderIris: 1, mirror: "plane", mirrorX: 0, mirrorY: 0, light: "window",
  blueGlass: false, oil: false, smeared: false,
};
const at = (o: Partial<OpticalState>): OpticalState => ({ ...good, ...o });
/** Same state, focused exactly. */
const focused = (o: Partial<OpticalState>): OpticalState => {
  const s = at(o);
  const v = evaluate(s);
  return { ...s, coarse: s.coarse - v.dz / 1000 };
};

describe("magnification", () => {
  it("reproduces every number on the 1919 card within 1.5 %", () => {
    for (const o of Object.keys(CARD) as ObjectiveId[])
      for (const e of Object.keys(CARD[o]) as EyepieceId[])
        expect(Math.abs(magnification(o, e) / CARD[o][e] - 1)).toBeLessThan(0.015);
  });
  it("drops when the drawtube is left pushed in", () => {
    expect(magnification("1/12", "III", TUBE.collapsed + 18)).toBeLessThan(magnification("1/12", "III"));
  });
});

describe("published Leitz figures", () => {
  it("gives the 1910 field diameters with eyepiece III (78.5 % of eyepiece 0)", () => {
    expect(fieldDiameter("3", "III")).toBeCloseTo(2.1 * 0.785, 3);
    expect(fieldDiameter("1/12", "III")).toBeCloseTo(0.24 * 0.785, 3);
  });
  it("optical tube length for No. 3 matches Leitz's 167 mm", () => {
    expect(OBJECTIVES["3"].beta * OBJECTIVES["3"].f).toBeCloseTo(167, 0);
  });
  it("eyepiece powers follow 250 / f", () => {
    for (const e of Object.values(EYEPIECES)) expect(250 / e.f).toBeCloseTo(e.power, 5);
  });
  it("the red-pencil micrometer values scale with objective magnification", () => {
    const k = Object.values(OBJECTIVES).map((o) => o.beta * o.micrometer);
    expect(Math.max(...k) / Math.min(...k)).toBeLessThan(1.05);
  });
});

describe("fine adjustment", () => {
  it("moves 2 µm per drum division", () => {
    expect((fineOffset(7.51) - fineOffset(7.5)) * 1000).toBeCloseTo(2, 5);
  });
  it("reverses after 15 turns and spans 3 mm", () => {
    expect(fineOffset(15) - fineOffset(0)).toBeCloseTo(3, 6);
    expect(fineOffset(16)).toBeCloseTo(fineOffset(14), 6);
    expect(fineOffset(-1)).toBeCloseTo(fineOffset(1), 6);
  });
  it("reads the drum modulo 100", () => {
    expect(drumReading(3.25)).toBe(25);
    expect(drumReading(-0.25)).toBe(75);
    expect(drumReading(0.999)).toBe(0);
  });
});

describe("resolution", () => {
  it("1/12 oil with a wide cone resolves about 0.24 µm", () => {
    expect(resolution(1.3, 1.0)).toBeCloseTo(0.239, 2);
  });
  it("shows Pleurosigma striae (0.54 µm) in oil but not in No. 3", () => {
    expect(periodVisibility(0.54, resolution(0.3, 0.3))).toBe(0);
    expect(periodVisibility(0.54, resolution(1.3, 0.9))).toBeGreaterThan(0.95);
  });
  it("oblique light helps No. 7", () => {
    const straight = evaluate(focused({ objective: "7", iris: 0.25, condenserDrop: 0.9 }));
    const oblique = evaluate(focused({ objective: "7", iris: 0.25, irisOffset: 0.6, condenserDrop: 0.9 }));
    expect(oblique.resolutionOblique).toBeLessThan(straight.resolutionOblique);
  });
});

describe("diagnosis", () => {
  const ids = (s: OpticalState) => evaluate(s).problems.map((p) => p.id);
  it("a well set low-power view has no problems and scores high", () => {
    const v = evaluate(focused({}));
    expect(v.problems).toEqual([]);
    expect(v.quality).toBeGreaterThan(80);
  });
  it("flags contact, and never reports a negative gap", () => {
    const s = at({ coarse: -9 });
    expect(ids(s)).toContain("touching");
    expect(evaluate(s).gap).toBe(0);
  });
  it("flags the oil lens used dry, then clears once oiled", () => {
    expect(ids(focused({ objective: "1/12", iris: 0.9, condenserDrop: 0.9 }))).toContain("no-oil");
    expect(ids(focused({ objective: "1/12", iris: 0.9, condenserDrop: 0.9, oil: true }))).toEqual([]);
  });
  it("flags the drawtube as photographed (pushed in) for high powers only", () => {
    expect(ids(focused({ drawTube: TUBE.collapsed }))).not.toContain("tube-length");
    expect(ids(focused({ objective: "7", iris: 0.5, condenserDrop: 0.9, drawTube: TUBE.collapsed }))).toContain("tube-length");
  });
  it("flags a misaligned mirror", () => {
    expect(ids(at({ mirrorX: 20 }))).toContain("dark-mirror");
  });
});

describe("overlap", () => {
  it("handles containment, separation and symmetry", () => {
    expect(overlap(0.2, 0.5, 0)).toBe(1);
    expect(overlap(0.5, 0.2, 0)).toBeCloseTo(0.16, 6);
    expect(overlap(0.2, 0.2, 0.5)).toBe(0);
    expect(overlap(0.3, 0.3, 0.3)).toBeCloseTo(0.391, 2);
  });
});
