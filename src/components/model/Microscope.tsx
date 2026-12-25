"use client";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { fineOffset } from "@/lib/optics";
import { DIM } from "@/lib/specs";
import { useScope } from "@/lib/store";
import { Beam } from "./Beam";
import { TraceLines } from "./TraceLines";
import { Eyepiece, Nosepiece, Objectives } from "./Optics";
import { MechStage, SpecimenSlide, StageTable } from "./Stage";
import { BodyTube, Carriage, Coarse, DrawTube, FineDrive, FineKnobs, Foot, Hinge, Limb } from "./Stand";
import { Condenser, CylinderIris, IrisCarrier, Mirror, SubstageSlide } from "./Substage";

/**
 * Kinematic tree:
 *   foot
 *   └ hinge axis (inclination)
 *     ├ limb, fine drive, stage, substage
 *     └ carriage            ← fine adjustment (cam)
 *       └ tube and optics   ← coarse adjustment (rack)
 */
export function Microscope() {
  const tilt = useRef<THREE.Group>(null);
  const fine = useRef<THREE.Group>(null);
  const tubeGroup = useRef<THREE.Group>(null);
  useFrame(() => {
    const s = useScope.getState();
    if (tilt.current) tilt.current.rotation.x = ((s.section ? 0 : s.inclination) * Math.PI) / 180;
    if (fine.current) fine.current.position.y = fineOffset(s.fineTurns);
    if (tubeGroup.current) tubeGroup.current.position.y = s.coarse;
  });
  const { y, z } = DIM.hinge;
  return (
    <group>
      <Foot />
      <group position={[0, y, z]} ref={tilt}>
        <group position={[0, -y, -z]}>
          <Hinge />
          <Limb />
          <FineDrive />
          <FineKnobs />
          <group ref={fine}>
            <Carriage />
            <Coarse />
            <group ref={tubeGroup}>
              <BodyTube />
              <DrawTube />
              <Eyepiece />
              <Nosepiece />
              <Objectives />
            </group>
          </group>
          <StageTable />
          <MechStage />
          <SpecimenSlide />
          <CylinderIris />
          <Condenser />
          <IrisCarrier />
          <SubstageSlide />
          <Mirror />
          <Beam />
          <TraceLines />
        </group>
      </group>
    </group>
  );
}
