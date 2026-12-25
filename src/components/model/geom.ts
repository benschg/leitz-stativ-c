/** Procedural geometry helpers. All dimensions in millimetres. */
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type P2 = [number, number];

/**
 * Drop UVs/indices so any two geometries can be merged.
 * `tangent` stays: turned parts keep there which way the tool marks run (xyz) and how far
 * along the profile a point lies in mm (w). Everything else gets a zero direction.
 */
export function plain(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal" && k !== "tangent") n.deleteAttribute(k);
  if (!n.attributes.tangent) n.setAttribute("tangent", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 4), 4));
  return n;
}

export function merge(...gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(gs.map(plain), false);
  if (!out) throw new Error("merge failed");
  return out;
}

export function at(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return g;
}

/** Twice the signed area of a profile, closed along the axis. Positive when it runs counter-clockwise. */
function signedArea(p: P2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [r0, y0] = p[i];
    const [r1, y1] = p[(i + 1) % p.length];
    a += r0 * y1 - r1 * y0;
  }
  return a;
}

/**
 * Lathe around +y with crisp corners. `points` runs [radius, y], in either direction:
 * it is turned so that the surface always faces out.
 * Adjacent segments meeting at less than `crease` degrees are shaded smooth.
 */
export function lathe(points: P2[], seg = 72, crease = 32): THREE.BufferGeometry {
  const profile = signedArea(points) < 0 ? [...points].reverse() : points;
  const pos: number[] = [];
  const nor: number[] = [];
  const tan: number[] = [];
  const m = profile.length - 1;
  const segN: P2[] = [];
  for (let i = 0; i < m; i++) {
    const dr = profile[i + 1][0] - profile[i][0];
    const dy = profile[i + 1][1] - profile[i][1];
    const l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]);
  }
  const cosC = Math.cos((crease * Math.PI) / 180);
  const blend = (a: P2, b?: P2): P2 => {
    if (!b || a[0] * b[0] + a[1] * b[1] < cosC) return a;
    const x = a[0] + b[0];
    const y = a[1] + b[1];
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  let run = 0;
  for (let i = 0; i < m; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    if (r0 === r1 && y0 === y1) continue;
    const w0 = run, w1 = (run += Math.hypot(r1 - r0, y1 - y0));
    const n0 = blend(segN[i], segN[i - 1]);
    const n1 = blend(segN[i], segN[i + 1]);
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2;
      const a1 = ((s + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const v = (r: number, y: number, c: number, sn: number, n: P2, w: number) => {
        pos.push(r * c, y, r * sn);
        nor.push(n[0] * c, n[1], n[0] * sn);
        tan.push(-sn, 0, c, w);
      };
      v(r0, y0, c0, s0, n0, w0); v(r1, y1, c0, s0, n1, w1); v(r1, y1, c1, s1, n1, w1);
      v(r0, y0, c0, s0, n0, w0); v(r1, y1, c1, s1, n1, w1); v(r0, y0, c1, s1, n0, w0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("tangent", new THREE.Float32BufferAttribute(tan, 4));
  return g;
}

/** Closed tube between radii, from y0 to y1. Outer surface faces out. */
export const tube = (ro: number, ri: number, y0: number, y1: number, seg = 72) =>
  lathe([[ri, y0], [ro, y0], [ro, y1], [ri, y1], [ri, y0]], seg);

/** Solid disc or rod along y with small chamfers. */
export const rod = (r: number, y0: number, y1: number, c = 0.3, seg = 48) =>
  lathe([[0, y0], [r - c, y0], [r, y0 + c], [r, y1 - c], [r - c, y1], [0, y1]], seg);

/** Milled ring along y: real V-shaped teeth, so it catches light like the original. */
export function knurl(r: number, y0: number, y1: number, teeth: number, depth = 0.35, ri = 0, chamfer = 0.4): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = teeth * 2;
  const R = (i: number) => (i % 2 ? r - depth : r);
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const rc = r - depth - chamfer * 0.6;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (rad: number, y: number, a: number) => [rad * Math.cos(a), y, rad * Math.sin(a)];
    const A = p(R(i), y0 + chamfer, a0), B = p(R(i + 1), y0 + chamfer, a1);
    const C = p(R(i + 1), y1 - chamfer, a1), D = p(R(i), y1 - chamfer, a0);
    tri(A, D, C); tri(A, C, B);
    const E = p(rc, y1, a0), F = p(rc, y1, a1);
    tri(D, E, F); tri(D, F, C);
    const G = p(rc, y0, a0), H = p(rc, y0, a1);
    tri(G, A, B); tri(G, B, H);
    const I = p(ri, y1, a0), J = p(ri, y1, a1);
    tri(E, I, J); tri(E, J, F);
    const K = p(ri, y0, a0), L = p(ri, y0, a1);
    tri(K, G, H); tri(K, H, L);
    if (ri > 0) { tri(K, L, J); tri(K, J, I); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const tan = new Float32Array((pos.length / 3) * 4);
  for (let i = 0, j = 0; i < pos.length; i += 3, j += 4) {
    const rad = Math.hypot(pos[i], pos[i + 2]) || 1;
    tan[j] = -pos[i + 2] / rad; tan[j + 2] = pos[i] / rad; tan[j + 3] = rad + pos[i + 1];
  }
  g.setAttribute("tangent", new THREE.BufferAttribute(tan, 4));
  return g;
}

/** Box with chamfered edges, centred. */
export function block(w: number, h: number, d: number, c = 0.5): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const x = w / 2 - c, y = h / 2 - c;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -(d - 2 * c) / 2);
  return g;
}

/** Plate lying in xz with thickness along y. Points are [x, z]; `y` is the top face. */
export function plate(points: P2[], y: number, thickness: number, c = 0.35, holes: { x: number; z: number; r: number }[] = []): THREE.BufferGeometry {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) s.holes.push(new THREE.Path().absarc(h.x, -h.z, h.r, 0, Math.PI * 2, true) as THREE.Path);
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness - 2 * c, bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1, curveSegments: 36 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y - thickness + c, 0);
  return g;
}

/** Profile in the yz plane, extruded symmetrically along x. Points are [z, y]. */
export function profileX(points: P2[], width: number, bevel = 1.2, segments = 3): THREE.BufferGeometry {
  const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: segments, curveSegments: 24 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2); // shape x (=z) -> +z, extrusion -> -x
  return g;
}

/** Catmull-Rom resample of a polyline, for smooth castings. */
export function smoothLine(points: P2[], per = 6): P2[] {
  const c = new THREE.CatmullRomCurve3(points.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, "centripetal");
  return c.getPoints(points.length * per).map((v) => [v.x, v.y] as P2);
}

/** Smooth shading across shallow angles, crisp edges elsewhere. */
export const creased = (g: THREE.BufferGeometry, degrees = 28) => toCreasedNormals(plain(g), (degrees * Math.PI) / 180);

/** Offsets a smooth open curve sideways: positive `d` moves it to the left of its direction of travel. */
export function offsetLine(points: P2[], d: number): P2[] {
  return points.map(([z, y], i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy);
    return [z + (dy / l) * d, y - (dz / l) * d];
  });
}

/**
 * Rounded back of the limb: an arc `2 * halfW` wide in x that bulges `depth` beyond the flat cheeks.
 * `points` is the outermost line as [z, y], from top to bottom.
 */
export function spine(points: P2[], halfW: number, depth: number, sweepDeg = 68, seg = 18): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  const m = (sweepDeg * Math.PI) / 180;
  const ring = points.map(([z, y], i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nz = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    return Array.from({ length: seg + 1 }, (_, j) => {
      const t = -m + (2 * m * j) / seg;
      const x = (halfW * Math.sin(t)) / Math.sin(m);
      const drop = (depth * (1 - Math.cos(t))) / (1 - Math.cos(m));
      const gx = (depth * Math.sin(t)) / (1 - Math.cos(m)), gn = (halfW * Math.cos(t)) / Math.sin(m);
      const g = Math.hypot(gx, gn);
      return { p: [x, y - ny * drop, z - nz * drop], n: [gx / g, (ny * gn) / g, (nz * gn) / g], back: [0, -ny, -nz] };
    });
  });
  type V = (typeof ring)[number][number];
  const tri = (a: V, b: V, c: V, n?: number[]) => { for (const v of [a, b, c]) { pos.push(...v.p); nor.push(...(n ?? v.n)); } };
  for (let i = 0; i < ring.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = ring[i][j], b = ring[i][j + 1], c = ring[i + 1][j + 1], d = ring[i + 1][j];
      tri(a, d, c); tri(a, c, b);
    }
    const a = ring[i][0], b = ring[i][seg], c = ring[i + 1][seg], d = ring[i + 1][0];
    tri(a, b, c, a.back); tri(a, c, d, a.back);
  }
  for (const [r, up] of [[ring[0], 1], [ring[ring.length - 1], -1]] as const)
    for (let j = 1; j < seg; j++) (up > 0 ? tri(r[0], r[j], r[j + 1], [0, 1, 0]) : tri(r[0], r[j + 1], r[j], [0, -1, 0]));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Spur gear, axis along x, centred. */
export function gear(r: number, teeth: number, width: number, depth = 0.8, bore = 0): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const k = (Math.PI * 2) / teeth;
    const pts: [number, number][] = [[r - depth, a - k * 0.3], [r, a - k * 0.14], [r, a + k * 0.14], [r - depth, a + k * 0.3]];
    pts.forEach(([rad, an], j) => (i === 0 && j === 0 ? s.moveTo(rad * Math.cos(an), rad * Math.sin(an)) : s.lineTo(rad * Math.cos(an), rad * Math.sin(an))));
  }
  s.closePath();
  if (bore) s.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true) as THREE.Path);
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 20 });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/** Straight rack: teeth face +z, runs along y from y0 to y1, `w` wide in x. */
export function rack(y0: number, y1: number, w: number, pitch = 1.9, tooth = 1.1, base = 1.6, slant = 0.28): THREE.BufferGeometry {
  const gs: THREE.BufferGeometry[] = [at(new THREE.BoxGeometry(w, y1 - y0, base), 0, (y0 + y1) / 2, -base / 2)];
  const n = Math.floor((y1 - y0 - 1) / pitch);
  for (let i = 0; i < n; i++) {
    const t = new THREE.BoxGeometry(w * 1.02, pitch * 0.5, tooth);
    gs.push(at(t, 0, y0 + 1 + i * pitch, tooth / 2, 0, 0, slant));
  }
  return merge(...gs);
}

/** Heart-shaped cam, axis along x: radius rises linearly over half a turn, then falls. */
export function heartCam(rMin: number, rise: number, width: number, bore = 1.2): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const N = 96;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const u = a <= Math.PI ? a / Math.PI : 2 - a / Math.PI;
    const r = rMin + rise * u;
    if (i === 0) s.moveTo(r, 0);
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, bore, 0, Math.PI * 2, true) as THREE.Path);
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/** Helical worm or spring along x. */
export function helix(r: number, wire: number, length: number, turns: number): THREE.BufferGeometry {
  class H extends THREE.Curve<THREE.Vector3> {
    getPoint(t: number, o = new THREE.Vector3()) {
      const a = t * turns * Math.PI * 2;
      return o.set((t - 0.5) * length, r * Math.cos(a), r * Math.sin(a));
    }
  }
  return new THREE.TubeGeometry(new H(), Math.ceil(turns * 18), wire, 7, false);
}

export function sweep(points: [number, number, number][], r: number, seg = 40, radial = 12): THREE.BufferGeometry {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  return new THREE.TubeGeometry(c, seg, r, radial, false);
}

/** Bi- or plano-convex lens along y. `top`/`bottom` are sagittas (positive bulges outward). */
export function lens(r: number, thickness: number, top: number, bottom: number, y = 0): THREE.BufferGeometry {
  const p: P2[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) { const u = i / N; p.push([r * u, y - thickness / 2 - bottom * (1 - u * u)]); }
  for (let i = N; i >= 0; i--) { const u = i / N; p.push([r * u, y + thickness / 2 + top * (1 - u * u)]); }
  return lathe(p, 48, 40);
}

// ---------------------------------------------------------------------------
// Signed-distance castings: used for the foot, which is one smooth iron casting.
// ---------------------------------------------------------------------------

export type SDF = (x: number, y: number, z: number) => number;

/** Distance to a cone with rounded ends between a and b (radii ra, rb). */
export function roundCone(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): SDF {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az;
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l2));
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
  };
}

export function smin(k: number, ...fs: SDF[]): SDF {
  return (x, y, z) => {
    let d = fs[0](x, y, z);
    for (let i = 1; i < fs.length; i++) {
      const e = fs[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

/** No field here changes faster than this per mm. */
const STEEPEST = 2.9;

/** Gaussian blur of a block of numbers, `sigma` cells wide. */
function blur(v: Float32Array, size: number[], sigma: number): Float32Array {
  const r = Math.ceil(sigma * 2.6), w = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = w.reduce((a, b) => a + b);
  let from = v, step = 1;
  for (const n of size) {
    const to = new Float32Array(v.length), jump = step * n;
    for (let start = 0; start < v.length; start += jump) for (let i = 0; i < n; i++) for (let o = 0; o < step; o++) {
      const at = start + i * step + o;
      let t = 0;
      if (i >= r && i < n - r) for (let d = -r, p = at - r * step; d <= r; d++, p += step) t += w[d + r] * from[p];
      else for (let d = -r; d <= r; d++) t += w[d + r] * from[start + o + step * Math.min(n - 1, Math.max(0, i + d))];
      to[at] = t / sum;
    }
    from = to;
    step = jump;
  }
  return from;
}

/**
 * Naive surface nets. The normals come from the field after a blur `soft` cells wide: enamel mirrors every
 * crease and every uneven step, and a casting has neither.
 */
export function surfaceNets(f: SDF, min: [number, number, number], max: [number, number, number], cell: number, soft: number): THREE.BufferGeometry {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const v = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Point by point near the surface. Further off a slope per block will do.
  const B = 5, far = ((B - 1) * cell * Math.sqrt(3) * STEEPEST) / 2;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const h = (B - 1) / 2, x = min[0] + (I + h) * cell, y = min[1] + (J + h) * cell, z = min[2] + (K + h) * cell, d = f(x, y, z), clear = Math.abs(d) > far;
    const dx = clear ? f(x + cell, y, z) - d : 0, dy = clear ? f(x, y + cell, z) - d : 0, dz = clear ? f(x, y, z + cell) - d : 0;
    for (let k = K; k < Math.min(nz, K + B); k++) for (let j = J; j < Math.min(ny, J + B); j++) for (let i = I; i < Math.min(nx, I + B); i++)
      v[id(i, j, k)] = clear ? d + dx * (i - I - h) + dy * (j - J - h) + dz * (k - K - h) : f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  const nor: number[] = [];
  const s = blur(v, n, soft);
  const slope = (at: number, step: number) => s[at + step] - s[at - step];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let cnt = 0, sx = 0, sy = 0, sz = 0;
    for (let c = 0; c < 8; c++) for (let ax = 0; ax < 3; ax++) {
      if (c & (1 << ax)) continue;
      const d = c | (1 << ax);
      const a = v[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
      const b = v[id(i + (d & 1), j + ((d >> 1) & 1), k + ((d >> 2) & 1))];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sx += (c & 1) + (ax === 0 ? t : 0);
      sy += ((c >> 1) & 1) + (ax === 1 ? t : 0);
      sz += ((c >> 2) & 1) + (ax === 2 ? t : 0);
      cnt++;
    }
    if (!cnt) continue;
    const x = min[0] + (i + sx / cnt) * cell, y = min[1] + (j + sy / cnt) * cell, z = min[2] + (k + sz / cnt) * cell;
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
    let gx = 0, gy = 0, gz = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = (c >> 2) & 1, at = id(i + a, j + b, k + d);
      const w = (a ? sx / cnt : 1 - sx / cnt) * (b ? sy / cnt : 1 - sy / cnt) * (d ? sz / cnt : 1 - sz / cnt);
      gx += w * slope(at, 1); gy += w * slope(at, nx); gz += w * slope(at, nx * ny);
    }
    const l = Math.hypot(gx, gy, gz) || 1;
    nor.push(gx / l, gy / l, gz / l);
  }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) =>
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[id(i, j, k)] < 0;
    if (a !== v[id(i + 1, j, k)] < 0) quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j, k)], vert[id(i, j - 1, k)], !a);
    if (a !== v[id(i, j + 1, k)] < 0) quad(vert[id(i - 1, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], vert[id(i, j, k - 1)], !a);
    if (a !== v[id(i, j, k + 1)] < 0) quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i, j, k)], vert[id(i - 1, j, k)], !a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
