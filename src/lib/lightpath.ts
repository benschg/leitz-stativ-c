/**
 * Where the light runs through the instrument, in millimetres of the stand.
 *
 * After Fig. 2 of Leitz's manual (1910) and the usual drawing of a Huygens eyepiece. Heights,
 * apertures and focal points are the instrument's own. Only the field, a millimetre wide at
 * most, is drawn wider, or its rays would fall into one line.
 */
import { fineOffset, focusError, type OpticalState } from "./optics";
import { CONDENSER, COVER_GLASS, DIM, OBJECTIVES, SLIDE, type ObjectiveId } from "./specs";

export type V3 = [number, number, number];

/** The light's body at one height: radius, centre and amount of light. Brightness is power / r². */
export interface Level { y: number; r: number; x: number; z: number; power: number }

/** A ray from one point of the field (−1, 0, 1). Strength falls to 0 where it is blocked. */
export interface Ray { field: number; /** Left out where few lines read better. */ minor?: boolean; at: { p: V3; strength: number }[] }

export const STATIONS = ["window", "mirror", "iris", "condenser", "specimen", "objective", "image", "eyepiece"] as const;
export type Station = (typeof STATIONS)[number];

export interface LightPath {
  /** Direction the daylight comes from and goes to, and the glass that turns it. */
  inbound: V3;
  outbound: V3;
  normal: V3;
  /** Height at which the light meets the mirror's surface. */
  mirror: number;
  /** Radius of the light that the mirror catches. */
  width: number;
  /** From the mirror up to the eye. */
  levels: Level[];
  rays: Ray[];
  /** Object and image, each from tail to tip. The image is upside down. */
  arrows: { from: V3; to: V3 }[];
  stations: Record<Station, V3>;
  /** Heights between which walls hold the light: housing of the condenser, objective, tube, eyepiece. */
  walls: { drum: number; lens: number; nose: number; back: number; ocular: number; rim: number };
  /** Share of the light that reaches the eye, 0 to 1. */
  through: number;
}

/** Height of the front lens above the tip, its radius, and half the field as drawn. */
const FRONT: Record<ObjectiveId, { up: number; r: number; field: number }> = {
  "3": { up: 5.6, r: 3.5, field: 1.5 },
  "5": { up: 1.4, r: 1.7, field: 0.75 },
  "7": { up: 1.3, r: 1.5, field: 0.6 },
  "1/12": { up: 0.9, r: 1.3, field: 0.45 },
};

const WIDTH = 15;
/** The window lies about 10° above the horizon as seen from the mirror. */
const ELEVATION = (10 * Math.PI) / 180;
export const WINDOW_DISTANCE = 300;
/** Where on the way in the window is named, mm from the mirror. */
export const WINDOW_NAMED = 170;
/** Smallest spot the condenser makes. */
const SPOT = 0.9;

interface Disc { x: number; z: number; r: number }

/** What an opening lets through, as a disc of the same area in the middle of the overlap. */
export function pass(light: Disc, opening: Disc): Disc | null {
  const dx = opening.x - light.x, dz = opening.z - light.z, d = Math.hypot(dx, dz);
  const a = light.r, b = opening.r;
  if (d >= a + b || a <= 0 || b <= 0) return null;
  if (d <= b - a) return light;
  if (d <= a - b) return opening;
  const ca = (d * d + a * a - b * b) / (2 * d * a), cb = (d * d + b * b - a * a) / (2 * d * b);
  const area = a * a * Math.acos(ca) + b * b * Math.acos(cb) - 0.5 * Math.sqrt((a + b - d) * (d + a - b) * (d - a + b) * (d + a + b));
  const middle = (d - b + a) / 2 / d;
  return { x: light.x + dx * middle, z: light.z + dz * middle, r: Math.sqrt(area / Math.PI) };
}

const slope = (na: number) => Math.tan(Math.asin(Math.min(0.965, Math.max(0, na))));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function lightPath(s: OpticalState): LightPath {
  const sub = CONDENSER.best - s.condenserDrop, lift = s.coarse + fineOffset(s.fineTurns), draw = s.drawTube - 136;
  const o = OBJECTIVES[s.objective], front = FRONT[s.objective];

  // ---- the mirror -----------------------------------------------------------
  const a = ((-40 + s.mirrorX) * Math.PI) / 180, c = (s.mirrorY * Math.PI) / 180;
  const normal: V3 = [-Math.sin(c) * Math.cos(a), Math.cos(c) * Math.cos(a), Math.sin(a)];
  const inbound: V3 = [0, -Math.sin(ELEVATION), Math.cos(ELEVATION)];
  const k = 2 * (inbound[0] * normal[0] + inbound[1] * normal[1] + inbound[2] * normal[2]);
  const outbound = inbound.map((d, i) => d - k * normal[i]) as V3;
  // The silvered face lies a little in front of the disc's middle.
  const mirror = DIM.mirror.y + sub + 2.7 / Math.max(0.35, normal[1]);
  const up = Math.max(0.12, outbound[1]), lean = { x: outbound[0] / up, z: outbound[2] / up };

  // ---- heights ----------------------------------------------------------------
  const yIris = -43.2 + sub, yC1 = -17.4 + sub, yC2 = -9 + sub, yC3 = -0.95 + sub;
  const yFocus = yC3 + CONDENSER.focusAbove + 0.05, ySpec = SLIDE + 0.03;
  const yTip = SLIDE + COVER_GLASS + o.wd + lift, yFront = yTip + front.up, yRear = DIM.shoulder - 13.2 + lift, yBack = DIM.shoulder + lift;
  const yField = 164.5 + lift + draw, yStop = 176.5 + lift + draw, yEye = 192.6 + lift + draw, yPupil = yEye + 10.5;

  const levels: Level[] = [];
  const level = (y: number, d: Disc, power: number) => { levels.push({ y, r: Math.max(0.35, d.r), x: d.x, z: d.z, power }); };

  // ---- up to the iris ---------------------------------------------------------
  const caught: Disc = { x: 0, z: 0, r: WIDTH };
  const atIris: Disc = { x: lean.x * (yIris - mirror), z: lean.z * (yIris - mirror), r: WIDTH };
  level(mirror - 16, caught, WIDTH * WIDTH);
  level(mirror, caught, WIDTH * WIDTH);
  level(yIris - 0.3, atIris, WIDTH * WIDTH);
  const az = (s.irisAzimuth * Math.PI) / 180, off = s.irisOffset * 11;
  const opening: Disc = { x: -off * Math.sin(az), z: -off * Math.cos(az), r: 15.6 * Math.max(0.04, s.iris) };
  const inside = pass(atIris, opening);
  const lifted = inside && { x: inside.x + lean.x * (yC1 - yIris), z: inside.z + lean.z * (yC1 - yIris), r: inside.r };
  const lower = lifted && pass(lifted, { x: 0, z: 0, r: Math.min(13.4, 15.6 * Math.max(0.04, s.cylinderIris)) });

  // ---- condenser, specimen, front lens ------------------------------------------
  /** Centre and radius of the light at and above the slide. */
  let spread: ((y: number) => Disc) | null = null;
  let power = 0;
  if (inside && lower) {
    power = inside.r * inside.r;
    level(yIris + 0.3, inside, power);
    power = Math.min(power, lower.r * lower.r);
    if (s.condenserIn) {
      const steep = slope((CONDENSER.na * lower.r) / 15.6), d = Math.hypot(lower.x, lower.z) || 1;
      const skew = slope((CONDENSER.na * d) / 15.6) / d;
      const miss = { x: Math.max(-9, Math.min(9, lean.x * 10)), z: Math.max(-9, Math.min(9, lean.z * 10)) };
      spread = (y) => ({ x: miss.x + lower.x * skew * (yFocus - y), z: miss.z + lower.z * skew * (yFocus - y), r: SPOT + Math.abs(y - yFocus) * steep });
      const exit = spread(yC3);
      level(yC1, lower, power);
      level(yC2, { x: lower.x * 0.66, z: lower.z * 0.66, r: Math.max(lower.r * 0.62, Math.min(7.4, exit.r)) }, power);
      level(yC3, { ...exit, r: Math.min(7.4, exit.r) }, power);
      if (yFocus < ySpec - 0.4) level(yFocus, spread(yFocus), power);
    } else {
      // Straight from the mirror. The hollow side brings the light together near the slide.
      const from = mirror, hollow = s.mirror === "concave";
      spread = (y) => ({ x: lower.x + lean.x * (y - yC1), z: lower.z + lean.z * (y - yC1), r: hollow ? Math.max(1.4, lower.r * (1 - (y - from) / 94)) + Math.max(0, y - ySpec) * 0.36 : Math.min(11.2, lower.r) });
      level(yC1, { ...spread(yC1) }, power);
    }
  } else level(yIris, { x: atIris.x, z: atIris.z, r: WIDTH }, 0);

  const aligned = Math.exp(-((Math.hypot(s.mirrorX, s.mirrorY) / 9) ** 2));
  const accept = slope(Math.min(o.na, 0.93)), reach = front.r / accept;
  let through = 0;
  if (spread) {
    const at = spread(ySpec), here = spread(ySpec + reach);
    const taken = pass(here, { x: 0, z: 0, r: front.r });
    level(ySpec, at, power);
    through = taken ? Math.min(1, (taken.r / here.r) ** 0.7) * Math.pow(aligned, 0.7) : 0;
    if (through < 0.02) {
      // Oblique light that passes the lens by, or a mirror that misses the slide.
      level(ySpec + 0.3, spread(ySpec + 0.3), power);
      level(yTip, spread(yTip), power);
      level(yTip + 3, spread(yTip + 3), 0);
    }
  }
  const upper = Math.max(power, 40) * 0.42 * through;
  const wide = front.field * 1.3, rear = s.objective === "3" ? 4.5 : 3.8;
  if (through >= 0.02) {
    const axis = (y: number, r: number, p = upper) => level(y, { x: 0, z: 0, r }, p);
    axis(ySpec + 0.02, front.field + 0.3);
    axis(yFront, Math.min(5, wide + Math.min(front.r, (yFront - ySpec) * accept)));
    axis(yRear, rear + 0.4);
    axis(yField, 7.4);
    axis(yStop, 6);
    axis(yEye, 4.1);
    axis(yPupil, 0.8);
    axis(yPupil + 10, 4.2, upper * 0.8);
    axis(yPupil + 24, 9, 0);
  }

  // ---- single rays ----------------------------------------------------------------
  const blur = Math.max(-4, Math.min(4, focusError(s) * 7));
  const rays: Ray[] = [];
  const e: V3 = [0, Math.cos(ELEVATION), Math.sin(ELEVATION)];
  const along = (q: V3, d: V3) => { const t = -(q[0] * normal[0] + q[1] * normal[1] + q[2] * normal[2]) / (d[0] * normal[0] + d[1] * normal[1] + d[2] * normal[2]); return q.map((n, i) => n + d[i] * t) as V3; };
  /** One ray up to the iris, starting `h` beside the middle of the light. */
  const start = (h: number, strength: number) => {
    const q = e.map((n) => n * h) as V3, hit = along(q, inbound);
    const far = hit.map((n, i) => n - inbound[i] * WINDOW_DISTANCE) as V3;
    const t = (yIris - mirror - hit[1]) / up;
    return {
      at: [{ p: [far[0], far[1] + mirror, far[2]] as V3, strength: 0 }, { p: [mix(far[0], hit[0], 0.35), mix(far[1], hit[1], 0.35) + mirror, mix(far[2], hit[2], 0.35)] as V3, strength }, { p: [hit[0], hit[1] + mirror, hit[2]] as V3, strength }],
      iris: { x: hit[0] + outbound[0] * t, z: hit[2] + outbound[2] * t },
    };
  };
  // Light that the iris stops.
  for (const h of [-0.93, 0.93]) {
    const { at, iris } = start(h * WIDTH, 0.7);
    if (Math.hypot(iris.x - opening.x, iris.z - opening.z) > opening.r) rays.push({ field: 0, at: [...at, { p: [iris.x, yIris, iris.z], strength: 0.6 }] });
  }
  for (const field of [-1, 0, 1]) for (const ap of [-1, -0.5, 0, 0.5, 1]) {
    const own = (inside ? inside.r : opening.r) * 0.86 * ap, mid = inside ?? opening;
    // Which height on the mirror leads to this spot in the iris?
    const { at } = start(own + (mid.z - lean.z * (yIris - mirror)), field ? 0 : 1);
    if (!inside || !lower || !spread) {
      if (!field) rays.push({ field, at: [...at, { p: [atIris.x, yIris, atIris.z + own], strength: 1 }] });
      continue;
    }
    const scale = lower.r / inside.r, spec = spread(ySpec), exit = spread(yC3);
    const put = (y: number, d: Disc, z: number, strength = 1) => at.push({ p: [d.x, y, d.z + z], strength });
    // Up to the condenser the three bundles are one. Only then do they aim at different spots.
    put(yIris, inside, own, field ? 0 : 1);
    if (s.condenserIn) {
      put(yC1, lower, own * scale);
      put(yC2, { x: lower.x * 0.66, z: lower.z * 0.66, r: 0 }, own * scale * 0.64 + field * front.field * 0.3);
      put(yC3, exit, 0.86 * ap * (exit.r - SPOT) + field * front.field * 0.8);
    }
    if (through < 0.02) {
      put(ySpec, spec, field * front.field, 1);
      const gone = spread(yTip);
      put(yTip, gone, field * front.field - 0.86 * ap * (gone.r - SPOT), 0.4);
      rays.push({ field, minor: !!field && ap % 1 !== 0, at });
      continue;
    }
    const lit = 0.25 + 0.75 * Math.min(1, through * 1.4), centre: Disc = { x: 0, z: 0, r: 0 };
    put(ySpec, spec, field * front.field);
    put(yFront, centre, ap * 0.85 * Math.min(front.r, (yFront - ySpec) * accept) + field * wide, lit);
    put(yRear, centre, ap * rear * 0.86 + field * 0.5, lit);
    // Each pencil runs towards a point just above the stop. The field lens draws it in.
    const t = (yField - yRear) / (yStop + 5 - yRear);
    put(yField, centre, ap * rear * 0.86 * (1 - t) + (field * 0.5 * (1 - t) - field * 7.2 * t), lit);
    put(yStop, centre, -field * 5.6 + ap * blur * 0.5, lit);
    put(yEye, centre, -field * 3.3 - ap * 0.66 + ap * blur * 0.5, lit);
    put(yPupil, centre, -ap * 0.66, lit);
    put(yPupil + 16, centre, field * 5 - ap * 0.66, 0);
    rays.push({ field, minor: !!field && ap % 1 !== 0, at });
  }

  const middle: V3 = [0, mirror + inbound[1] * -WINDOW_NAMED, inbound[2] * -WINDOW_NAMED];
  return {
    inbound, outbound, normal, mirror, width: WIDTH, levels, rays, through,
    arrows: through < 0.02 ? [] : [
      { from: [0, ySpec, -front.field], to: [0, ySpec, front.field] },
      { from: [0, yStop, 5.6], to: [0, yStop, -5.6] },
    ],
    walls: { drum: -61.6 + sub, lens: yC3, nose: yTip, back: yBack + 16, ocular: 161 + lift + draw, rim: 195.3 + lift + draw },
    stations: {
      window: middle, mirror: [0, mirror, 0], iris: [0, yIris, 0], condenser: [0, -11 + sub, 0], specimen: [0, ySpec, 0],
      objective: [0, (yFront + yRear) / 2, 0], image: [0, yStop, 0], eyepiece: [0, yEye, 0],
    },
  };
}

/** Length of the way from the window, for a point at height y above the mirror. */
export const travelled = (path: LightPath, y: number) => WINDOW_DISTANCE + Math.max(0, y - path.mirror);
