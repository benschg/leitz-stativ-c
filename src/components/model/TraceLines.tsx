"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { PARTS } from "@/lib/parts";
import { useScope } from "@/lib/store";
import { LAYER } from "../studio/film";
import { stage1 } from "./rig";

/** Parts that leave the optical axis sideways. Each gets a dashed line back to its seat. */
const OFF_AXIS = PARTS.filter((p) => p.id !== "foot" && Math.hypot(p.explode[0], p.explode[2]) > 1);

/** The dash-dot lines of an exploded drawing: one down the optical axis, one per displaced part. */
export function TraceLines() {
  const ref = useRef<THREE.LineSegments>(null);
  const last = useRef(-1);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((OFF_AXIS.length + 1) * 6), 3));
    return g;
  }, []);
  useEffect(() => ref.current?.layers.set(LAYER.overprint), []);
  useFrame(() => {
    const line = ref.current;
    if (!line) return;
    const s = useScope.getState();
    const k = stage1(s.explode);
    line.visible = k > 0.02 && !s.focus;
    if (!line.visible || k === last.current) return;
    last.current = k;
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, 0, -122 - 114 * k, 0);
    pos.setXYZ(1, 0, 212 + 204 * k, 0);
    OFF_AXIS.forEach((p, i) => {
      const [x, y, z] = p.anchor, [a, b, c] = p.explode;
      const x0 = p.paired || p.id === "hinge" || p.id === "substage" ? 0 : x;
      pos.setXYZ(i * 2 + 2, x0, y, z);
      pos.setXYZ(i * 2 + 3, x0 + a * k, y + b * k, z + c * k);
    });
    pos.needsUpdate = true;
    line.computeLineDistances();
    (line.material as THREE.LineDashedMaterial).opacity = 0.5 * k;
  });
  return (
    <lineSegments ref={ref} geometry={geometry} frustumCulled={false} visible={false}>
      <lineDashedMaterial color="#12181a" dashSize={5} gapSize={3} transparent opacity={0} depthWrite={false} />
    </lineSegments>
  );
}
