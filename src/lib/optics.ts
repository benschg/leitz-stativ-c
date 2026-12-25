/**
 * Optical model of the microscope. Pure functions, no rendering.
 * Millimetres for the stand, micrometres for anything at specimen scale.
 */
import {
  CONDENSER,
  EYEPIECES,
  FOCUS,
  OBJECTIVES,
  TUBE,
  type EyepieceId,
  type ObjectiveId,
} from "./specs";
import { comma, tx, type Text } from "./text";

export type MirrorSide = "plane" | "concave";
export type LightSource = "window" | "lamp";

export interface OpticalState {
  objective: ObjectiveId;
  eyepiece: EyepieceId;
  /** Tube height set by rack and pinion, mm above the No. 3 focus position. */
  coarse: number;
  /** Fine-focus spindle rotation in turns. 7.5 is the middle of the cam. */
  fineTurns: number;
  /** Drawtube scale reading in mm. */
  drawTube: number;
  condenserIn: boolean;
  /** Condenser top lens below the stage surface, mm. */
  condenserDrop: number;
  /** Lower iris, 0 closed to 1 open. */
  iris: number;
  /** Lateral displacement of the lower iris by its rack, 0 to 1. */
  irisOffset: number;
  /** Rotation of the displaced iris, degrees. */
  irisAzimuth: number;
  /** Upper (cylinder) iris in the stage, 0 to 1. */
  cylinderIris: number;
  mirror: MirrorSide;
  /** Mirror tilt error from the ideal angle, degrees. */
  mirrorX: number;
  mirrorY: number;
  light: LightSource;
  blueGlass: boolean;
  oil: boolean;
  /** Oil has touched a dry objective. */
  smeared: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Endless heart-shaped cam: 3 mm up over 15 turns, then 3 mm down again. */
export function fineOffset(turns: number): number {
  const half = FOCUS.fineRange / FOCUS.finePerTurn;
  const t = ((turns % (2 * half)) + 2 * half) % (2 * half);
  const h = t <= half ? t : 2 * half - t;
  return h * FOCUS.finePerTurn - FOCUS.fineRange / 2;
}

/** True while turning the knob forwards raises the tube. */
export function fineRising(turns: number): boolean {
  const half = FOCUS.fineRange / FOCUS.finePerTurn;
  return ((turns % (2 * half)) + 2 * half) % (2 * half) < half;
}

/** Drum reading, 0 to 99. */
export function drumReading(turns: number): number {
  return Math.round((((turns % 1) + 1) % 1) * FOCUS.drumDivisions) % FOCUS.drumDivisions;
}

export function tubeLength(drawTube: number): number {
  return drawTube + TUBE.nosepiece;
}

/** Objective magnification at a given mechanical tube length. */
export function objectiveMagnification(id: ObjectiveId, length = TUBE.mechanical): number {
  const o = OBJECTIVES[id];
  const optical = o.beta * o.f;
  return (o.beta * (optical + length - TUBE.mechanical)) / optical;
}

export function magnification(obj: ObjectiveId, eye: EyepieceId, length = TUBE.mechanical): number {
  return objectiveMagnification(obj, length) * EYEPIECES[eye].power;
}

/** Diameter of the visible field, mm at the specimen. */
export function fieldDiameter(obj: ObjectiveId, eye: EyepieceId, length = TUBE.mechanical): number {
  const o = OBJECTIVES[obj];
  return (o.field0 * EYEPIECES[eye].fieldFactor * o.beta) / objectiveMagnification(obj, length);
}

/** Abbe: smallest resolvable period in µm for a given illumination aperture. */
export function resolution(naObjective: number, naIllumination: number, lambda = 0.55): number {
  return lambda / (naObjective + Math.min(naIllumination, naObjective));
}

/** Area of overlap of two circles as a fraction of the first. */
export function overlap(r1: number, r2: number, d: number): number {
  if (r1 <= 0) return 0;
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r2 - r1)) return r2 >= r1 ? 1 : (r2 * r2) / (r1 * r1);
  const a = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const b = r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  const c = 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return (a + b - c) / (Math.PI * r1 * r1);
}

export type ProblemId =
  | "touching"
  | "far"
  | "near-focus"
  | "defocus"
  | "dark-mirror"
  | "uneven-mirror"
  | "too-dark"
  | "no-oil"
  | "smeared"
  | "tube-length"
  | "iris-wide"
  | "iris-tight"
  | "condenser-low"
  | "concave-with-condenser"
  | "no-condenser"
  | "cylinder-closed"
  | "window-bars"
  | "dark-ground";

export interface Problem {
  id: ProblemId;
  severity: 1 | 2 | 3;
  title: Text;
  fix: Text;
}

export interface View {
  magnification: number;
  /** Field diameter in µm. */
  field: number;
  /** Apparent size of the field circle relative to the widest eyepiece. */
  apparent: number;
  /** Signed focus error in µm. Positive: tube too high. */
  dz: number;
  /** Gap between front lens and cover glass in mm. */
  gap: number;
  naObjective: number;
  naCondenser: number;
  /** Smallest resolvable period, µm. */
  resolution: number;
  /** Same, along the direction of oblique light. */
  resolutionOblique: number;
  depthOfField: number;
  /** Tangent of the blur cone. */
  cone: number;
  /** Extra blur from spherical aberration, µm. */
  aberration: number;
  /** 0 to about 1.1, light that reaches the eye, on the scale of the eye. */
  brightness: number;
  /** 0 to 1, how bright the field looks once the eye has settled. In dark ground: how bright things glow. */
  seen: number;
  contrast: number;
  ringing: number;
  relief: number;
  darkGround: number;
  /** Light patch: centre offset and radius, in units of the field radius. */
  patch: { x: number; y: number; r: number };
  windowBars: number;
  /** Field curvature: focus error at the field edge, µm. */
  curvature: number;
  /** Illumination cone fills this fraction of the objective aperture. */
  fill: number;
  warmth: number;
  problems: Problem[];
  /** 0 to 100 overall image quality. */
  quality: number;
}

const REF_FIELD = Math.max(
  ...(Object.keys(EYEPIECES) as EyepieceId[]).map((e) => EYEPIECES[e].fieldFactor * EYEPIECES[e].power),
);

export function focusError(s: OpticalState): number {
  const o = OBJECTIVES[s.objective];
  const lift = s.coarse + fineOffset(s.fineTurns);
  const dL = tubeLength(s.drawTube) - TUBE.mechanical;
  const inFocus = o.parfocal - dL / (o.beta * o.beta);
  return lift - inFocus;
}

export function evaluate(s: OpticalState): View {
  const o = OBJECTIVES[s.objective];
  const e = EYEPIECES[s.eyepiece];
  const length = tubeLength(s.drawTube);
  const dL = length - TUBE.mechanical;
  const M = magnification(s.objective, s.eyepiece, length);
  const field = fieldDiameter(s.objective, s.eyepiece, length) * 1000;

  // ---- focus ---------------------------------------------------------------
  const rawDz = focusError(s);
  const gap = Math.max(0, o.wd + rawDz);
  const touching = o.wd + rawDz <= 0;
  const dz = (gap - o.wd) * 1000;

  // ---- apertures -----------------------------------------------------------
  const missingOil = o.immersion && !s.oil;
  const naObj = missingOil ? 0.9 : o.na;
  const n = o.immersion && s.oil ? 1.515 : 1;
  const condenserError = Math.abs(s.condenserDrop - CONDENSER.best);
  let naCond: number;
  if (s.condenserIn) {
    naCond = Math.min(1, CONDENSER.na * s.iris) / (1 + (condenserError / 8) ** 2);
    if (s.mirror === "concave") naCond *= 0.8;
    naCond = Math.min(naCond, CONDENSER.na * s.cylinderIris);
  } else {
    naCond = (s.mirror === "concave" ? CONDENSER.concaveNa : CONDENSER.planeNa) * (0.1 + 0.9 * s.cylinderIris);
  }
  naCond = Math.max(naCond, 0.02);
  const shift = s.condenserIn ? s.irisOffset * 0.95 : 0;
  const fill = naCond / naObj;
  const effective = Math.min(naCond, naObj);
  const lambda = s.blueGlass ? 0.5 : 0.55;
  const res = resolution(naObj, effective, lambda);
  const resOblique = resolution(naObj, Math.min(naObj, naCond + shift), lambda);

  // ---- light ---------------------------------------------------------------
  const tilt = Math.hypot(s.mirrorX, s.mirrorY);
  const tolerance = s.light === "window" ? 9 : 6;
  const aligned = Math.exp(-((tilt / tolerance) ** 2));
  const direct = overlap(naCond, naObj, shift);
  const darkGround = shift > 0 ? smooth(0.25, 0, direct) : 0;
  const flux = direct * naCond * naCond * (s.light === "lamp" ? 1.6 : 1) * (s.blueGlass ? 0.6 : 1);
  const reference = 0.045 / (82 * 82);
  const linear = flux / (M * M) / reference;
  // The eye adapts to nearly any even level, but not to a mirror that misses the hole.
  const arriving = 0.03 + 0.97 * Math.pow(aligned, 0.7);
  const brightness = clamp(0.97 * Math.pow(linear, 0.12), 0, 1.1) * arriving;
  const seen = (1 - Math.pow(1 - Math.min(1, brightness), 2.2)) * (1 - darkGround) + 0.95 * arriving * darkGround;

  const fieldMm = field / 1000;
  const spot = s.condenserIn
    ? (s.light === "lamp" ? 1.05 : 2.6) + 0.35 * condenserError + (s.mirror === "concave" ? -0.45 : 0)
    : 4;
  const patchR = clamp(spot / fieldMm / 0.5 / 1.2, 0.35, 12);
  const patch = {
    x: clamp(s.mirrorY / tolerance, -3, 3) * 0.9,
    y: clamp(s.mirrorX / tolerance, -3, 3) * 0.9,
    r: patchR,
  };
  const windowBars =
    s.light === "window" && s.condenserIn && s.mirror === "plane" && o.beta < 20
      ? 0.3 * Math.exp(-((condenserError / 0.9) ** 2))
      : 0;

  // ---- image quality -------------------------------------------------------
  const highPower = o.beta > 30;
  const aberration =
    (missingOil ? 2.6 : 0) + (highPower ? (Math.abs(dL) / 10) * 0.32 * (naObj / 1.3) ** 4 * (o.immersion ? 1 : 1.6) : 0);
  const smearing = s.smeared && !o.immersion && highPower ? 1 : 0;
  let contrast = 1 - 0.52 * smooth(0.7, 1.7, fill);
  contrast *= 1 - 0.55 * (missingOil ? 1 : 0);
  contrast *= 1 - 0.6 * smearing;
  contrast *= 1 - 0.25 * clamp(aberration / 0.6, 0, 1);
  const ringing = smooth(0.34, 0.1, fill);
  const relief = clamp(shift * 1.5, 0, 1) * (1 - darkGround) + 0.55 * smooth(0.6, 0.15, fill);

  const blurNa = Math.min(0.98 * n, naObj * (0.22 + 0.78 * Math.min(1, fill)));
  const cone = Math.tan(Math.asin(clamp(blurNa / n, 0.01, 0.97)));
  const depthOfField = (n * lambda) / (naObj * Math.max(effective, 0.25 * naObj)) + (n * 150) / (M * naObj);
  // The sharp surface of an uncorrected achromat curves with a radius of about its focal length.
  const curvature = (Math.pow(fieldMm / 2, 2) / (2 * o.f)) * 1000;

  // ---- diagnosis -----------------------------------------------------------
  const problems: Problem[] = [];
  const add = (id: ProblemId, severity: 1 | 2 | 3, title: Text, fix: Text) => problems.push({ id, severity, title, fix });

  const defocus = Math.abs(dz);
  const high = dz > 0;
  if (touching)
    add("touching", 3, tx("The lens is resting on the slide", "Die Linse liegt auf dem Präparat"), tx("Raise the tube with the coarse knob.", "Tubus mit dem Grobtrieb heben."));
  else if (missingOil && defocus < 400)
    add("no-oil", 3, tx("The oil lens has no oil", "Dem Ölobjektiv fehlt das Öl"), tx("Raise the tube, add a drop, lower the lens into it.", "Tubus heben, Öl auftropfen, Linse hineinsenken."));
  if (!touching && defocus > 1000) {
    const mm = defocus / 1000;
    add("far", 3, tx(`Tube ${mm.toFixed(1)} mm too ${high ? "high" : "low"}`, `Tubus ${comma(mm, 1)} mm zu ${high ? "hoch" : "tief"}`),
      high ? tx("Lower it with the coarse knob. Watch from the side.", "Mit dem Grobtrieb senken. Von der Seite schauen.") : tx("Raise it with the coarse knob.", "Mit dem Grobtrieb heben."));
  } else if (!touching && defocus > Math.max(depthOfField * 12, 40))
    add("near-focus", 2, tx(`Close: ${Math.round(defocus)} µm too ${high ? "high" : "low"}`, `Fast: ${Math.round(defocus)} µm zu ${high ? "hoch" : "tief"}`),
      highPower ? tx("Fine knob only.", "Nur noch Feintrieb.") : tx("A little coarse, then fine.", "Etwas Grobtrieb, dann Feintrieb."));
  else if (!touching && defocus > depthOfField * 0.8)
    add("defocus", 1, tx("Slightly out of focus", "Leicht unscharf"), tx("Turn the fine knob.", "Am Feintrieb drehen."));

  if (aligned < 0.2) add("dark-mirror", 3, tx("No light", "Kein Licht"), tx("Tilt the mirror.", "Spiegel neigen."));
  else if (aligned < 0.86) add("uneven-mirror", 1, tx("Lit from one side", "Einseitig beleuchtet"), tx("Adjust the mirror.", "Spiegel nachstellen."));
  if (s.smeared && highPower && !o.immersion)
    add("smeared", 2, tx("Oil on the dry lens", "Öl auf dem Trockenobjektiv"), tx("Wipe the lens.", "Linse abwischen."));
  if (s.condenserIn && s.cylinderIris < 0.8)
    add("cylinder-closed", 2, tx("Upper iris partly closed", "Obere Blende teils geschlossen"), tx("Open it fully.", "Ganz öffnen."));
  if (!s.condenserIn && highPower)
    add("no-condenser", 2, tx("No condenser", "Kein Kondensor"), tx("Swing it in for strong lenses.", "Für starke Objektive einschwenken."));
  if (s.condenserIn && s.mirror === "concave")
    add("concave-with-condenser", 1, tx("Hollow mirror with condenser", "Hohlspiegel mit Kondensor"), tx("Use the flat side.", "Flache Seite nehmen."));
  if (s.condenserIn && highPower && condenserError > 3)
    add("condenser-low", 2, tx("Condenser too low", "Kondensor zu tief"), tx("Raise it to just under the slide.", "Bis knapp unter das Präparat heben."));
  if (darkGround > 0.6) add("dark-ground", 1, tx("Dark ground: scattered light only", "Dunkelfeld: nur Streulicht"), tx("Centre the iris for a bright field.", "Blende zentrieren für Hellfeld."));
  else if (s.condenserIn && fill < 0.3) add("iris-tight", 1, tx("Lower iris too narrow", "Untere Blende zu eng"), tx("Open it a little.", "Etwas öffnen."));
  else if (s.condenserIn && fill > 1.15 && !o.immersion)
    add("iris-wide", 1, tx("Lower iris too wide", "Untere Blende zu weit"), tx("Close it until contrast improves.", "Schließen, bis der Kontrast steigt."));
  if (highPower && Math.abs(dL) > 6)
    add("tube-length", 1, tx(`Drawtube at ${Math.round(s.drawTube)}, not 152`, `Auszug auf ${Math.round(s.drawTube)} statt 152`), tx("Set it to 152.", "Auf 152 stellen."));
  if (windowBars > 0.12) add("window-bars", 1, tx("The window frame shows", "Das Fensterkreuz ist zu sehen"), tx("Lower the condenser slightly.", "Kondensor etwas senken."));
  if (!problems.some((p) => p.id === "dark-mirror") && brightness < 0.5 && darkGround < 0.6)
    add("too-dark", 2, tx("Very dim", "Sehr dunkel"), tx("Open the iris or use the lamp.", "Blende öffnen oder Lampe nehmen."));
  problems.sort((a, b) => b.severity - a.severity);

  const focusScore = Math.exp(-Math.pow(defocus / Math.max(depthOfField * 2.2, 0.4), 1.2));
  const quality = Math.round(
    100 *
      focusScore *
      clamp(brightness / 0.45, 0, 1) *
      (0.4 + 0.6 * contrast) *
      (0.5 + 0.5 * Math.min(1, fill / 0.45)) *
      (0.6 + 0.4 * aligned) *
      (1 - 0.5 * clamp(aberration / 1.2, 0, 1)),
  );

  return {
    magnification: M,
    field,
    apparent: (e.fieldFactor * e.power) / REF_FIELD,
    dz,
    gap,
    naObjective: naObj,
    naCondenser: naCond,
    resolution: res,
    resolutionOblique: resOblique,
    depthOfField,
    cone,
    aberration: aberration + smearing * 0.8,
    brightness,
    seen,
    contrast,
    ringing,
    relief,
    darkGround,
    patch,
    windowBars,
    curvature,
    fill,
    warmth: s.light === "lamp" ? (s.blueGlass ? 0.1 : 1) : s.blueGlass ? -0.5 : 0,
    problems,
    quality,
  };
}

/**
 * Visibility of a periodic structure (0 to 1) under partially coherent light.
 * Falls to zero when the period drops under the Abbe limit.
 */
export function periodVisibility(periodUm: number, limitUm: number): number {
  return smooth(1, 1.75, periodUm / limitUm);
}
