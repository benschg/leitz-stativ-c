/**
 * The horseshoe foot, as a signed distance field.
 *
 * The numbers were not drawn by eye. About 300 outline points were traced from the owner's
 * three photos and the casting below was fitted until its silhouette touched every sight
 * line; the remaining error is 0.7 mm RMS (see docs/RESEARCH.md). The underside is hidden in
 * every photo, so its 3.5 mm relief between the pads is an estimate.
 */
import type * as THREE from "three";
import { DIM } from "@/lib/specs";
import { surfaceNets } from "./geom";

type Row = [x: number, y: number, z: number, halfWidth: number, halfHeight: number];

/** Centre line of the right leg from pillar to toe. The left leg mirrors it. */
const LEG: Row[] = [
  [0, -111.53, 74.56, 15.38, 16.41],
  [3.92, -110.69, 71.88, 14.44, 16.93],
  [8.22, -109.84, 69.21, 13.54, 17.49],
  [12.8, -108.97, 66.58, 12.7, 18.16],
  [17.77, -108.1, 63.89, 11.97, 18.92],
  [23.12, -107.45, 60.74, 11.29, 19.49],
  [28.81, -107.26, 56.6, 10.62, 19.53],
  [34.66, -107.69, 51.03, 9.94, 18.81],
  [39.85, -108.46, 43.93, 9.32, 17.52],
  [43.42, -109.2, 35.23, 8.87, 15.96],
  [44.78, -109.64, 25.05, 8.63, 14.41],
  [44.84, -109.81, 14.21, 8.53, 13.02],
  [44.92, -109.87, 3.65, 8.45, 11.9],
  [45.99, -109.95, -5.72, 8.28, 11.15],
  [47.67, -110.11, -13.35, 8.1, 10.74],
  [49.26, -110.43, -18.75, 7.98, 10.63],
  [50.23, -110.95, -21.67, 8.01, 10.76],
  [50.67, -111.62, -22.77, 8.15, 11.06],
  [50.85, -112.36, -22.97, 8.34, 11.44],
];

const HEEL: Row[] = [
  [0, -105.1, 73.87, 15.77, 17.26],
  [0, -105.51, 81.8, 15.12, 16.83],
  [0, -106.13, 88.82, 14.55, 16.61],
  [0, -106.91, 94.52, 14.12, 16.53],
  [0, -107.81, 98.49, 13.88, 16.52],
  [0, -108.9, 101.38, 13.76, 16.79],
  [0, -110.29, 103.87, 13.66, 17.54],
  [0, -111.92, 105.63, 13.6, 18.63],
  [0, -113.73, 106.3, 13.58, 19.95],
];

/** Pillar sections from the joint down: [y, half width, half depth, centre z]. */
const PILLAR: [number, number, number, number][] = [
  [-46, 12.5, 12.56, 73.07],
  [-52, 12.94, 12.6, 71.09],
  [-58, 13.4, 12.72, 69.7],
  [-64, 13.9, 12.89, 68.95],
  [-70, 14.4, 13.14, 68.85],
  [-76, 14.9, 13.79, 69.53],
  [-82, 15.45, 14.83, 70.7],
  [-88, 16.13, 16.18, 71.98],
  [-94, 17.06, 18.3, 73.36],
  [-100, 18.26, 21.56, 75.02],
  [-106, 19.69, 25.72, 76.92],
  [-112, 21.3, 30.51, 79.03],
];

const LEG_END = 15.5;
const HEEL_END = 20.92;
const BLEND_LEG = 11.42;
const BLEND_PILLAR = 8.95;
const RELIEF = 3.5;
const SCALE = 11;

/** Distance to a bar swept along `rows`. Writes the distance from its tip to `out.tip`. */
function sweep(rows: Row[], end: number, x: number, y: number, z: number, out: { tip: number }): number {
  let best = Infinity, bi = 0, bu = 0;
  const n = rows.length - 1;
  for (let i = 0; i < n; i++) {
    const a = rows[i], b = rows[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const l2 = dx * dx + dz * dz + 1e-9;
    const u = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / l2));
    const ex = x - a[0] - dx * u, ez = z - a[2] - dz * u;
    const d2 = ex * ex + ez * ez;
    if (d2 < best) { best = d2; bi = i; bu = u; }
  }
  const a = rows[bi], b = rows[bi + 1];
  const last = rows[n], prev = rows[n - 1];
  let over = 0;
  if (bi === n - 1 && bu >= 1) {
    const tx = last[0] - prev[0], tz = last[2] - prev[2];
    const l = Math.hypot(tx, tz);
    over = ((x - last[0]) * tx + (z - last[2]) * tz) / l;
  }
  let rest = 0;
  for (let i = bi; i < n; i++) rest += Math.hypot(rows[i + 1][0] - rows[i][0], rows[i + 1][2] - rows[i][2]) * (i === bi ? 1 - bu : 1);
  out.tip = rest - over;
  const mix = (k: number) => a[k] + (b[k] - a[k]) * bu;
  const side = Math.sqrt(Math.max(best - over * over, 0) / mix(3) ** 2 + (over / end) ** 2);
  const v = y - mix(1);
  const h = Math.abs(v) / mix(4);
  // Rounded above, squarer below, like a casting that stands on its edges.
  return ((v > 0 ? Math.hypot(side, h) : (side ** 3.2 + h ** 3.2) ** (1 / 3.2)) - 1) * SCALE;
}

const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const tipLeg = { tip: 0 }, tipHeel = { tip: 0 };

export function footDistance(x: number, y: number, z: number): number {
  const leg = sweep(LEG, LEG_END, Math.abs(x), y, z, tipLeg);
  const heel = sweep(HEEL, HEEL_END, x, y, z, tipHeel);
  const t = Math.min(PILLAR.length - 1.0001, Math.max(0, (PILLAR[0][0] - y) / 6));
  const i = Math.floor(t), f = t - i;
  const p = (k: number) => PILLAR[i][k] + (PILLAR[i + 1][k] - PILLAR[i][k]) * f;
  const column = Math.max((Math.hypot(x / p(1), (z - p(3)) / p(2)) - 1) * 13, y - PILLAR[0][0], -120 - y);
  const casting = blend(blend(leg, heel, BLEND_LEG), column, BLEND_PILLAR);
  const underside = DIM.table + (tipLeg.tip < 16 || tipHeel.tip < 21 ? 0 : RELIEF) - y;
  return Math.max(casting, underside);
}

let cached: THREE.BufferGeometry | null = null;
export function footGeometry(): THREE.BufferGeometry {
  cached ??= surfaceNets(footDistance, [-66, DIM.table - 4, -46], [66, -42, 134], 1.65, 1.8);
  return cached;
}
