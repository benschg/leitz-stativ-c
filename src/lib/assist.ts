import { fineOffset, focusError, type ProblemId } from "./optics";
import { CONDENSER, OBJECTIVES, TUBE, type ObjectiveId } from "./specs";
import { useScope, viewOf, type ScopeState } from "./store";

/** Rack position at which an objective is sharp, with the fine focus in the middle of its range. */
export const sharpAt = (id: ObjectiveId, drawTube = TUBE.mark) =>
  OBJECTIVES[id].parfocal - (drawTube + TUBE.nosepiece - TUBE.mechanical) / OBJECTIVES[id].beta ** 2;

/** Lower iris setting that fills about two thirds of the lens, Leitz's rule for dry objectives. */
export const irisFor = (id: ObjectiveId) => (OBJECTIVES[id].immersion ? 0.88 : (0.66 * OBJECTIVES[id].na) / CONDENSER.na);

/** Fine-focus travel per wheel notch, in turns: about half the depth that is sharp at once. */
export const fineNotch = () => Math.max(0.0012, Math.min(0.04, (viewOf(useScope.getState()).depthOfField * 0.5) / 200));

let job = 0;
/** Moves controls slowly enough to watch. Any touch of a control cancels it. Tells whether it got there. */
export function glide(target: Partial<ScopeState>, ms = 1300): Promise<boolean> {
  const id = ++job;
  const from = useScope.getState();
  const numbers = (Object.keys(target) as (keyof ScopeState)[]).filter((k) => typeof target[k] === "number" && typeof from[k] === "number" && k !== "slot");
  const rest = Object.fromEntries(Object.entries(target).filter(([k]) => !numbers.includes(k as keyof ScopeState)));
  const t0 = performance.now();
  if (Object.keys(rest).length) from.set(rest as Partial<ScopeState>);
  return new Promise((done) => {
    const tick = () => {
      if (id !== job) return done(false);
      const t = Math.min(1, (performance.now() - t0) / ms);
      const q = t * t * (3 - 2 * t);
      const p: Record<string, number> = {};
      for (const k of numbers) p[k] = (from[k] as number) + ((target[k] as number) - (from[k] as number)) * q;
      useScope.getState().set(p as Partial<ScopeState>);
      if (t < 1) requestAnimationFrame(tick);
      else done(true);
    };
    tick();
  });
}
export const stopGlide = () => { job++; };

/** What an experienced user would do about a problem. */
export function remedy(id: ProblemId, s: ScopeState): Partial<ScopeState> {
  switch (id) {
    case "touching":
    case "far":
      return { coarse: s.coarse - focusError(s) + 0.03 };
    case "near-focus":
    case "defocus": {
      const e = focusError(s);
      const turns = s.fineTurns + (((s.fineTurns % 30) + 30) % 30 < 15 ? -e : e) / 0.2;
      const ok = Math.abs(fineOffset(turns) - (fineOffset(s.fineTurns) - e)) < 1e-6;
      return ok ? { fineTurns: turns } : { coarse: s.coarse + fineOffset(s.fineTurns) - e, fineTurns: 7.5 };
    }
    case "dark-mirror":
    case "uneven-mirror":
      return { mirrorX: 0, mirrorY: 0 };
    case "no-oil":
      return { oil: true };
    case "smeared":
      return { smeared: false };
    case "tube-length":
      return { drawTube: TUBE.mark };
    case "iris-wide":
    case "iris-tight":
      return { iris: irisFor(s.objective), irisOffset: 0 };
    case "condenser-low":
      return { condenserDrop: CONDENSER.best };
    case "window-bars":
      return { condenserDrop: 3 };
    case "concave-with-condenser":
      return { mirror: "plane" };
    case "no-condenser":
      return { condenserIn: true };
    case "cylinder-closed":
      return { cylinderIris: 1 };
    case "dark-ground":
      return { irisOffset: 0 };
    case "too-dark":
      return s.iris < irisFor(s.objective) ? { iris: irisFor(s.objective) } : { light: "lamp" };
  }
}
