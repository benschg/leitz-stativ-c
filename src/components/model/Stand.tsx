"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { fineOffset } from "@/lib/optics";
import { DIM, FOCUS } from "@/lib/specs";
import { useScope } from "@/lib/store";
import {
  at, block, creased, gear, heartCam, helix, knurl, lathe, merge, offsetLine, plate, profileX, rack, rod, smoothLine, spine, sweep, tube,
  type P2,
} from "./geom";
import { footGeometry } from "./foot";
import { Decal, Inner, M, Part, useG } from "./Part";
import { drumTexture, engravingTexture, scaleTexture } from "./textures";

/** Dished milled head with its screw, axis along +y, outer face at y = 0. */
export function headGeometry(r: number, thick: number) {
  const k = r / 19.4;
  const body = lathe([
    [0, -15 * k], [3.6 * k, -15 * k], [4.6 * k, -13 * k], [7 * k, -10.5 * k], [10.5 * k, -8.6 * k], [r - 1.6, -thick + 0.6],
    [r - 1.6, -0.2], [r - 2.6, 0], [r - 3.6, -1.1 * k], [13.4 * k, -3.4 * k], [10.6 * k, -4.1 * k], [8.6 * k, -3.1 * k],
    [7.3 * k, -1.7 * k], [5.9 * k, -1.3 * k], [5.5 * k, -1.3 * k], [5.3 * k, -0.4 * k], [4.8 * k, 0], [0, 0],
  ], 72, 40);
  const half = (thick - 0.7) / 2;
  const teeth = Math.round(r * 6.2);
  return {
    body,
    rim: merge(knurl(r, -half, 0, teeth, 0.3, r - 1.7), knurl(r, -thick, -thick + half, teeth, 0.3, r - 1.7), tube(r - 0.8, r - 1.7, -thick + half - 0.05, -half + 0.05)),
    screw: lathe([[0, 0.02], [4.7 * k, 0.02], [5.2 * k, -0.4 * k], [0, -0.4 * k]], 40),
    slot: at(new THREE.BoxGeometry(9.2 * k, 0.5, 1 * k), 0, -0.02, 0, 0, 0.5, 0),
  };
}

export function MilledHead({ r, thick, dark }: { r: number; thick: number; /** Worn, unpolished finish. */ dark?: boolean }) {
  const g = useMemo(() => headGeometry(r, thick), [r, thick]);
  return (
    <>
      <M g={g.body} m={dark ? "patina" : "brass"} />
      <M g={g.rim} m="patina" />
      {dark && <M g={g.screw} m="brass" />}
      <M g={g.slot} m="dark" />
    </>
  );
}

// ---------------------------------------------------------------------------
export function Foot() {
  const body = useG(footGeometry);
  const saddle = useG(() => merge(at(block(25, 12, 26, 1.6), 0, -48, 73)));
  const saddlePlate = useG(() => at(block(25.4, 9, 1, 0.3), 0, -47.5, 86.3, -0.12));
  return (
    <Part id="foot">
      <M g={body} m="enamel" />
      <M g={saddle} m="enamel" />
      <M g={saddlePlate} m="steel" />
    </Part>
  );
}

// ---------------------------------------------------------------------------
export function Hinge() {
  const { y, z } = DIM.hinge;
  const drum = useG(() => at(rod(14.6, -13.4, 13.4, 0.8), 0, y, z, 0, 0, Math.PI / 2));
  const cap = useG(() =>
    at(lathe([[0, 0], [12.8, 0], [12.8, 2.6], [12.1, 3.4], [2.6, 3.4], [2.6, 3.9], [0, 3.9]]), -13.4, y, z, 0, 0, Math.PI / 2),
  );
  const capHoles = useG(() =>
    merge(...[1, -1].map((s) => at(new THREE.CylinderGeometry(1.35, 1.35, 0.5, 20), -16.75, y + s * 6.3, z - s * 4.6, 0, 0, Math.PI / 2))),
  );
  const pin = useG(() => at(rod(2.5, 0, 0.7, 0.4), -16.7, y, z, 0, 0, Math.PI / 2));
  const ring = useG(() => at(tube(12.8, 7.5, 0, 4.4), 13.5, y, z, 0, 0, -Math.PI / 2));
  const boss = useG(() =>
    at(lathe([[0, 0], [7.6, 0], [7.6, 9.5], [8, 11], [8, 16], [7, 18], [4.4, 19.2], [0, 19.6]]), 14, y, z, 0, 0, -Math.PI / 2),
  );
  const lever = useG(() =>
    at(lathe([[0, 6], [4.2, 6], [4.2, 14], [3.6, 14.6], [3.3, 15], [3.3, 38], [4, 47], [3.8, 47.8], [0, 47.8]]), 26, y, z, Math.PI / 2 - 0.1),
  );
  return (
    <Part id="hinge">
      <M g={drum} m="enamel" />
      <Inner v={[-26, 0, 0]} early>
        <M g={cap} m="brass" />
        <M g={capHoles} m="dark" />
        <M g={pin} m="steel" />
      </Inner>
      <Inner v={[14, 0, 0]} early>
        <M g={ring} m="brass" />
      </Inner>
      <Inner v={[30, 0, 0]} early>
        <M g={boss} m="nickel" />
        <M g={lever} m="nickel" />
      </Inner>
    </Part>
  );
}

// ---------------------------------------------------------------------------
/** Outline taken point by point from Leitz's section drawing (Fig. 2, 1910), as [z, y]. */
const LIMB_OUTER: P2[] = [
  [48.6, 134.7], [48.8, 122.9], [49.1, 112.3], [51.2, 103.1], [54.6, 95.2], [60.7, 87.2], [69.1, 79.6], [77.1, 72.7], [85.5, 65.3],
  [92.9, 56.9], [98.7, 47.4], [102.7, 37.9], [105, 27.9], [105.8, 20], [105, 10.7], [102.9, 1.5], [99.2, -7.5], [93.7, -15.4], [87.5, -23],
];
const LIMB_INNER: P2[] = [
  [50.7, 52.7], [58.1, 51.6], [65.2, 49], [71.8, 44.2], [77.1, 37.9], [80.5, 30], [82.1, 21.3], [81.3, 12.6], [78.6, 5.4], [74.4, -0.6],
  [68.6, -4.9], [59.9, -8.5],
];
const LIMB_FOOT: P2[] = [[59.9, -8.8], [34, -8.8], [34, -17.6], [50.5, -17.6], [50.5, -62], [59, -62], [60, -34], [64, -20], [74, -15.4]];

/** How far the rounded back stands out beyond the flat cheeks. */
const SPINE = 9;

export function Limb() {
  const outer = useMemo(() => smoothLine(LIMB_OUTER, 5), []);
  const arris = useMemo(() => offsetLine(outer, SPINE), [outer]);
  const inner = useMemo(() => smoothLine(LIMB_INNER, 5), []);
  const back = useG(() => spine(outer, 13, SPINE));
  const web = useMemo(() => [...arris, ...[...LIMB_FOOT].reverse().slice(0, -1), ...[...inner].reverse()] as P2[], [arris, inner]);
  const cheeks = useG(() => {
    const outline = [...web, [30.4, 52.7], [30.4, 134.7]] as P2[];
    // The housing for the fine adjustment stands slightly proud of the web.
    const housing = [...arris.filter(([z, y]) => z <= 56.8 && y > 60), [56.8, 51.8], [50.7, 52.7], [30.4, 52.7], [30.4, 134.7]] as P2[];
    return creased(merge(
      ...[-1, 1].flatMap((s) => [at(profileX(outline, 5, 0.5, 2), s * 9.7, 0, 0), at(profileX(housing, 4.8, 0.5, 2), s * 10.6, 0, 0)]),
    ));
  });
  const core = useG(() =>
    creased(profileX([...web, [30.4, 52.7], [30.4, 57.5], [54.4, 57.5], [54.4, 97], [arris[0][0], 97], [arris[0][0], 134.7]] as P2[], 14.6, 0.02, 1)),
  );
  // Handling has worn the enamel off the edges, leaving a thin line of bare metal.
  const worn = useG(() => {
    const line = (p: P2[], x: number) => sweep(p.filter((_, i) => i % 3 === 0).map(([z, y]) => [x, y, z] as [number, number, number]), 0.2, 160, 5);
    return merge(...[-1, 1].flatMap((s) => [line(arris, s * 12.95), line(offsetLine(inner, 0.35), s * 12)]));
  });
  const topPlate = useG(() => {
    const arc = Array.from({ length: 17 }, (_, i) => -68 + i * 8.5).map((d) => {
      const a = (d * Math.PI) / 180, m = (68 * Math.PI) / 180;
      return [(12.8 * Math.sin(a)) / Math.sin(m), 48.4 - (SPINE * (1 - Math.cos(a))) / (1 - Math.cos(m))] as P2;
    });
    return plate([[12.8, 30.6], ...arc.reverse(), [-12.8, 30.6]], 135.6, 0.9, 0.2);
  });
  const topScrews = useG(() => merge(...[[-6, 43], [6, 43], [0, 34.5]].map(([x, z]) => at(new THREE.CylinderGeometry(1.7, 1.7, 0.4, 20), x, 135.7, z))));
  const bearing = useG(() =>
    merge(...[-1, 1].map((s) => at(plate([[-1.6, -7.5], [1.6, -7.5], [1.6, 7.5], [-1.6, 7.5]], 0, 21, 0.4), s * 14, DIM.fine.y + 10.5, 45.5))),
  );
  const bearingScrews = useG(() =>
    merge(...[-1, 1].flatMap((s) => [8, -8].map((d) => at(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 18), s * 15.8, DIM.fine.y + d, 45.5, 0, 0, Math.PI / 2)))),
  );
  const guide = useG(() => merge(at(block(22, 71, 8.6, 0.6), 0, -52.5, 45.4)));
  return (
    <Part id="limb">
      <M g={cheeks} m="enamel" />
      <M g={core} m="enamel" />
      <M g={back} m="enamel" />
      <M g={worn} m="patina" />
      <M g={guide} m="enamel" />
      <M g={topPlate} m="steel" />
      <M g={topScrews} m="dark" />
      <M g={bearing} m="brass" />
      <M g={bearingScrews} m="dark" />
    </Part>
  );
}

// ---------------------------------------------------------------------------
const WHEEL_Y = DIM.fine.y + 11.4;
const CAM_MIN = 3.6;
const ROLLER = 2.7;

/** Worm, wheel, heart-shaped cam and roller, after Fig. 17 of the 1910 manual. */
export function FineDrive() {
  const wheelRef = useRef<THREE.Group>(null);
  const spindle = useRef<THREE.Group>(null);
  const roller = useRef<THREE.Group>(null);
  const spring = useRef<THREE.Group>(null);
  useFrame(() => {
    const t = useScope.getState().fineTurns;
    const half = FOCUS.fineRange / FOCUS.finePerTurn;
    if (wheelRef.current) wheelRef.current.rotation.z = Math.PI / 2 - (Math.PI * t) / half;
    if (spindle.current) spindle.current.rotation.x = t * Math.PI * 2;
    const y = fineOffset(t);
    if (roller.current) roller.current.position.y = y;
    if (spring.current) spring.current.scale.y = 1 - (y + 1.5) / 24;
  });
  const y = DIM.fine.y;
  const worm = useG(() => merge(helix(2.6, 0.75, 11, 6), at(rod(2.4, -6, 6, 0.2), 0, 0, 0, 0, 0, Math.PI / 2)));
  const shaft = useG(() => at(rod(1.7, -14, 14, 0.2), 0, 0, 0, 0, 0, Math.PI / 2));
  const preload = useG(() => at(helix(2.7, 0.35, 6, 5), 9.4, 0, 0));
  const wheel = useG(() => at(gear(8.7, 30, 4.4, 1, 1.5), 0, 0, 3.4, 0, -Math.PI / 2, 0));
  const cam = useG(() => at(heartCam(CAM_MIN, FOCUS.fineRange, 2.6, 1.5), 0, 0, -0.6, 0, -Math.PI / 2, 0));
  const axle = useG(() => at(rod(1.45, -4, 9, 0.2), 0, 0, 0, Math.PI / 2, 0, 0));
  const rollerG = useG(() => at(tube(ROLLER, 0.9, -1.2, 1.2), 0, 0, 0, Math.PI / 2, 0, 0));
  const rollerPin = useG(() => at(rod(0.9, -4.5, 2, 0.1), 0, 0, 0, Math.PI / 2, 0, 0));
  const yoke = useG(() => merge(at(block(9, 15, 3, 0.4), 0, 6.5, -3.6)));
  // Origin at its upper seat, so the rising roller squeezes it from below.
  const springG = useG(() => at(helix(2.7, 0.42, 21, 9), 0, -10.5, 0, 0, 0, Math.PI / 2));
  const rollerY = WHEEL_Y + CAM_MIN + FOCUS.fineRange / 2 + ROLLER;
  return (
    <Part id="fineDrive">
      <group position={[0, y, 45]}>
        <group ref={spindle}>
          <M g={worm} m="steel" />
          <M g={shaft} m="steel" />
        </group>
        <M g={preload} m="nickel" />
      </group>
      <Inner v={[0, 15, 0]}>
        <group position={[0, WHEEL_Y, 45]} ref={wheelRef}>
          <M g={wheel} m="brass" />
          <M g={axle} m="steel" />
          <Inner v={[0, 0, -14]}>
            <M g={cam} m="nickel" />
          </Inner>
        </group>
      </Inner>
      <Inner v={[0, 30, -14]}>
        <group ref={roller}>
          <group position={[0, rollerY, 44.4]}>
            <M g={rollerG} m="chrome" />
            <M g={rollerPin} m="steel" />
            <M g={yoke} m="nickel" />
          </group>
        </group>
      </Inner>
      <Inner v={[0, 40, -14]}>
        <group ref={spring} position={[0, 128.5, 40]}>
          <M g={springG} m="steel" />
        </group>
      </Inner>
    </Part>
  );
}

export function FineKnobs() {
  const l = useRef<THREE.Group>(null);
  const r = useRef<THREE.Group>(null);
  useFrame(() => {
    const a = useScope.getState().fineTurns * Math.PI * 2;
    if (l.current) l.current.rotation.x = a;
    if (r.current) r.current.rotation.x = a;
  });
  const { x, r: R } = DIM.fine;
  const shaft = useG(() => at(rod(3, 0, 16, 0.2), 16, 0, 0, 0, 0, -Math.PI / 2));
  const collar = useG(() => at(rod(4.8, 0, 3.5, 0.5), 15.6, 0, 0, 0, 0, -Math.PI / 2));
  const drum = useG(() => at(tube(9.3, 6.8, 0, 5.4), 20, 0, 0, 0, 0, -Math.PI / 2));
  const drumBack = useG(() => at(rod(6.9, 0, 4.4, 0.2), 20.4, 0, 0, 0, 0, -Math.PI / 2));
  const drumFace = useG(() => {
    const g = new THREE.CylinderGeometry(9.33, 9.33, 5.2, 72, 1, true);
    return at(g, 22.7, 0, 0, 0, 0, -Math.PI / 2);
  });
  const tex = useMemo(() => drumTexture(), []);
  return (
    <Part id="fineKnobs">
      <group position={[0, DIM.fine.y, 45]}>
        <Inner v={[-30, 0, 0]} early>
          <group ref={l}>
            <group position={[-x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><MilledHead r={R} thick={5.8} dark /></group>
            <group rotation={[0, Math.PI, 0]}><M g={shaft} m="patina" /><M g={collar} m="patina" /></group>
          </group>
        </Inner>
        <Inner v={[30, 0, 0]} early>
          <group ref={r}>
            <group position={[x, 0, 0]} rotation={[0, 0, -Math.PI / 2]}><MilledHead r={R} thick={5.8} dark /></group>
            <M g={shaft} m="patina" />
            <M g={drum} m="nickel" />
            <M g={drumBack} m="nickel" />
            <Decal g={drumFace} map={tex} />
          </group>
        </Inner>
      </group>
    </Part>
  );
}

// ---------------------------------------------------------------------------
export function Carriage() {
  const body = useG(() =>
    merge(
      at(block(3.8, 75, 15.6, 0.5), 9.3, 94, 22.6),
      at(block(3.8, 75, 15.6, 0.5), -9.3, 94, 22.6),
      at(block(15.4, 75, 3.4, 0.2), 0, 94, 28.7),
    ),
  );
  const marks = useG(() => merge(...[84, 81, 87].map((y, i) => at(new THREE.BoxGeometry(0.12, 0.22, i ? 2.2 : 3.2), -11.22, y, 28.4))));
  return (
    <Part id="carriage">
      <M g={body} m="brassMatt" />
      <M g={marks} m="dark" />
    </Part>
  );
}

export function Coarse() {
  const spin = useRef<THREE.Group>(null);
  useFrame(() => {
    if (spin.current) spin.current.rotation.x = (useScope.getState().coarse / FOCUS.coarsePerTurn) * Math.PI * 2;
  });
  const { x, y, z, r } = DIM.coarse;
  const pinion = useG(() => merge(at(gear(3.6, 11, 12, 1), 0, 0, 0), at(rod(2.2, -22, 22, 0.2), 0, 0, 0, 0, 0, Math.PI / 2)));
  const sleeve = useG(() => at(tube(3.7, 2.3, 0, 6.5), 11, 0, 0, 0, 0, -Math.PI / 2));
  return (
    <Part id="coarse">
      <group position={[0, y, z]}>
        <group ref={spin}>
          <M g={pinion} m="steel" />
          <Inner v={[-30, 0, 0]} early>
            <group position={[-x, 0, 0]} rotation={[0, 0, Math.PI / 2]}><MilledHead r={r} thick={8.2} /></group>
          </Inner>
          <Inner v={[30, 0, 0]} early>
            <group position={[x, 0, 0]} rotation={[0, 0, -Math.PI / 2]}><MilledHead r={r} thick={8.2} /></group>
          </Inner>
        </group>
        <M g={sleeve} m="brass" />
        <group rotation={[0, Math.PI, 0]}><M g={sleeve} m="brass" /></group>
      </group>
    </Part>
  );
}

// ---------------------------------------------------------------------------
export function BodyTube() {
  const { r, bottom, top } = DIM.tube;
  const shell = useG(() => tube(r, r - 1.2, bottom, top, 96));
  // Blackened inside against stray light, like all the tubes.
  const lining = useG(() => tube(r - 1.2, r - 1.32, bottom + 4, top - 0.2, 96));
  const foot = useG(() => tube(r - 0.4, r - 2.6, bottom - 1.4, bottom + 4, 72));
  const ring = useG(() =>
    merge(
      knurl(17.5, top + 0.3, top + 5, 128, 0.3, 13.1),
      lathe([[13.1, top], [15.4, top], [15.4, top + 0.6], [16.6, top + 5], [15, top + 7.2], [14.5, top + 9], [13.1, top + 9], [13.1, top]]),
    ),
  );
  const bar = useG(() => at(block(12, 94, 6.8, 0.4), 0, 108.5, 17.4));
  const rackG = useG(() => at(rack(62, 150, 6.4), 0, 0, 21));
  const lug = useG(() => at(block(9, 8, 2, 0.4), 0, 151, 22));
  const lugScrew = useG(() => at(new THREE.CylinderGeometry(2.1, 2.1, 0.5, 20), 0, 151.4, 23.1, Math.PI / 2));
  const text = useMemo(() => engravingTexture(), []);
  const textG = useG(() => new THREE.CylinderGeometry(r + 0.05, r + 0.05, 30, 40, 1, true, Math.PI - 0.95, 1.9).translate(0, 122, 0));
  return (
    <Part id="bodyTube">
      <M g={shell} m="brass" />
      <M g={lining} m="lining" />
      <M g={foot} m="brassDark" />
      <M g={ring} m="copper" />
      <M g={bar} m="nickel" />
      <M g={rackG} m="brassDark" />
      <M g={lug} m="brass" />
      <M g={lugScrew} m="dark" />
      <Decal g={textG} map={text} />
    </Part>
  );
}

export function DrawTube() {
  const slide = useRef<THREE.Group>(null);
  useFrame(() => {
    if (slide.current) slide.current.position.y = useScope.getState().drawTube - 136;
  });
  const inner = useG(() => tube(12.7, 11.8, 99, 171, 72));
  const lining = useG(() => tube(11.8, 11.68, 100, 170.8, 72));
  const baffle = useG(() => tube(12.4, 5.2, 99, 100));
  const sleeve = useG(() => merge(tube(13.3, 11.9, 170.5, 192.8, 72), tube(13.6, 13, 171, 172)));
  const ring = useG(() => knurl(16.3, 166.3, 171.3, 120, 0.3, 11.9));
  const tex = useMemo(() => scaleTexture(), []);
  // Marks 130 … 190; mark v lies (v - 107.3) mm below the eyepiece rim.
  const scaleG = useG(() => new THREE.CylinderGeometry(12.74, 12.74, 60, 24, 1, true, Math.PI - 0.42, 0.84).translate(0, 195.3 - 22.7 - 30, 0));
  return (
    <Part id="drawTube">
      <group ref={slide}>
        <M g={inner} m="nickel" />
        <M g={lining} m="lining" />
        <M g={baffle} m="dark" />
        <M g={sleeve} m="brassPale" />
        <M g={ring} m="patina" />
        <Decal g={scaleG} map={tex} />
      </group>
    </Part>
  );
}
