"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SPECIMENS } from "@/lib/specimens";
import { COVER_GLASS, SLIDE } from "@/lib/specs";
import { useScope } from "@/lib/store";
import { at, block, gear, knurl, lathe, merge, plate, rack, rod, sweep, tube, type P2 } from "./geom";
import { Decal, Inner, M, Part, useG } from "./Part";
import { reichertTexture } from "./textures";

/** Direction of the two centring screws, solved from the photos. */
const SCREW_ANGLE = Math.atan2(31, 57.5);

export function StageTable() {
  const spin = useRef<THREE.Group>(null);
  useFrame(() => {
    if (spin.current) spin.current.rotation.y = (useScope.getState().stageRotation * Math.PI) / 180;
  });
  const HOLES = [[27, -29.3], [-27, -29.3], [31, 25], [-31, 25]] as const;
  const top = useG(() =>
    lathe([[19.2, -3.6], [51, -3.6], [51, -0.35], [50.6, 0], [19.6, 0], [19.2, -0.35], [19.2, -3.6]], 128),
  );
  const inset = useG(() => lathe([[12.1, -2], [19, -3.4], [19, -0.35], [18.7, -0.05], [12.4, -0.05], [12, -0.4], [12.1, -2]], 96));
  const rimTop = useG(() => lathe([[50, -3], [51.05, -0.55], [52.4, -1.1], [53, -2.4], [50, -3]], 144));
  const rim = useG(() => knurl(53.5, -7, -2.3, 300, 0.42, 46));
  const bush = useG(() => merge(...HOLES.map(([x, z]) => at(tube(3.5, 1.7, -0.5, 0.04, 28), x, 0, z))));
  const bore = useG(() => merge(...HOLES.map(([x, z]) => at(new THREE.CylinderGeometry(1.75, 1.75, 0.3, 20), x, -0.42, z))));
  const body = useG(() => lathe([[29, -7], [51.8, -7], [51.8, -15.6], [50.4, -17.2], [33, -17.7], [29, -16], [29, -7]], 128));
  const floor = useG(() => lathe([[19.8, -7.2], [40, -6.6], [40, -9.4], [19.8, -9.4], [19.8, -7.2]], 96));
  const screw = useG(() =>
    merge(
      at(knurl(5.2, 0, 11.4, 44, 0.3), 0, 0, 0),
      at(lathe([[0, -11], [2.6, -11], [2.6, -1.6], [3.8, 0], [0, 0]]), 0, 0, 0),
      at(lathe([[0, 11.2], [4.6, 11.2], [3.8, 12.2], [0, 12.6]]), 0, 0, 0),
    ),
  );
  const plunger = useG(() => at(merge(rod(3.9, 0, 5.4, 0.8), rod(0.9, 5, 7.6, 0.4), at(new THREE.BoxGeometry(8, 0.5, 0.8), 0, 5.4, 0)), 0, -11.6, -50.6, -Math.PI / 2));
  const bracket = useG(() => at(block(27, 9, 34, 0.8), 0, -13.3, 45));
  return (
    <Part id="stage">
      <group ref={spin}>
        <M g={top} m="vulcanite" />
        <M g={inset} m="blackRim" />
        <M g={rimTop} m="brass" />
        <M g={rim} m="brassDark" />
        <M g={bush} m="steel" />
        <M g={bore} m="dark" />
      </group>
      <M g={body} m="enamel" />
      <M g={floor} m="enamel" />
      <M g={bracket} m="enamel" />
      <M g={plunger} m="nickel" />
      {[1, -1].map((s) => (
        <group key={s} rotation={[0, s > 0 ? -SCREW_ANGLE : Math.PI + SCREW_ANGLE, 0]}>
          <Inner v={[18, 0, 0]}>
            <group position={[54.2, -12, 0]} rotation={[0, 0, -Math.PI / 2]}><M g={screw} m="steel" /></group>
          </Inner>
        </group>
      ))}
    </Part>
  );
}

// ---------------------------------------------------------------------------
/** Offset of the moving parts, mm, from the stage position in µm. */
function travel() {
  const s = useScope.getState();
  return { x: s.stageX / 1000, z: s.stageY / 1000 };
}

export function MechStage() {
  const spin = useRef<THREE.Group>(null);
  const zCar = useRef<THREE.Group>(null);
  const xCar = useRef<THREE.Group>(null);
  const knobA = useRef<THREE.Group>(null);
  const knobB = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = useScope.getState();
    const t = travel();
    if (spin.current) spin.current.rotation.y = (s.stageRotation * Math.PI) / 180;
    if (zCar.current) zCar.current.position.z = t.z;
    if (xCar.current) xCar.current.position.x = t.x;
    if (knobA.current) knobA.current.rotation.y = t.x / 5.5;
    if (knobB.current) knobB.current.rotation.y = -t.z / 5.5;
    // Without a slide the spring arm rests further in, as in the photos.
    if (arm.current) arm.current.rotation.y = s.photo ? -0.55 : 0;
  });

  // Fixed plate: corners A–E triangulated from two photos.
  const main = useG(() => {
    const p: P2[] = [[-34, 49.7], [3.5, 53], [28, 75.6], [54.4, 76.7], [56.6, 13], [46, 13], [46, 31], [40, 37.5], [14, 37.5], [8, 33], [-34, 33]];
    return plate(p, 12.7, 4.2, 0.4);
  });
  const mainScrews = useG(() => merge(...[[-27, 41], [12, 47], [48, 70], [50.5, 42], [36, 62]].map(([x, z]) => at(new THREE.CylinderGeometry(1.9, 1.9, 0.5, 20), x, 12.65, z))));
  const dovetail = useG(() => merge(at(block(64, 5.6, 16, 0.5), -2, 5.6, 41.4)));
  const clampFoot = useG(() => at(block(15, 5, 14, 0.5), -2.5, 2.6, 41.8));
  const clampScrew = useG(() => merge(at(knurl(5.4, 15.6, 19.6, 46, 0.3), -2.5, 0, 41.8), at(rod(2.6, 12.6, 16, 0.2), -2.5, 0, 41.8)));
  const zRack = useG(() => at(merge(rack(-32, 32, 3.4, 1.7, 1.3, 1.6, 0.35)), 56.9, 10.2, 42, 0, Math.PI / 2, Math.PI / 2));
  const logo = useMemo(() => reichertTexture(), []);
  const logoG = useG(() => at(new THREE.PlaneGeometry(17, 12.7), 36, 12.78, 57, -Math.PI / 2, 0, 2.25));

  // Front-back carriage with both knob posts.
  const carriage = useG(() => merge(at(block(12, 4.6, 24, 0.4), 52, 6, 28), at(block(74, 4.4, 5, 0.4), 18, 6, 30)));
  const post = useG(() =>
    merge(rod(3.1, 8, 13.5, 0.2), new THREE.CylinderGeometry(4.3, 4.3, 5, 6).translate(0, 16, 0), rod(3.3, 18.4, 26, 0.3), lathe([[0, 25], [3.4, 25], [3.4, 27], [5, 29.4], [0, 29.4]])),
  );
  const head = useG(() => knurl(9, 29.3, 34.3, 72, 0.4));
  const headCap = useG(() => merge(rod(8.2, 34, 34.6, 0.3), at(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 20), 0, 34.8, 0)));
  const slot = useG(() => at(new THREE.BoxGeometry(5, 0.3, 0.7), 0, 35.05, 0, 0, 0.6));
  const pin = useG(() => at(gear(3.6, 14, 5, 1), 0, 8, 0, 0, 0, Math.PI / 2));

  // Left-right bar that carries the slide.
  const bar = useG(() => plate([[-54, 13.3], [58, 13.3], [58, 25.8], [-54, 25.8]], 10.2, 4.8, 0.5));
  const barScrews = useG(() => merge(...[[-44, 20], [6, 20], [46, 20]].map(([x, z]) => at(new THREE.CylinderGeometry(2, 2, 0.5, 20), x, 10.2, z))));
  const xRack = useG(() => at(rack(-50, 50, 2.6, 1.7, 1.1, 1.4, 0.35), 2, 7, 26, 0, 0, Math.PI / 2));
  const finger = useG(() => plate([[38.1, 13.6], [38.1, -13.5], [39.4, -15.6], [43.4, -15.6], [44.2, -14], [44.2, 13.6]], 5.4, 4, 0.4));
  const pivotScrew = useG(() => merge(knurl(4.4, 8.4, 10.6, 40, 0.25), rod(3.9, 10, 11, 0.4), rod(2.4, 2, 9, 0.2)));
  const pivotSlot = useG(() => at(new THREE.BoxGeometry(6.4, 0.3, 0.8), 0, 11.05, 0, 0, 0.7));
  const ear = useG(() => plate([[-54, 15], [-54, 4], [-50.5, 0.6], [-44.5, 0.6], [-42, 4], [-42, 15]], 8.4, 3, 0.4));
  const spring = useG(() => {
    // Sickle-shaped arm from the pivot round to the slide corner.
    const o: P2[] = [[-3.4, 1], [3.4, 1.8], [8.6, -3], [10.6, -9], [10.4, -15.5], [9, -19.6], [8, -19.4], [7.2, -14.5], [5.6, -8.6], [1.4, -4.4], [-3, -3]];
    return plate(o, 4.4, 2.2, 0.3);
  });
  const lever = useG(() => sweep([[0, 7, 0], [-8, 7.4, -4], [-17, 7.6, -10], [-23, 8.4, -14]], 0.8, 24, 8));
  return (
    <Part id="mechStage">
      <group ref={spin}>
        <M g={main} m="plateBlack" />
        <M g={mainScrews} m="steel" />
        <M g={dovetail} m="alu" />
        <M g={clampFoot} m="plateBlack" />
        <M g={clampScrew} m="alu" />
        <M g={zRack} m="nickel" />
        <Decal g={logoG} map={logo} />
        <group ref={zCar}>
          <Inner v={[0, 14, -8]}>
            <M g={carriage} m="plateBlack" />
            <group position={[24, 0, 33.8]} ref={knobA}>
              <M g={post} m="nickel" /><M g={head} m="alu" /><M g={headCap} m="alu" /><M g={slot} m="dark" /><M g={pin} m="steel" />
            </group>
            <group position={[59.6, 0, 43.8]} ref={knobB}>
              <M g={post} m="nickel" /><M g={head} m="alu" /><M g={headCap} m="alu" /><M g={slot} m="dark" /><M g={pin} m="steel" />
            </group>
          </Inner>
          <Inner v={[0, 6, -26]}>
            <group ref={xCar}>
              <M g={bar} m="plateBlack" />
              <M g={barScrews} m="steel" />
              <M g={xRack} m="darkSteel" />
              <M g={finger} m="plateBlack" />
              <M g={ear} m="plateBlack" />
              <group position={[-47.6, 0, 6.9]}>
                <M g={pivotScrew} m="alu" />
                <M g={pivotSlot} m="dark" />
                <group ref={arm}>
                  <M g={spring} m="plateBlack" />
                  <M g={lever} m="steel" />
                </group>
              </group>
            </group>
          </Inner>
        </group>
      </group>
    </Part>
  );
}

export function SpecimenSlide() {
  const ref = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const drop = useRef<THREE.Group>(null);
  const specimen = useScope((s) => s.specimen);
  const cracked = useScope((s) => s.cracked);
  useFrame(() => {
    const s = useScope.getState();
    const t = travel();
    if (spin.current) spin.current.rotation.y = (s.stageRotation * Math.PI) / 180;
    if (ref.current) {
      ref.current.position.set(t.x, 0, t.z);
      ref.current.visible = !s.photo;
    }
    if (drop.current) drop.current.visible = s.oil;
  });
  const glass = useG(() => at(block(76, SLIDE, 26, 0.12), 0, SLIDE / 2 + 0.03, 0));
  const cover = useG(() => at(block(20, COVER_GLASS, 20, 0.02), 0, SLIDE + COVER_GLASS / 2 + 0.04, 0));
  const smear = useG(() => new THREE.CylinderGeometry(7.6, 7.6, 0.05, 48).translate(0, SLIDE + 0.03, 0));
  const label = useG(() => at(new THREE.BoxGeometry(18, 0.12, 24), 27, SLIDE + 0.08, 0));
  const oil = useG(() => new THREE.SphereGeometry(3.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.26, 1).translate(0, SLIDE + COVER_GLASS + 0.05, 0));
  const crack = useG(() => {
    const pts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3 * Math.sin(i * 9);
      const l = 6 + 3 * Math.abs(Math.sin(i * 5));
      pts.push(at(new THREE.BoxGeometry(l, 0.05, 0.12), (Math.cos(a) * l) / 2, SLIDE + COVER_GLASS + 0.08, (-Math.sin(a) * l) / 2, 0, a));
    }
    return merge(...pts);
  });
  return (
    <Part id="slide">
      <group ref={spin}>
        <group ref={ref}>
          <M g={glass} m="slideGlass" />
          <M g={label} m="paper" />
          <mesh geometry={smear}><meshStandardMaterial color={SPECIMENS[specimen].swatch} transparent opacity={0.55} depthWrite={false} /></mesh>
          <M g={cover} m="slideGlass" />
          <group ref={drop} visible={false}><M g={oil} m="oil" /></group>
          {cracked && <M g={crack} m="alu" />}
        </group>
      </group>
    </Part>
  );
}
