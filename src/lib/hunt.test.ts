import { describe, expect, it } from "vitest";
import { complete, CONTROLLER, curve, JOYSTICK, readPad } from "./hands";
import { Hunt, RULES } from "./hunt";
import { Pond, SPECIES_ORDER } from "./pond";

const weak = { field: 1648, dz: 0, depthOfField: 13 }, strong = { field: 550, dz: 0, depthOfField: 2.2 };

/** Puts one creature in the middle and keeps it there. */
const hold = (h: Hunt, p: Pond, id: string, v: typeof weak, isStrong: boolean, seconds: number, dz = 0) => {
  const c = p.creatures.find((x) => x.id === id && !x.got)!;
  let find = null;
  for (let i = 0; i < seconds * 60 && !find; i++) find = h.step(1 / 60, p, { ...v, dz: c.z + dz }, [c.x, c.y], isStrong, false);
  return find;
};

describe("hunt", () => {
  it("records what is held in the ring and in focus", () => {
    const h = new Hunt(), p = new Pond(2);
    const find = hold(h, p, "tardigrade", weak, false, RULES.hold[0] + 0.2);
    expect(find).toMatchObject({ id: "tardigrade", first: true, points: 225 });
    expect(h.found).toEqual(["tardigrade"]);
  });
  it("does not record a blur", () => {
    const h = new Hunt(), p = new Pond(2);
    expect(hold(h, p, "tardigrade", weak, false, 8, 90)).toBeNull();
  });
  it("wants the stronger lens for the small ones", () => {
    const h = new Hunt(), p = new Pond(2);
    expect(hold(h, p, "euglena", weak, false, 9)).toBeNull();
    expect(h.tooSmall(false)).toBe(true);
    expect(hold(h, p, "euglena", strong, true, 4)).toMatchObject({ id: "euglena", points: 750 });
  });
  it("points to the nearest kind that is missing", () => {
    const h = new Hunt(), p = new Pond(2);
    const c = p.creatures.find((x) => x.id === "volvox")!;
    h.found = SPECIES_ORDER.filter((x) => x !== "volvox");
    h.step(1 / 60, p, weak, [c.x + 700, c.y], false, true);
    expect(h.wanted?.id).toBe("volvox");
  });
  it("ends when all are found, or when the drop is dry", () => {
    const h = new Hunt(), p = new Pond(4);
    for (const id of SPECIES_ORDER) hold(h, p, id, strong, true, 5);
    expect(h.over).toBe("all");
    const g = new Hunt(), q = new Pond(4);
    for (let i = 0; i < RULES.start * 10 + 2; i++) g.step(0.1, q, weak, [9000, 0], false, true);
    expect(g.over).toBe("dry");
    expect(q.radius).toBeCloseTo(RULES.drop[1], 0);
  });
});

describe("joystick", () => {
  const make = (mapping: string, axes: number[], down: number[] = []) => ({ id: "x", mapping, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ value: down.includes(i) ? 1 : 0, pressed: down.includes(i) })) });
  it("ignores slack in the middle and never exceeds full push", () => {
    expect(curve(0.1)).toBe(0);
    const rest = readPad(make("standard", [0.08, -0.06, 0, 0]), CONTROLLER);
    expect(Math.hypot(rest.x, rest.y, rest.focus)).toBe(0);
    const h = readPad(make("standard", [1, 1, 0, 0]), CONTROLLER);
    expect(Math.hypot(h.x, h.y)).toBeCloseTo(1, 5);
  });
  it("raises the tube when the right stick is pushed forward", () => {
    expect(readPad(make("standard", [0, 0, 0, -1]), CONTROLLER).focus).toBeCloseTo(1, 5);
  });
  it("moves the pause button aside when it was taught something else", () => {
    const m = complete({ ...JOYSTICK, focusUp: { button: 7 }, focusDown: { button: 6 }, lens: { button: 5 } }, JOYSTICK, 10);
    expect(m.pause).toEqual({ button: 9 });
    expect(complete(JOYSTICK, JOYSTICK, 10).pause).toEqual({ button: 7 });
    const few = complete({ ...JOYSTICK, focusUp: { button: 1 }, focusDown: { button: 2 }, lens: { button: 0 } }, JOYSTICK, 3);
    expect(readPad(make("", [0, 0], [0, 1, 2]), few).pause).toBe(false);
  });
  it("reads a plain joystick with thumb buttons", () => {
    const h = readPad(make("", [-1, 0, 0.7], [2, 0]), JOYSTICK);
    expect(h.x).toBeCloseTo(-1, 5);
    expect(h.focus).toBeCloseTo(-1, 5);
    expect(h.lens).toBe(true);
  });
});
