"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { PartId } from "@/lib/parts";
import { COVER_GLASS, DIM, OBJECTIVES, SLIDE, type ObjectiveId } from "@/lib/specs";
import { useScope } from "@/lib/store";
import { at, block, knurl, lathe, lens, merge, rod, smin, surfaceNets, tube, type SDF } from "./geom";
import { Decal, Inner, M, Part, useG, type MatName } from "./Part";
import { barrelTexture } from "./textures";

// ---------------------------------------------------------------------------
export function Eyepiece() {
  const lift = useRef<THREE.Group>(null);
  useFrame(() => {
    if (lift.current) lift.current.position.y = useScope.getState().drawTube - 136;
  });
  const cap = useG(() =>
    merge(
      knurl(14.1, 192.9, 195, 110, 0.25, 11.4, 0.3),
      lathe([[6, 194], [6, 195.3], [12.6, 195.3], [13.4, 194.9], [13.4, 193.2], [11.4, 193.2], [11.4, 191], [10.8, 191], [10.8, 193.4], [7, 193.4], [6, 194]]),
    ),
  );
  const body = useG(() => tube(11.6, 10.9, 160.5, 191.5));
  const lining = useG(() => tube(10.9, 10.78, 160.6, 190.8));
  const stop = useG(() => tube(10.9, 8.2, 176, 177));
  const eyeLens = useG(() => lens(6.4, 1.6, 0.1, 1.9, 192.6));
  const fieldLens = useG(() => lens(10.7, 2, 0.1, 2.6, 164.5));
  return (
    <Part id="eyepiece">
      <group ref={lift}>
        <Inner v={[0, 16, 0]}><M g={cap} m="blackRim" /></Inner>
        <Inner v={[0, 9, 0]}><M g={eyeLens} m="glass" /></Inner>
        <M g={body} m="brassDark" />
        <M g={lining} m="lining" />
        <M g={stop} m="dark" />
        <Inner v={[0, -14, 0]}><M g={fieldLens} m="glass" /></Inner>
      </group>
    </Part>
  );
}

// ---------------------------------------------------------------------------
const { alpha, pivotY, pivotZ } = DIM.nose;
/** Distance of each objective's shoulder from the pivot axis. */
const SLOT_R = 17.4;
const COLLAR = 6;

/** Black dished cover. Its cone angle equals the pivot tilt, so it lies flat over the active lens. */
function dishGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const S = 96, RINGS = 26, r0 = 4, r1 = 29.4, slope = Math.tan(alpha), T = 1;
  const p = (r: number, a: number, top: boolean) => [r * Math.sin(a), slope * r - 0.9 + (top ? T : 0), r * Math.cos(a)];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < S; j++) {
      const ra = r0 + ((r1 - r0) * i) / RINGS, rb = r0 + ((r1 - r0) * (i + 1)) / RINGS;
      const a0 = (j / S) * Math.PI * 2, a1 = ((j + 1) / S) * Math.PI * 2;
      const rm = (ra + rb) / 2, am = (a0 + a1) / 2;
      if (Math.hypot(rm * Math.sin(am), rm * Math.cos(am) - 15.3) < 8.6) continue; // light passage
      quad(p(ra, a0, true), p(rb, a0, true), p(rb, a1, true), p(ra, a1, true));
      quad(p(ra, a0, false), p(ra, a1, false), p(rb, a1, false), p(rb, a0, false));
    }
  for (let j = 0; j < S; j++) {
    const a0 = (j / S) * Math.PI * 2, a1 = ((j + 1) / S) * Math.PI * 2;
    quad(p(r1, a0, true), p(r1, a0, false), p(r1, a1, false), p(r1, a1, true));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Nickel carrier: three sockets blended into a hub, bored for the light. */
function carrierGeometry(): THREE.BufferGeometry {
  const sa = Math.sin(alpha), ca = Math.cos(alpha);
  const socket = (k: number, r: number, y0: number, y1: number): SDF => {
    const t = (k * Math.PI * 2) / 3;
    const cx = Math.sin(t) * SLOT_R, cz = Math.cos(t) * SLOT_R;
    const ax = -Math.sin(t) * sa, ay = ca, az = -Math.cos(t) * sa;
    return (x, y, z) => {
      const px = x - cx, py = y, pz = z - cz;
      const h = px * ax + py * ay + pz * az;
      const rad = Math.hypot(px - h * ax, py - h * ay, pz - h * az);
      const dx = rad - r, dy = Math.max(y0 - h, h - y1);
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
    };
  };
  const hub: SDF = (x, y, z) => {
    const rad = Math.hypot(x, z);
    const dx = rad - 11, dy = Math.abs(y + 0.6) - 3.4;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  };
  const solid = smin(5, socket(0, 11.2, 0.2, COLLAR), socket(1, 11.2, 0.2, COLLAR), socket(2, 11.2, 0.2, COLLAR), hub);
  const bores = [0, 1, 2].map((k) => socket(k, 8.2, -20, 20));
  const f: SDF = (x, y, z) => {
    const under = y - (Math.tan(alpha) * Math.hypot(x, z) - 0.3); // stay below the dish
    return Math.max(solid(x, y, z), under, -Math.min(bores[0](x, y, z), bores[1](x, y, z), bores[2](x, y, z)));
  };
  return surfaceNets(f, [-33, -8, -33], [33, 15, 33], 0.85, 0.6);
}

export function Nosepiece() {
  const spin = useSlotSpin();
  const clampRing = useG(() => knurl(14.7, 54.6, 57.6, 118, 0.3, 11));
  const collar = useG(() => tube(13.7, 9.4, 47.9, 54.7, 72));
  const arm = useG(() => at(rod(7.5, 0.5, 9.5, 0.8), 0, 0, 0));
  const dish = useG(dishGeometry);
  const carrier = useG(carrierGeometry);
  // Turned ends for the sockets: the casting alone would have a rough rim.
  const socketEnd = useG(() => lathe([[8.2, 0.05], [10.9, 0.05], [11.27, 0.4], [11.27, 4.6], [8.2, 4.6], [8.2, 0.05]], 96));
  const screw = useG(() => merge(rod(4.6, -5.6, -3.4, 0.5), at(new THREE.BoxGeometry(6.6, 0.4, 0.9), 0, -5.65, 0)));
  const catchPlate = useG(() => merge(at(block(6.5, 10, 1.8, 0.3), 0, 48.2, 14.2), at(rod(1.7, 0, 0.9, 0.2), 0, 50.5, 15, Math.PI / 2)));
  return (
    <Part id="nosepiece">
      <M g={clampRing} m="nickel" />
      <M g={collar} m="nickel" />
      <M g={catchPlate} m="nickel" />
      <group position={[0, pivotY, pivotZ]} rotation={[alpha, 0, 0]}>
        <M g={dish} m="blackRim" />
        <M g={arm} m="nickel" />
        <M g={screw} m="steel" />
        <group ref={spin}>
          <M g={carrier} m="nickel" />
          {[0, 1, 2].map((k) => <Slot key={k} k={k}><M g={socketEnd} m="nickel" /></Slot>)}
        </group>
      </group>
    </Part>
  );
}

function useSlotSpin() {
  const ref = useRef<THREE.Group>(null);
  const angle = useRef<number | null>(null);
  useFrame((_, dt) => {
    const target = (-useScope.getState().slot * Math.PI * 2) / 3;
    if (angle.current === null) angle.current = target;
    const d = ((target - angle.current + Math.PI * 5) % (Math.PI * 2)) - Math.PI;
    angle.current = Math.abs(d) < 0.001 ? target : angle.current + d * (1 - Math.exp(-dt * 7));
    if (ref.current) ref.current.rotation.y = angle.current;
  });
  return ref;
}

// ---------------------------------------------------------------------------
interface Barrel {
  shell: THREE.BufferGeometry;
  shellMat: MatName;
  rings: THREE.BufferGeometry;
  ringMat: MatName;
  nose: THREE.BufferGeometry;
  noseMat: MatName;
  lower?: THREE.BufferGeometry;
  elements: THREE.BufferGeometry[];
}

export const objectiveLength = (id: ObjectiveId) => DIM.shoulder - (SLIDE + COVER_GLASS + OBJECTIVES[id].wd);

const RINGS = () => merge(knurl(11.4, -3, 0, 92, 0.3, 8.6), knurl(11.4, -6.2, -3.2, 92, 0.3, 8.6));

function buildBarrel(id: ObjectiveId): Barrel {
  const L = objectiveLength(id);
  const thread = tube(8.1, 6.6, 0, 4.2);
  if (id === "3")
    return {
      shellMat: "brassDark", ringMat: "patina", noseMat: "steel",
      rings: RINGS(),
      shell: merge(thread, lathe([[6.6, 0], [10.4, -6.2], [9.4, -7.6], [8.4, -8], [8.4, -21.6], [6.6, -21.6], [6.6, 0]])),
      lower: knurl(9.1, -24, -21.6, 74, 0.25, 6.6),
      nose: lathe([[6.6, -24], [8.8, -24], [8.8, -L + 3.4], [6, -L + 0.3], [5.4, -L], [3.6, -L], [3.6, -L + 3], [6.6, -L + 6], [6.6, -24]]),
      elements: [lens(5, 1.6, 0.5, 0.9, -L + 5), lens(5, 1.2, -0.4, -0.4, -L + 6.6), lens(6, 1.7, 0.6, 0.9, -14), lens(6, 1.2, -0.3, -0.5, -12.3)],
    };
  const oil = id === "1/12";
  return {
    shellMat: oil ? "chrome" : "brassDark", ringMat: oil ? "nickel" : "brassDark", noseMat: oil ? "chrome" : "nickel",
    rings: RINGS(),
    shell: merge(thread, lathe([[6.6, 0], [10.4, -6.2], [9.4, -7.6], [8.4, -8], [8.4, -20.6], [6.6, -20.6], [6.6, 0]])),
    lower: knurl(10, -23.4, -20.6, 84, 0.3, 6.6),
    nose: oil
      ? lathe([[6.2, -23.4], [9.2, -23.4], [8.7, -24.2], [8.7, -L + 4.4], [6.7, -L + 1.6], [6.4, -L + 0.2], [6, -L], [1.1, -L], [1.1, -L + 1], [6.2, -L + 8], [6.2, -23.4]])
      : lathe([[6.2, -23.4], [9.2, -23.4], [8.3, -24.2], [8.3, -L + 4.8], [7.7, -L + 4.6], [7.7, -L + 3.9], [3.3, -L], [2.2, -L + 0.5], [1.2, -L + 0.5], [1.2, -L + 1.4], [6.2, -L + 8], [6.2, -23.4]]),
    elements: oil
      ? [hemisphere(1.5, -L + 0.2), lens(2.6, 0.7, 0.9, -0.6, -L + 3), lens(4, 1.2, 0.5, 0.7, -L + 7), lens(4, 0.8, -0.3, -0.4, -L + 8.2), lens(5, 1.2, 0.5, 0.6, -16), lens(5, 0.8, -0.3, -0.4, -14.8), lens(5, 1, 0.3, 0.2, -13.6)]
      : [hemisphere(1.8, -L + 0.6), lens(3.4, 1.2, 0.5, 0.7, -L + 6), lens(3.4, 0.8, -0.3, -0.4, -L + 7.2), lens(5, 1.3, 0.5, 0.7, -15), lens(5, 0.9, -0.3, -0.4, -13.7)],
  };
}

/** Flat side down: the front lens that does most of the magnifying. */
function hemisphere(r: number, y: number) {
  const p: [number, number][] = [[0, y], [r, y]];
  for (let i = 1; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    p.push([r * Math.cos(a), y + r * 0.95 * Math.sin(a)]);
  }
  return lathe(p, 40, 40);
}

function Objective({ id }: { id: ObjectiveId }) {
  const b = useMemo(() => buildBarrel(id), [id]);
  const oil = id === "1/12";
  const front = useMemo(() => barrelTexture(oil ? ["1/12 Öl", "Ernst Leitz"] : id === "3" ? ["3", "E. Leitz"] : [id, "E. Leitz"]), [id, oil]);
  const back = useMemo(() => (oil ? barrelTexture(["A = 1,30", "100 : 1"]) : null), [oil]);
  const lining = useG(() => tube(6.6, 6.48, -20, 4));
  const label = useG(() => new THREE.CylinderGeometry(8.43, 8.43, 9, 32, 1, true, Math.PI - 0.95, 1.9).translate(0, -14, 0));
  const label2 = useG(() => new THREE.CylinderGeometry(8.43, 8.43, 9, 32, 1, true, -0.95 + Math.PI * 0.28, 1.9).translate(0, -14, 0));
  // Elements leave through the threaded end and line up in order.
  let y = 4;
  return (
    <>
      <M g={b.shell} m={b.shellMat} />
      <M g={b.rings} m={b.ringMat} />
      <M g={lining} m="lining" />
      {b.lower && <M g={b.lower} m="nickel" />}
      <M g={b.nose} m={b.noseMat} />
      <Decal g={label} map={front} />
      {back && <Decal g={label2} map={back} />}
      {b.elements.map((g, i) => {
        g.computeBoundingBox();
        const box = g.boundingBox!;
        const target = y - box.min.y;
        y += box.max.y - box.min.y + (i % 2 ? 2 : 0.5);
        return <Inner key={i} v={[0, target, 0]}><M g={g} m="glass" /></Inner>;
      })}
    </>
  );
}

const SLOT_PART: PartId[] = ["obj3", "objMid", "objOil"];

export function Objectives() {
  const spin = useSlotSpin();
  const slots = useScope((s) => s.slots);
  return (
    <Inner v={[0, 50, 0]} early>
      <group position={[0, pivotY, pivotZ]} rotation={[alpha, 0, 0]}>
        <group ref={spin}>
          {slots.map((id, k) => (
            <Slot key={k} k={k}>
              <Part id={SLOT_PART[k]} offset={[0, -26, 0]} anchor={[0, -20, -9]}>
                <Objective key={id} id={id} />
              </Part>
            </Slot>
          ))}
        </group>
      </group>
    </Inner>
  );
}

function Slot({ k, children }: { k: number; children: ReactNode }) {
  return (
    <group rotation={[0, (k * Math.PI * 2) / 3, 0]}>
      <group position={[0, 0, SLOT_R]} rotation={[-alpha, 0, 0]}>{children}</group>
    </group>
  );
}
