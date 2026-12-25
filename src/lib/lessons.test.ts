import { describe, expect, it } from "vitest";
import { irisFor, sharpAt } from "./assist";
import { LESSONS } from "./lessons";
import { evaluate } from "./optics";
import { useScope, type ScopeState } from "./store";

/** One correct way through every lesson. `null` marks a question. */
const SOLUTIONS: Record<string, (Partial<ScopeState> | ((s: ScopeState) => void) | null)[]> = {
  light: [(s) => s.setSlot(0), { mirrorX: 1, mirrorY: -1 }, { condenserDrop: 3 }],
  focus: [(s) => s.moveCoarse(-(s.coarse + 0.2)), { coarse: sharpAt("3", 136) + 0.04 }, { coarse: sharpAt("3", 136) }, { stageX: 300 }],
  contrast: [{ iris: 0.05 }, { iris: irisFor("3") }],
  power: [{ drawTube: 152 }, (s) => s.setSlot(1), { coarse: sharpAt("7") }, { condenserDrop: 0.9 }, { iris: irisFor("7") }],
  oil: [(s) => s.moveCoarse(5), { oil: true }, (s) => s.setSlot(2), { coarse: 0.3 }, { coarse: sharpAt("1/12") }, { iris: 0.9 }, { oil: false, coarse: 5 }],
  measure: [{ micrometer: true }, null, null],
  test: [{ closer: 3 }, { iris: irisFor("7") }, { irisOffset: 0.4 }],
};

describe("lessons", () => {
  for (const L of LESSONS)
    it(`${L.id}: no step is done before it is tried, and each can be done`, () => {
      const todo = SOLUTIONS[L.id];
      expect(todo).toHaveLength(L.steps.length);
      useScope.getState().reset(L.start);
      L.steps.forEach((step, i) => {
        const from = useScope.getState();
        const move = todo[i];
        if (move === null) return expect(step.ask).toBeDefined();
        const label = `${L.id} ${i + 1}: ${step.text.en}`;
        expect(step.done!(from, evaluate(from), from), `${label} (before)`).toBe(false);
        if (typeof move === "function") move(from);
        else from.set(move);
        const now = useScope.getState();
        expect(step.done!(now, evaluate(now), from), `${label} (after)`).toBe(true);
        expect(now.cracked).toBe(false);
      });
    });

  for (const L of LESSONS)
    it(`${L.id}: "Show me" does what the step asks`, () => {
      useScope.getState().reset(L.start);
      L.steps.forEach((step, i) => {
        if (step.ask) return expect(step.show).toBeUndefined();
        const from = useScope.getState();
        from.set(step.show!(from));
        const now = useScope.getState();
        expect(step.done!(now, evaluate(now), from), `${L.id} ${i + 1}: ${step.text.en}`).toBe(true);
        expect(evaluate(now).gap).toBeGreaterThan(0);
      });
    });

  it("leaves nothing to complain about after a finished high-power lesson", () => {
    const L = LESSONS.find((l) => l.id === "power")!;
    useScope.getState().reset({ ...L.start, drawTube: 152, slot: 1, objective: "7", coarse: sharpAt("7"), condenserDrop: 0.9, iris: irisFor("7") });
    expect(evaluate(useScope.getState()).problems).toEqual([]);
  });
});
