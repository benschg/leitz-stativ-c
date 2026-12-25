"use client";
import { useFrame, type ThreeElements } from "@react-three/fiber";
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { PART, type PartId } from "@/lib/parts";
import { useScope } from "@/lib/store";
import { LAYER } from "../studio/film";
import { useFilm } from "../studio/Filmed";
import { MaterialSet, type MatName } from "./materials";
import { anchors, pieces, stage1, stage2 } from "./rig";

export type { MatName };

const MatContext = createContext<MaterialSet | null>(null);

export function useMat(name: MatName) {
  const set = useContext(MatContext);
  if (!set) throw new Error("useMat outside <Part>");
  return set.get(name);
}

/** Engraved or printed marks: a transparent texture just above the surface. Fades and clips with its part. */
export function Decal({ g, map }: { g: THREE.BufferGeometry; map: THREE.Texture }) {
  const set = useContext(MatContext);
  if (!set) throw new Error("Decal outside <Part>");
  const mat = useMemo(() => set.decal(map), [set, map]);
  useEffect(() => () => set.drop(mat), [set, mat]);
  return <mesh geometry={g} material={mat} renderOrder={2} raycast={() => null} />;
}

/** Memoised geometry. */
export function useG(make: () => THREE.BufferGeometry, deps: unknown[] = []) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const g = useMemo(make, deps);
  return g;
}

type MeshProps = Omit<ThreeElements["mesh"], "geometry" | "material"> & { g: THREE.BufferGeometry; m: MatName };

const CLEAR = new Set<MatName>(["glass", "slideGlass", "oil"]);
/** Glass also takes part when the light path is drawn. */
const catchLight = (o: THREE.Mesh | null) => { o?.layers.enable(LAYER.beam); };

export function M({ g, m, ...rest }: MeshProps) {
  return <mesh ref={CLEAR.has(m) ? catchLight : undefined} geometry={g} material={useMat(m)} {...rest} />;
}

// ---------------------------------------------------------------------------
// Part: explosion offset, picking, highlight, fade, label anchor.
// ---------------------------------------------------------------------------
interface PartProps {
  id: PartId;
  children: ReactNode;
  /** Overrides the catalogue's explosion vector, in the local frame. */
  offset?: [number, number, number];
  /** Overrides the catalogue's label anchor, in the local frame. */
  anchor?: [number, number, number];
  /** A further piece of a part that already registered its label. */
  secondary?: boolean;
}

export function Part({ id, children, offset, anchor, secondary }: PartProps) {
  const group = useRef<THREE.Group>(null);
  const label = useRef<THREE.Object3D>(null);
  const film = useFilm();
  const mats = useMemo(() => new MaterialSet(film), [film]);
  const info = PART[id];
  const ex = offset ?? info.explode;

  useEffect(() => {
    const a = label.current, g = group.current;
    if (a && !secondary) anchors.set(id, a);
    if (g) (pieces.get(id) ?? pieces.set(id, new Set()).get(id)!).add(g);
    film.wardrobe.add(mats);
    return () => {
      film.wardrobe.delete(mats);
      if (!secondary && anchors.get(id) === a) anchors.delete(id);
      if (g) pieces.get(id)?.delete(g);
      mats.dispose();
    };
  }, [id, film, mats, secondary]);

  const section = useScope((s) => s.section);
  useEffect(() => mats.setSection(section), [mats, section]);

  useFrame(({ camera }, dt) => {
    const s = useScope.getState();
    const g = group.current;
    if (!g) return;
    if (label.current && !anchor) {
      const at = (s.section && info.cut) || info.anchor;
      // Knobs come in pairs: point the label at the one facing the viewer.
      label.current.position.set(info.paired ? Math.abs(at[0]) * (camera.position.x < 0 && !s.section ? -1 : 1) : at[0], at[1], at[2]);
    }
    const k = stage1(s.explode);
    g.position.set(ex[0] * k, ex[1] * k, ex[2] * k);

    const fade = s.focus && !s.focus.includes(id) ? 0 : 1;
    if (mats.fade !== fade) {
      const next = mats.fade + (fade - mats.fade) * (1 - Math.exp(-dt * 9));
      mats.fade = Math.abs(next - fade) < 0.004 ? fade : next;
      mats.refresh();
    }
  });

  return (
    <MatContext.Provider value={mats}>
      <group
        ref={group}
        onClick={(e) => {
          if (e.delta > 5) return;
          const s = useScope.getState();
          if (s.focus && !s.focus.includes(id)) return;
          e.stopPropagation();
          s.set({ selected: s.selected === id ? null : id });
        }}
        onPointerOver={(e) => {
          const s = useScope.getState();
          if (s.focus && !s.focus.includes(id)) return;
          e.stopPropagation();
          s.set({ hovered: id });
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          if (useScope.getState().hovered === id) useScope.getState().set({ hovered: null });
          document.body.style.cursor = "";
        }}
      >
        {!secondary && <object3D ref={label} position={anchor ?? info.anchor} />}
        {children}
      </group>
    </MatContext.Provider>
  );
}

/** Extra displacement for something inside a part, along `v`, late in the explosion. */
export function Inner({ v, children, early }: { v: [number, number, number]; children: ReactNode; early?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const e = useScope.getState().explode;
    const k = early ? stage1(e) : stage2(e);
    ref.current?.position.set(v[0] * k, v[1] * k, v[2] * k);
  });
  return <group ref={ref}>{children}</group>;
}
