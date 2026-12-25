"use client";
import { create } from "zustand";
import { evaluate, fineOffset, focusError, type OpticalState, type View } from "./optics";
import { CONDENSER, FOCUS, OBJECTIVES, TUBE, type ObjectiveId } from "./specs";
import type { PartId } from "./parts";
import type { SpecimenId } from "./specimens";

export type SlotIndex = 0 | 1 | 2;

export interface CameraView {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ScopeState extends OpticalState {
  // instrument ----------------------------------------------------------------
  slots: [ObjectiveId, ObjectiveId, ObjectiveId];
  slot: SlotIndex;
  /** Mechanical stage position in µm. */
  stageX: number;
  stageY: number;
  /** Rotation of the round stage, degrees. */
  stageRotation: number;
  /** Tilt of the limb towards the observer, degrees. */
  inclination: number;
  specimen: SpecimenId;
  micrometer: boolean;
  micrometerAngle: number;
  cracked: boolean;

  // viewer --------------------------------------------------------------------
  explode: number;
  section: boolean;
  labels: boolean;
  rays: boolean;
  /** The light path is lit up to this station (see lib/lightpath). Null: all the way. */
  station: number | null;
  selected: PartId | null;
  hovered: PartId | null;
  /** When set, every other part fades back. */
  focus: PartId[] | null;
  /** Rendering of the model in the 1919 view. */
  plate: "colour" | "photograph" | "engraving";
  photo: "left" | "right" | "front" | null;
  photoMix: number;
  /** Enlarges the middle of the eyepiece picture, which a screen shows coarser than the eye sees it. */
  closer: 1 | 3;
  view: CameraView | null;
  viewId: number;

  set: (p: Partial<ScopeState>) => void;
  setSlot: (s: SlotIndex) => void;
  /** Move the rack. Stops at the cover glass; forcing it further cracks the slide. */
  moveCoarse: (mm: number) => void;
  moveFine: (turns: number) => void;
  goTo: (v: CameraView) => void;
  reset: (p?: Partial<ScopeState>) => void;
}

/** Correctly set up for low power, the way the model page shows it. */
export const IDEAL: Omit<ScopeState, "set" | "setSlot" | "moveCoarse" | "moveFine" | "goTo" | "reset"> = {
  objective: "3",
  eyepiece: "III",
  // Sharp with the drawtube pushed in, which wants the tube a hair higher.
  coarse: 0.15,
  fineTurns: 7.5,
  drawTube: TUBE.collapsed,
  condenserIn: true,
  condenserDrop: CONDENSER.best,
  iris: 0.7,
  irisOffset: 0,
  irisAzimuth: 0,
  cylinderIris: 1,
  mirror: "plane",
  mirrorX: 0,
  mirrorY: 0,
  light: "window",
  blueGlass: false,
  oil: false,
  smeared: false,
  slots: ["3", "7", "1/12"],
  slot: 0,
  stageX: 0,
  stageY: 0,
  stageRotation: 0,
  inclination: 0,
  specimen: "blood",
  micrometer: false,
  micrometerAngle: 0,
  cracked: false,
  explode: 0,
  section: false,
  labels: false,
  rays: false,
  station: null,
  selected: null,
  hovered: null,
  focus: null,
  plate: "colour",
  photo: null,
  photoMix: 0.5,
  closer: 1,
  view: null,
  viewId: 0,
};

/** The simulator's starting point: how the instrument looks when it comes out of its case. */
export const AS_FOUND: Partial<ScopeState> = {
  slot: 1,
  objective: "7",
  coarse: 24,
  fineTurns: 7.5,
  drawTube: TUBE.collapsed,
  mirrorX: 8,
  mirrorY: -5,
  iris: 0.75,
  condenserDrop: 7,
  specimen: "onion",
  stageX: 140,
  stageY: -90,
};

/** Read off the owner's photos, so that model and picture can be laid over each other. */
export const AS_PHOTOGRAPHED: Partial<ScopeState> = {
  objective: "3", slot: 0, coarse: 0, fineTurns: 7.5, drawTube: TUBE.collapsed, inclination: 0,
  stageRotation: 8.3, stageX: 0, stageY: -5000, mirror: "plane", mirrorX: 81, mirrorY: 0, condenserDrop: 4.4,
  explode: 0, section: false, rays: false, focus: null,
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Lowest rack position at which the front lens just touches the cover glass. */
function contactCoarse(s: ScopeState): number {
  return s.coarse - focusError(s) - OBJECTIVES[s.objective].wd;
}

export const useScope = create<ScopeState>((set, get) => ({
  ...IDEAL,
  set: (p) => set(p),
  setSlot: (slot) =>
    set((s) => {
      const objective = s.slots[slot];
      const spec = OBJECTIVES[objective];
      // Swinging a long dry objective through a drop of oil smears it.
      const smeared = s.smeared || (s.oil && !spec.immersion && spec.beta > 30 && s.coarse + fineOffset(s.fineTurns) < 1);
      return { slot, objective, smeared };
    }),
  moveCoarse: (mm) =>
    set((s) => {
      const floor = Math.max(FOCUS.coarseMin, contactCoarse(s));
      const next = clamp(s.coarse + mm, FOCUS.coarseMin - 3, FOCUS.coarseMax);
      if (next < floor) {
        // The rack drives the lens straight into the glass; only the fine motion is sprung.
        const cracked = s.cracked || next < floor - 0.35;
        return { coarse: floor - 1e-4, cracked };
      }
      return { coarse: next };
    }),
  moveFine: (turns) => set((s) => ({ fineTurns: s.fineTurns + turns })),
  goTo: (view) => set((s) => ({ view, viewId: s.viewId + 1 })),
  reset: (p) => set((s) => ({ ...IDEAL, viewId: s.viewId, plate: s.plate, ...p })),
}));

const views = new WeakMap<ScopeState, View>();
/** What the current settings produce at the eyepiece. Computed once per state, so it works as a selector. */
export function viewOf(s: ScopeState): View {
  let v = views.get(s);
  if (!v) views.set(s, (v = evaluate(s)));
  return v;
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  // Handy in the browser console while developing: scope.getState(), scope.setState({ explode: 1 })
  (window as unknown as { scope: typeof useScope }).scope = useScope;
}
