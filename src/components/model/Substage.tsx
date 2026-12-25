"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CONDENSER, DIM } from "@/lib/specs";
import { useScope } from "@/lib/store";
import { useFilm } from "../studio/Filmed";
import { at, block, gear, knurl, lathe, lens, merge, rack, rod, tube } from "./geom";
import { Decal, Inner, M, Part, useG, useMat } from "./Part";
import { MilledHead } from "./Stand";
import { degreeTexture } from "./textures";

/** Everything under the stage rides on one slide, so it all follows the condenser rack. */
export function useCondenserLift() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.y = CONDENSER.best - useScope.getState().condenserDrop;
  });
  return ref;
}

const damp = (a: number, b: number, dt: number, k = 8) => (Math.abs(a - b) < 1e-3 ? b : a + (b - a) * (1 - Math.exp(-dt * k)));

// ---------------------------------------------------------------------------
/** Iris of curved leaves pivoting on a ring, driven by the real opening. Open, they hide in the housing up to `outer`. */
function Iris({ open, radius, outer, leaves }: { open: () => number; radius: number; outer: number; leaves: number }) {
  const group = useRef<THREE.Group>(null);
  const mat = useMat("darkSteel");
  const pivot = (radius + outer) / 2;
  const leaf = useMemo(() => {
    const s = new THREE.Shape();
    // Any longer and the free ends would swing out through the housing.
    const span = Math.PI * 0.84;
    s.absarc(0, 0, outer, 0, span, false);
    s.absarc(0, 0, radius, span, 0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 26 });
    g.translate(-pivot, 0, 0); // pivot at the start of the arc
    g.rotateX(-Math.PI / 2);
    return g;
  }, [pivot, radius, outer]);
  useFrame(() => {
    const a = Math.max(0.04, Math.min(1, open()));
    const phi = 2 * Math.asin(Math.min(1, (radius * (1 - a)) / (2 * pivot)));
    group.current?.children.forEach((c) => { c.children[0].rotation.y = phi; });
  });
  return (
    <group ref={group}>
      {Array.from({ length: leaves }, (_, i) => (
        <group key={i} rotation={[0, (i / leaves) * Math.PI * 2, 0]}>
          <mesh geometry={leaf} material={mat} position={[pivot, i * 0.04, 0]} />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
export function CylinderIris() {
  const lever = useRef<THREE.Group>(null);
  useFrame(() => {
    if (lever.current) lever.current.rotation.y = 0.34 - (1 - useScope.getState().cylinderIris) * 0.9;
  });
  const sleeve = useG(() => tube(19.4, 17.6, -25, -9.6, 72));
  const housing = useG(() => merge(tube(19.4, 17.2, -12.2, -9.6), tube(19.4, 16.6, -15.4, -14.6)));
  const bar = useG(() => at(block(3.4, 1.7, 27, 0.25), 0, -28, -31, -0.2));
  const link = useG(() => at(block(3.4, 9, 1.6, 0.25), 0, -21, -19.4));
  return (
    <Part id="cylIris">
      <M g={sleeve} m="enamel" />
      <M g={housing} m="enamel" />
      <group position={[0, -13.6, 0]}><Iris open={() => useScope.getState().cylinderIris} radius={16} outer={18.9} leaves={20} /></group>
      <group ref={lever}>
        <M g={bar} m="nickel" />
        <M g={link} m="nickel" />
      </group>
    </Part>
  );
}

export function Condenser() {
  const lift = useCondenserLift();
  const swing = useRef<THREE.Group>(null);
  const a = useRef(0);
  useFrame((_, dt) => {
    const s = useScope.getState();
    a.current = damp(a.current, s.condenserIn ? 0 : 1, dt, 5);
    if (swing.current) swing.current.rotation.y = -a.current * 1.75;
  });
  const mount = useG(() => lathe([[14, -36], [15.2, -36], [15.2, -14], [14.6, -11], [9.6, -1.6], [8.4, -1.1], [8.1, -1.4], [8.1, -3], [13.4, -12.4], [14, -14], [14, -36]], 72));
  const flange = useG(() => tube(16.6, 14, -36.8, -34.6));
  // Two-lens Abbe condenser, aperture 1.20: near-hemispherical front lens over a large biconvex one.
  const upper = useG(() => {
    const p: [number, number][] = [[0, -0.95], [8, -0.95]];
    for (let i = 0; i <= 14; i++) {
      const t = (i / 14) * (Math.PI / 2);
      p.push([8 * Math.cos(t), -2.2 - 8.6 * Math.sin(t)]);
    }
    return lathe(p.reverse(), 56, 40);
  });
  const lower = useG(() => lens(13.8, 1.8, 3, 2.6, -17.4));
  return (
    <group ref={lift}>
      <Part id="condenser">
        <group position={[-24, 0, 17]}>
          <group ref={swing}>
            <group position={[24, 0, -17]}>
              <M g={mount} m="blackRim" />
              <M g={flange} m="enamel" />
              <Inner v={[0, 12, 0]}><M g={upper} m="glass" /></Inner>
              <Inner v={[0, -26, 0]}><M g={lower} m="glass" /></Inner>
            </group>
          </group>
        </group>
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------------------
export function IrisCarrier() {
  const lift = useCondenserLift();
  const ring = useRef<THREE.Group>(null);
  const shift = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Group>(null);
  const pinion = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = useScope.getState();
    if (ring.current) ring.current.rotation.y = (s.irisAzimuth * Math.PI) / 180;
    if (shift.current) shift.current.position.z = -s.irisOffset * 11;
    if (pinion.current) pinion.current.rotation.x = s.irisOffset * 5;
    if (ball.current) ball.current.rotation.y = 0.55 - (1 - s.iris) * 1.5;
  });
  const bevel = useG(() => lathe([[16.4, -41.4], [23.2, -41.4], [23.2, -40], [20.8, -37.4], [16.4, -37.4], [16.4, -41.4]], 96));
  const drum = useG(() => lathe([[17.6, -58], [20, -61.6], [21.6, -60], [22.4, -56], [22.6, -51.6], [22.2, -51.2], [22.6, -50.8], [22.6, -42.2], [22, -41.6], [17.6, -41.6], [17.6, -58]], 96));
  const filterRing = useG(() => tube(17.8, 15.8, -57.6, -56.4));
  const marks = useMemo(() => degreeTexture(), []);
  const marksG = useG(() => new THREE.CylinderGeometry(20.9, 23.3, 2.6, 64, 1, true, Math.PI - 0.9, 1.8).translate(0, -38.7, 0));
  const ballG = useG(() => merge(at(new THREE.SphereGeometry(2.4, 24, 16), 0, 0, -25.8), at(rod(1, 20.5, 25, 0.1), 0, 0, 0, -Math.PI / 2)));
  const release = useG(() =>
    merge(at(new THREE.SphereGeometry(2.3, 24, 16), 0, -35.2, -24.6), at(block(9, 2.6, 1, 0.2), 3.4, -34.6, -22.6), at(rod(0.9, 19, 24, 0.1), 0, -35.2, 0, -Math.PI / 2)),
  );
  // Side rack: the knob's shaft runs left-right, the rack front-back.
  const bracket = useG(() => merge(at(block(20, 4, 27, 0.5), 31, -52.4, 0), at(block(6, 9, 24, 0.5), 23, -50, 0)));
  const rackBar = useG(() => at(merge(rack(-12.5, 12.5, 5, 1.5, 1, 2.2, 0)), 31, -50.4, 0, -Math.PI / 2));
  const cheekN = useG(() => at(block(1, 11, 25, 0.3), 41.4, -50.6, 0));
  const cheekB = useG(() => at(block(1.4, 14, 11, 0.3), 43, -49, 1));
  const shaft = useG(() => at(merge(rod(2.3, -13, 0, 0.2), rod(3.2, 0, 3.4, 0.6), rod(2, 3, 13, 0.2), lathe([[0, 12.6], [2, 12.6], [3.4, 15.6], [5, 17], [0, 17]]), at(gear(3.5, 15, 7, 0.8), 0, -12, 0, 0, 0, Math.PI / 2)), 44, -46.4, 0, 0, 0, -Math.PI / 2));
  const knob = useG(() => at(merge(knurl(5.9, 17, 25, 52, 0.3)), 44, -46.4, 0, 0, 0, -Math.PI / 2));
  const knobCap = useG(() => at(merge(lathe([[0, 24.9], [5.1, 24.9], [4.4, 25.7], [0, 26]])), 44, -46.4, 0, 0, 0, -Math.PI / 2));
  const knobSlot = useG(() => at(new THREE.BoxGeometry(0.3, 6, 0.9), 70, -46.4, 0, 0.7));
  return (
    <group ref={lift}>
      <Part id="irisCarrier">
        <M g={bevel} m="enamel" />
        <Decal g={marksG} map={marks} />
        <M g={release} m="nickel" />
        <group ref={ring}>
          <group ref={shift}>
            <M g={drum} m="enamel" />
            <M g={filterRing} m="enamel" />
            <group position={[0, -43.2, 0]}><Iris open={() => useScope.getState().iris} radius={15.6} outer={21.6} leaves={14} /></group>
            <group ref={ball} position={[0, -47.6, 0]}><M g={ballG} m="nickel" /></group>
            <M g={rackBar} m="brassDark" />
          </group>
          <M g={bracket} m="enamel" />
          <M g={cheekN} m="nickel" />
          <M g={cheekB} m="brass" />
          <group position={[0, -46.4, 0]}>
            <group ref={pinion}>
              <group position={[0, 46.4, 0]}>
                <M g={shaft} m="brass" />
                <M g={knob} m="brassDark" />
                <M g={knobCap} m="brass" />
                <M g={knobSlot} m="dark" />
              </group>
            </group>
          </group>
        </group>
      </Part>
    </group>
  );
}

// ---------------------------------------------------------------------------
export function SubstageSlide() {
  const lift = useCondenserLift();
  const spin = useRef<THREE.Group>(null);
  useFrame(() => {
    if (spin.current) spin.current.rotation.x = -useScope.getState().condenserDrop / 4.2;
  });
  const { x, y, z, r } = DIM.condenserKnob;
  const bar = useG(() => at(block(13, 79, 6.6, 0.4), 0, -66.4, 36.6));
  const rackG = useG(() => at(rack(-97, -34, 5.4, 1.8, 1.1, 1.4), 0, 0, 40.2));
  const armG = useG(() =>
    merge(
      tube(22.8, 16.8, -36.6, -29.4, 72),
      at(block(15, 7, 17, 0.5), 0, -33, 28),
    ),
  );
  const shaft = useG(() => merge(at(rod(2.4, 0, 27, 0.2), 6, 0, 0, 0, 0, Math.PI / 2), at(gear(4.2, 14, 6, 1), 0, 0, 0)));
  const sleeve = useG(() => at(tube(4.9, 2.6, 0, 10.4), -10, 0, 0, 0, 0, Math.PI / 2));
  return (
    <>
      <group ref={lift}>
        <Part id="substage">
          <M g={bar} m="enamel" />
          <M g={rackG} m="brassDark" />
          <M g={armG} m="enamel" />
        </Part>
      </group>
      <Part id="substage" secondary>
        <group position={[0, y, z - 3]}>
          <group ref={spin}>
            <M g={shaft} m="steel" />
            <Inner v={[-28, 0, 0]} early>
              <group position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><MilledHead r={r} thick={7} /></group>
            </Inner>
          </group>
          <M g={sleeve} m="brass" />
        </group>
      </Part>
    </>
  );
}

// ---------------------------------------------------------------------------
export function Mirror() {
  const lift = useCondenserLift();
  const fork = useRef<THREE.Group>(null);
  const disc = useRef<THREE.Group>(null);
  const film = useFilm();
  useEffect(() => {
    film.mirror = disc.current;
    return () => { film.mirror = null; };
  }, [film]);
  const cur = useRef({ x: 0, y: 0, flip: 0 });
  useFrame((_, dt) => {
    const s = useScope.getState();
    const c = cur.current;
    c.x = damp(c.x, s.mirrorX, dt, 14);
    c.y = damp(c.y, s.mirrorY, dt, 14);
    c.flip = damp(c.flip, s.mirror === "concave" ? Math.PI : 0, dt, 6);
    // About 40° sends light from slightly above the horizon up the axis.
    if (disc.current) disc.current.rotation.x = ((-40 + c.x) * Math.PI) / 180 + c.flip;
    if (fork.current) fork.current.rotation.z = (c.y * Math.PI) / 180;
  });
  const R = DIM.mirror.r;
  const frame = useG(() => lathe([[R - 2, -3.2], [R - 0.6, -3.8], [R, -3.2], [R - 0.5, -0.6], [R - 0.5, 0.6], [R, 3.2], [R - 0.6, 3.8], [R - 2, 3.2], [R - 2, -3.2]], 96));
  const flat = useG(() => rod(R - 1.9, 0.4, 2.7, 0.1, 80));
  const hollow = useG(() => {
    const p: [number, number][] = [[0, 0.2]];
    p.push([R - 1.9, 0.2], [R - 1.9, -2.9]);
    for (let i = 12; i >= 0; i--) p.push([((R - 1.9) * i) / 12, -2.9 + 2 * (1 - (i / 12) ** 2)]);
    return lathe(p.reverse(), 80, 40);
  });
  const forkG = useG(() => {
    // Horizontal half ring from pivot to pivot, passing behind the mirror.
    const s = new THREE.Shape();
    s.absarc(0, 0, R + 4.4, 0, Math.PI, false);
    s.absarc(0, 0, R + 2.2, Math.PI, 0, true);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 48 });
    g.translate(0, 0, -3);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const stalk = useG(() => at(rod(3.2, 27.5, 34, 0.4), 0, 0, 0, Math.PI / 2));
  const pivots = useG(() => merge(at(rod(2.2, R - 0.4, R + 5.6, 0.5), 0, 0, 0, 0, 0, -Math.PI / 2), at(rod(2.2, R - 0.4, R + 5.6, 0.5), 0, 0, 0, 0, 0, Math.PI / 2)));
  return (
    <group ref={lift}>
      <Part id="mirror">
        <group position={[0, DIM.mirror.y, 0]} ref={fork}>
          <M g={forkG} m="enamel" />
          <M g={stalk} m="steel" />
          <M g={pivots} m="steel" />
          <group ref={disc}>
            <M g={frame} m="blackRim" />
            <M g={flat} m="mirror" />
            <M g={hollow} m="mirror" />
          </group>
        </group>
      </Part>
    </group>
  );
}
