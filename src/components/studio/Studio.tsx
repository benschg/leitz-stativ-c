"use client";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DIM } from "@/lib/specs";
import { useScope } from "@/lib/store";
import { stage1 } from "../model/rig";
import { LAYER } from "./film";
import { useFilm } from "./Filmed";
import { BACKDROP_GLSL } from "./glsl";
import { LIGHT } from "./light";

/** Linoleum, seamless with the backdrop. It takes the shadows and very faintly mirrors what stands on it. */
export function Desk() {
  const film = useFilm();
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: film.uniforms,
    blending: THREE.NoBlending,
    vertexShader: "varying vec3 vWorld, vEye, vUp; void main() { vec4 w = modelMatrix * vec4(position, 1.0), e = viewMatrix * w; vWorld = w.xyz; vEye = e.xyz; vUp = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0); gl_Position = projectionMatrix * e; }",
    fragmentShader: /* glsl */ `
      varying vec3 vWorld, vEye, vUp;
      uniform float uOpen;
      ${BACKDROP_GLSL}
      ${LIGHT}
      void main() {
        vec2 uv = gl_FragCoord.xy * uPixel;
        vec3 n = normalize(vUp), v = normalize(vEye);
        float open = daylight(vWorld, vec3(0.0, 1.0, 0.0)).x / uOpen, corner = texture2D(tOcclusion, uv).r;
        vec3 c = backdrop(uv) * (vec3(0.68, 0.672, 0.655) * open + vec3(0.32, 0.328, 0.345) * pow(corner, 1.35));
        c *= 1.0 + 0.03 * (texture(tGrain, vWorld * 0.02).r - 0.5) + 0.04 * (texture(tGrain, vWorld * 0.0013).g - 0.5);
        if (uMarch > 0) {
          vec4 m = mirrored(vEye, n, reflect(v, n), 0.34);
          // Wax on linoleum: only what stands close shows.
          c = mix(c, m.rgb, m.a * exp(-mirroredAt / 34.0) * (0.05 + 0.34 * pow(1.0 - max(dot(-v, n), 0.0), 3.5)));
        }
        float a = 1.0 - smoothstep(380.0, 860.0, length(vWorld.xz));
        gl_FragColor = vec4(c * a, a);
      }`,
  }), [film]);
  useEffect(() => { ref.current?.layers.set(LAYER.ground); return () => material.dispose(); }, [material]);
  useFrame(() => {
    // Sinks out of the way as the instrument comes apart.
    const e = stage1(useScope.getState().explode);
    if (ref.current) ref.current.position.y = DIM.table - 88 * e;
    film.reach = 300 + 190 * e;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} material={material} renderOrder={-1} raycast={() => null}>
      <circleGeometry args={[880, 64]} />
    </mesh>
  );
}
