import { glide, stopGlide } from "./assist";
import type { PartId } from "./parts";
import { TUBE } from "./specs";
import { useScope, type ScopeState } from "./store";

type Act = [to: Partial<ScopeState>, ms: number];
interface Demo {
  acts: Act[];
  /** How far away to stand, mm. Set where much more than the part itself moves. */
  reach?: number;
}

const HOLD: Partial<ScopeState> = {};
const fine: Demo = { acts: [[{ fineTurns: 0.4 }, 2400], [{ fineTurns: 14.6 }, 4200]], reach: 330 };
const slide: Demo = { acts: [[{ stageX: 9000 }, 1200], [{ stageX: -9000 }, 1900], [{ stageX: 0, stageY: 7000 }, 1500]], reach: 380 };

/** A short performance for every part that moves. It ends where it began. */
const DEMOS: Partial<Record<PartId, Demo>> = {
  drawTube: { acts: [[{ drawTube: TUBE.mark }, 1500], [HOLD, 700]], reach: 420 },
  nosepiece: { acts: [[{ slot: 1, objective: "7" }, 1100], [{ slot: 2, objective: "1/12" }, 1100], [{ slot: 0, objective: "3" }, 900]], reach: 330 },
  coarse: { acts: [[{ coarse: 18 }, 1700], [HOLD, 300]], reach: 480 },
  carriage: fine,
  fineDrive: fine,
  fineKnobs: fine,
  hinge: { acts: [[{ inclination: 40 }, 1800], [HOLD, 700]], reach: 1020 },
  slide,
  mechStage: slide,
  stage: { acts: [[{ stageRotation: 110 }, 2300]], reach: 380 },
  cylIris: { acts: [[{ cylinderIris: 0.05 }, 1500], [HOLD, 500]] },
  condenser: { acts: [[{ condenserIn: false }, 1500], [HOLD, 500]] },
  irisCarrier: { acts: [[{ iris: 0.05 }, 1400], [{ iris: 0.4, irisOffset: 1 }, 1300], [HOLD, 400]] },
  substage: { acts: [[{ condenserDrop: 16 }, 1900], [HOLD, 300]], reach: 420 },
  mirror: { acts: [[{ mirrorX: -26 }, 1200], [{ mirrorX: 14, mirrorY: 24 }, 1600]] },
};

/** Tilting is locked while the instrument is cut open. */
export const demoOf = (id: PartId, section: boolean): Demo | null => (section && id === "hinge" ? null : (DEMOS[id] ?? null));

/** Settings to return to, while a performance runs. */
let rest: Partial<ScopeState> | null = null;

export function stopDemo() {
  if (!rest) return;
  stopGlide();
  useScope.getState().set(rest);
  rest = null;
}

export async function perform(id: PartId) {
  stopDemo();
  const s = useScope.getState(), demo = demoOf(id, s.section);
  if (!demo) return;
  const keys = new Set(demo.acts.flatMap(([to]) => Object.keys(to) as (keyof ScopeState)[]));
  const back = Object.fromEntries([...keys].map((k) => [k, s[k]])) as Partial<ScopeState>;
  rest = back;
  for (const [to, ms] of [...demo.acts, [back, 1200] as Act]) if (!(await glide(to, ms)) || rest !== back) return;
  rest = null;
}
