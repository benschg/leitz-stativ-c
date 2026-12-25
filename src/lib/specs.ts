/**
 * Everything measured or documented about Ernst Leitz Wetzlar Stativ C, No. 181824.
 *
 * Provenance tags used throughout:
 *   card    – the handwritten card in the case door, dated 24 Sept 1919
 *   leitz10 – E. Leitz, "The Microscope and some hints on how to use it" (1910)
 *   cat07   – Leitz microscope catalogue (1907)
 *   cat23   – Leitz Microscopes (1923)
 *   photo   – solved from the owner's photos (camera resection, see docs/RESEARCH.md)
 *   est     – estimate or interpolation; no source found
 */

import { tx, type Text } from "./text";

export type ObjectiveId = "3" | "5" | "7" | "1/12";
export type EyepieceId = "I" | "III" | "IV";

export interface ObjectiveSpec {
  id: ObjectiveId;
  label: string;
  /** Initial magnification; card value divided by eyepiece power. */
  beta: number;
  /** Focal length in mm (leitz10). */
  f: number;
  /** Numerical aperture (leitz10). */
  na: number;
  /** Free working distance in mm (leitz10). */
  wd: number;
  /** Field diameter in mm with eyepiece 0 (leitz10). */
  field0: number;
  /** Red-pencil value on the card: µm per eyepiece-micrometer division, eyepiece III. */
  micrometer: number;
  immersion: boolean;
  /** Small residual parfocal error in mm (est; Leitz only promises "a slight turn"). */
  parfocal: number;
}

export const OBJECTIVES: Record<ObjectiveId, ObjectiveSpec> = {
  "3": { id: "3", label: "No. 3", beta: 10.3, f: 16.2, na: 0.3, wd: 5.5, field0: 2.1, micrometer: 15.41, immersion: false, parfocal: 0 },
  "5": { id: "5", label: "No. 5", beta: 33.3, f: 5.4, na: 0.77, wd: 0.76, field0: 0.7, micrometer: 4.82, immersion: false, parfocal: 0.018 },
  "7": { id: "7", label: "No. 7", beta: 62.5, f: 3.2, na: 0.85, wd: 0.29, field0: 0.35, micrometer: 2.65, immersion: false, parfocal: -0.012 },
  "1/12": { id: "1/12", label: "1/12″ oil", beta: 100, f: 1.8, na: 1.3, wd: 0.17, field0: 0.24, micrometer: 1.6, immersion: true, parfocal: 0.009 },
};

export interface EyepieceSpec {
  id: EyepieceId;
  /** Magnifying power (leitz10, cat23). */
  power: number;
  /** Focal length in mm (cat23). */
  f: number;
  /** Field relative to eyepiece 0. III is Leitz's 78.5 %; I and IV are interpolated. */
  fieldFactor: number;
  fieldSource: "leitz10" | "est";
}

export const EYEPIECES: Record<EyepieceId, EyepieceSpec> = {
  I: { id: "I", power: 5, f: 50, fieldFactor: 0.946, fieldSource: "est" },
  III: { id: "III", power: 8, f: 31.25, fieldFactor: 0.785, fieldSource: "leitz10" },
  IV: { id: "IV", power: 10, f: 25, fieldFactor: 0.68, fieldSource: "est" },
};

/** The card, transcribed. */
export const CARD: Record<ObjectiveId, Record<EyepieceId, number>> = {
  "3": { I: 51, III: 82, IV: 103 },
  "5": { I: 167, III: 267, IV: 333 },
  "7": { I: 312, III: 500, IV: 625 },
  "1/12": { I: 500, III: 800, IV: 1000 },
};

export const TUBE = {
  /** Correct mechanical tube length, objective shoulder to eyepiece rim. */
  mechanical: 170,
  /** Collar depth of the revolving nosepiece (cat07). */
  nosepiece: 18,
  /** The mark to set the drawtube to when the nosepiece is fitted (card, cat07). */
  mark: 152,
  /** Reading with the drawtube fully pushed in, as photographed (photo, ±4 mm). */
  collapsed: 136,
  max: 190,
};

export const FOCUS = {
  /** Vertical range of the heart-shaped cam (leitz10, cat23). */
  fineRange: 3,
  /** Drum: 100 divisions of 0.002 mm (1910 catalogue text for Stativ C; cat23). */
  finePerTurn: 0.2,
  drumDivisions: 100,
  /** Coarse travel per knob turn, from the pinion diameter in Fig. 2 (est). */
  coarsePerTurn: 22,
  coarseMin: -5.6,
  coarseMax: 42,
};

export const CONDENSER = {
  na: 1.2,
  /** Light converges about 2 mm above the top lens (cat07). */
  focusAbove: 2,
  /** Best lens-to-stage gap with a 1.1 mm slide: 2 − 1.1 (derived). */
  best: 0.9,
  range: 18,
  /** Concave mirror used on its own (leitz10). */
  concaveNa: 0.34,
  planeNa: 0.08,
};

export const COVER_GLASS = 0.17;
export const SLIDE = 1.1;

/**
 * Geometry in millimetres. Origin: optical axis at the stage surface.
 * +x observer's right, +y up, +z towards the observer (limb side).
 */
export const DIM = {
  table: -133.5,
  tube: { r: 14.65, bottom: 58.8, top: 157 },
  shoulder: 40.7,
  eyepieceTop: 195.3,
  coarse: { y: 116.8, z: 25.5, x: 32, r: 19.4 },
  fine: { y: 67, z: 45, x: 37.8, r: 12.6 },
  hinge: { y: -30, z: 73.4, r: 15 },
  condenserKnob: { x: -31, y: -70, z: 48.4, r: 14.8 },
  stage: { r: 53, top: 51, thickness: 17.7, hole: 11.6 },
  mirror: { y: -90, r: 25.6 },
  /** Nosepiece pivot axis solved from the three objective tips (photo). */
  nose: { alpha: (20.3 * Math.PI) / 180, pivotY: 46.8, pivotZ: -16.3 },
  stageRotationInPhotos: 8.3,
};

export interface PhotoCamera {
  id: "right" | "left" | "front";
  label: Text;
  src: string;
  fov: number;
  position: [number, number, number];
  quaternion: [number, number, number, number];
}

/** Camera poses solved from the photos; RMS reprojection error about 5 px at 1200 × 1600. */
export const PHOTO_CAMERAS: PhotoCamera[] = [
  { id: "left", label: tx("Left", "Links"), src: "/photos/left.jpg", fov: 62.03, position: [-295.8, 139.3, 139.5], quaternion: [-0.109995, -0.582448, -0.061116, 0.803069] },
  { id: "right", label: tx("Right", "Rechts"), src: "/photos/right.jpg", fov: 66.29, position: [276.4, 136.2, 150.5], quaternion: [-0.099097, 0.509781, 0.060375, 0.852442] },
  { id: "front", label: tx("Front", "Vorn"), src: "/photos/front.jpg", fov: 60.35, position: [12.8, 147.6, -273.8], quaternion: [0.029682, 0.987259, 0.154176, 0.025863] },
];
