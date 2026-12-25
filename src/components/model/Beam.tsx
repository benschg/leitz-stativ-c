"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useCalm } from "@/lib/calm";
import { lightPath, STATIONS, travelled, WINDOW_DISTANCE, type LightPath } from "@/lib/lightpath";
import { SPECIMENS } from "@/lib/specimens";
import { useScope } from "@/lib/store";
import { BEAM, GLASS_LIT, MOTES_FRAG, MOTES_VERT, RAY_FRAG, RAY_VERT, SOLID_CUT_VERT } from "../studio/beam";
import { LAYER } from "../studio/film";
import { useFilm } from "../studio/Filmed";
import { FULLSCREEN } from "../studio/glsl";

const STEPS = 2048;
const MOTES = 340;
const PER_RAY = 13;
const LINES = 17 + 2;

/** Light made of rays and dust. Daylight from the window, warm as in the evening it is shown in. */
const GOLD = new THREE.Color(1, 0.80, 0.50);

/** The body of light, tabulated by height: radius, centre, brightness. */
function tabulate(path: LightPath, data: Uint16Array, range: THREE.Vector2) {
  const l = path.levels, y0 = l[0].y, y1 = l[l.length - 1].y, half = THREE.DataUtils.toHalfFloat;
  range.set(y0, y1);
  for (let i = 0, k = 0; i < STEPS; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / STEPS;
    while (k < l.length - 2 && y > l[k + 1].y) k++;
    const a = l[k], b = l[k + 1], t = Math.min(1, Math.max(0, (y - a.y) / Math.max(1e-4, b.y - a.y)));
    const r = a.r + (b.r - a.r) * t, power = a.power + (b.power - a.power) * t;
    data[i * 4] = half(r);
    data[i * 4 + 1] = half(a.x + (b.x - a.x) * t);
    data[i * 4 + 2] = half(a.z + (b.z - a.z) * t);
    data[i * 4 + 3] = half(Math.min(60, power / (r * r)));
  }
}

function lines(path: LightPath, g: THREE.BufferGeometry) {
  const from = g.attributes.position as THREE.BufferAttribute, to = g.attributes.next as THREE.BufferAttribute;
  const info = g.attributes.info as THREE.BufferAttribute, tint = g.attributes.tint as THREE.BufferAttribute;
  let n = 0, phase = 0;
  const segment = (a: readonly number[], b: readonly number[], s0: number, s1: number, i0: number, i1: number, field: number, kind: number) => {
    for (let c = 0; c < 4; c++) {
      from.setXYZ(n, a[0], a[1], a[2]);
      to.setXYZ(n, b[0], b[1], b[2]);
      info.setXYZW(n, s0, s1, i0, i1);
      tint.setXYZ(n, field, kind, phase);
      n++;
    }
  };
  path.rays.forEach((ray, k) => {
    phase = (k * 0.618) % 1;
    // Way from the window, so that light and its pulses run along every ray in step.
    for (let i = 0; i < ray.at.length - 1; i++) {
      const a = ray.at[i], b = ray.at[i + 1];
      const way = (j: number) => (j === 0 ? 0 : j === 1 ? WINDOW_DISTANCE * 0.35 : travelled(path, ray.at[j].p[1]));
      segment(a.p, b.p, way(i), way(i + 1), a.strength, b.strength, ray.field, ray.minor ? 0.25 : 0);
    }
  });
  phase = 0;
  for (const { from: a, to: b } of path.arrows) {
    const s = travelled(path, a[1]);
    segment(a, b, s, s, 1, 1, 0, 1);
  }
  g.setDrawRange(0, (n / 4) * 6);
  for (const x of [from, to, info, tint]) x.needsUpdate = true;
}

function rayGeometry() {
  const max = LINES * PER_RAY, g = new THREE.BufferGeometry();
  const add = (name: string, size: number) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(max * 4 * size), size).setUsage(THREE.DynamicDrawUsage));
  add("position", 3); add("next", 3); add("info", 4); add("tint", 3);
  const corner = new Float32Array(max * 8), index = new Uint16Array(max * 6);
  for (let i = 0; i < max; i++) {
    corner.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8);
    index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
  }
  g.setAttribute("corner", new THREE.BufferAttribute(corner, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

/** Keys of the state that bend the light. */
const same = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  ["objective", "coarse", "fineTurns", "drawTube", "condenserIn", "condenserDrop", "iris", "irisOffset", "irisAzimuth", "cylinderIris", "mirror", "mirrorX", "mirrorY", "light"].every((k) => a[k] === b[k]);

/**
 * The way of the light: a glowing beam with single rays and dust in it, or red lines where the
 * model is a print. It shows the real state of mirror, irises, condenser and focus.
 */
export function Beam() {
  const film = useFilm();
  const { scene, invalidate } = useThree();
  const frame = useRef<THREE.Group>(null);
  const ink = useRef<THREE.Mesh>(null);
  const calm = useCalm();

  const kit = useMemo(() => {
    const data = new Uint16Array(STEPS * 4);
    const body = new THREE.DataTexture(data, STEPS, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    body.minFilter = body.magFilter = THREE.LinearFilter;
    const u = {
      ...film.uniforms,
      tNormal: { value: film.normals },
      tBody: { value: body },
      uRange: { value: new THREE.Vector2(0, 1) },
      uMiddle: { value: new THREE.Vector3() },
      uIn: { value: new THREE.Vector3(0, 0, 1) },
      uOut: { value: new THREE.Vector3(0, 1, 0) },
      uFacing: { value: new THREE.Vector3(0, 1, 0) },
      uWidth: { value: 15 },
      uIris: { value: 0 },
      uWalls: { value: new THREE.Vector4() },
      uWalls2: { value: new THREE.Vector2() },
      uSpec: { value: 0 },
      uEye: { value: new THREE.Vector3() },
      uTurn: { value: new THREE.Matrix3() },
      uToLocal: { value: new THREE.Matrix4() },
      uTan: { value: new THREE.Vector2() },
      uTime: { value: 0 },
      uFront: { value: 0 },
      uGlowTint: { value: GOLD.clone() },
      uSpecimen: { value: new THREE.Color(1, 1, 1) },
      uOpenCut: { value: 0 },
      uHalfWidth: { value: 1 },
      uBound: { value: 20 },
      uImage: { value: 176.5 },
    };
    const own = new THREE.Scene();
    own.matrixAutoUpdate = false;
    const additive = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    const volume = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
      new THREE.ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader: BEAM, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, defines: { STEPS: film.strong ? 26 : 14 } }),
    );
    volume.renderOrder = 0;
    const rayG = rayGeometry();
    const rays = new THREE.Mesh(rayG, new THREE.ShaderMaterial({ vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, uniforms: u, side: THREE.DoubleSide, ...additive }));
    rays.renderOrder = 1;
    const dust = new THREE.BufferGeometry();
    const seed = new Float32Array(MOTES * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
    for (let i = 0; i < seed.length; i++) seed[i] = Math.abs(seed[i]);
    dust.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    dust.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    const motes = new THREE.Points(dust, new THREE.ShaderMaterial({ vertexShader: MOTES_VERT, fragmentShader: MOTES_FRAG, uniforms: u, ...additive }));
    motes.renderOrder = 2;
    for (const m of [volume, rays, motes]) { m.frustumCulled = false; own.add(m); }
    const lit = new THREE.ShaderMaterial({ vertexShader: SOLID_CUT_VERT, fragmentShader: GLASS_LIT, uniforms: u, clipping: true, side: THREE.DoubleSide, ...additive });
    const print = new THREE.ShaderMaterial({ vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false, defines: { INK: "" } });
    return { u, data, body, own, volume, rays, motes, rayG, lit, print };
  }, [film]);

  const state = useRef({ on: 0, front: 0, last: null as Record<string, unknown> | null, path: null as LightPath | null });

  useEffect(() => {
    ink.current?.layers.set(LAYER.overprint);
    const { own, lit, u } = kit, turn = new THREE.Matrix4(), cut = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)];
    film.drawBeam = (eye) => {
      const { gl } = film, g = frame.current;
      if (!g) return;
      own.matrix.copy(g.matrixWorld);
      own.matrixWorldNeedsUpdate = true;
      turn.copy(g.matrixWorld).invert().multiply(eye.matrixWorld);
      u.uToLocal.value.copy(turn);
      u.uTurn.value.setFromMatrix4(turn);
      u.uEye.value.setFromMatrixPosition(turn);
      const t = Math.tan((eye.fov * Math.PI) / 360);
      u.uTan.value.set(t * eye.aspect, t);
      u.uOpenCut.value = film.section ? 1 : 0;
      eye.layers.set(LAYER.model);
      gl.render(own, eye);
      // Lenses and slide catch the light that passes through them.
      eye.layers.set(LAYER.beam);
      lit.clippingPlanes = film.section ? cut : null;
      scene.overrideMaterial = lit;
      gl.render(scene, eye);
      scene.overrideMaterial = null;
    };
    return () => {
      film.drawBeam = null;
      film.beam = 0;
      kit.body.dispose(); kit.rayG.dispose(); kit.lit.dispose(); kit.print.dispose();
      for (const m of [kit.volume, kit.motes, kit.rays]) { m.geometry.dispose(); m.material.dispose(); }
    };
  }, [film, kit, scene]);

  useFrame((_, dt) => {
    const s = useScope.getState(), a = state.current, { u } = kit, step = Math.min(dt, 0.05);
    const want = s.rays && s.explode < 0.1 && !s.photo ? 1 : 0;
    a.on = Math.abs(want - a.on) < 0.004 ? want : a.on + (want - a.on) * (1 - Math.exp(-step * 5));
    const printed = film.look === "engraving" || film.look === "photograph";
    film.beam = printed ? 0 : a.on;
    if (ink.current) ink.current.visible = printed && a.on > 0;
    if (a.on === 0) { a.front = 0; return; }

    if (!a.last || !same(a.last, s as unknown as Record<string, unknown>)) {
      a.last = { ...s };
      const p = (a.path = lightPath(s));
      tabulate(p, kit.data, u.uRange.value);
      kit.body.needsUpdate = true;
      lines(p, kit.rayG);
      u.uMiddle.value.set(0, p.mirror, 0);
      u.uIn.value.set(...p.inbound);
      u.uOut.value.set(...p.outbound);
      u.uFacing.value.set(...p.normal);
      u.uWidth.value = p.width;
      u.uIris.value = p.stations.iris[1];
      u.uSpec.value = p.stations.specimen[1];
      u.uImage.value = p.stations.image[1];
      u.uBound.value = Math.max(...p.levels.map((l) => Math.hypot(l.x, l.z) + l.r * 1.06));
      u.uWalls.value.set(p.walls.drum, p.walls.lens, p.walls.nose, p.walls.back);
      u.uWalls2.value.set(p.walls.ocular, p.walls.rim);
    }
    // The light sets out from the window and arrives, or waits at the station being explained.
    const path = a.path!, end = travelled(path, path.levels[path.levels.length - 1].y) + 20;
    const goal = s.station === null ? end : s.station === 0 ? WINDOW_DISTANCE * 0.72 : travelled(path, path.stations[STATIONS[s.station]][1]) + (s.station === 7 ? 60 : 7);
    if (calm) a.front = goal;
    else {
      const d = goal - a.front;
      a.front = Math.abs(d) < 0.3 ? goal : a.front + Math.sign(d) * Math.min(Math.abs(d), step * (90 + Math.abs(d) * 1.9));
      u.uTime.value += step;
    }
    u.uFront.value = a.front;
    u.uSpecimen.value.set(SPECIMENS[s.specimen].swatch).lerp(new THREE.Color(1, 1, 1), 0.45);
    u.uHalfWidth.value = printed ? 0.85 : 1;
    // Dust drifts and light flows for as long as it is on.
    if (!calm && film.seen) invalidate();
  });

  return (
    <group ref={frame}>
      <mesh ref={ink} geometry={kit.rayG} material={kit.print} frustumCulled={false} visible={false} raycast={() => null} />
    </group>
  );
}
