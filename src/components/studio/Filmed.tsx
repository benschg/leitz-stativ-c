"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useScope, type ScopeState } from "@/lib/store";
import { pieces } from "../model/rig";
import type { Look } from "./develop";
import { Film } from "./film";

const FilmContext = createContext<Film | null>(null);

export function useFilm(): Film {
  const film = useContext(FilmContext);
  if (!film) throw new Error("useFilm outside <Filmed>");
  return film;
}

/** Changes to these alone leave the exposed picture valid. */
const HARMLESS = new Set<keyof ScopeState>([
  "hovered", "selected", "labels", "photoMix", "closer", "view", "viewId", "micrometer", "micrometerAngle", "rays", "station",
  "stageX", "stageY", "coarse", "fineTurns", "drawTube", "explode", "condenserDrop", "mirrorX", "mirrorY", "slot", "stageRotation", "inclination",
]);

/** Phones and tablets get smaller shadow maps and fewer steps. */
const strong = () => typeof window !== "undefined" && !window.matchMedia("(pointer: coarse)").matches;

/** Takes over drawing from the default loop and hands the shared light to everything inside. */
export function Filmed({ look, night, onReady, children }: { look: Look; night: number; onReady?: () => void; children: ReactNode }) {
  const { gl, invalidate } = useThree();
  const film = useMemo(() => new Film(gl, strong()), [gl]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; film.dispose(); };
  }, [film]);

  useEffect(() => {
    film.look = look;
    film.uniforms.uMarch.value = look === "engraving" ? 0 : strong() ? 20 : 12;
    film.goal = strong() ? 64 : 32;
    film.restart();
    invalidate();
  }, [film, look, invalidate]);

  useEffect(() => { film.night = night; invalidate(); }, [film, night, invalidate]);
  useEffect(() => { film.onReady = onReady ?? null; }, [film, onReady]);

  useEffect(() => useScope.subscribe((s, p) => {
    for (const k of Object.keys(s) as (keyof ScopeState)[]) if (s[k] !== p[k] && !HARMLESS.has(k)) { film.restart(); break; }
  }), [film]);

  useEffect(() => {
    const again = () => film.restart(), rebuild = () => { film.rebuild(); invalidate(); }, el = gl.domElement;
    void document.fonts?.ready.then(again);
    el.addEventListener("webglcontextrestored", rebuild);
    return () => el.removeEventListener("webglcontextrestored", rebuild);
  }, [film, gl, invalidate]);

  // A positive priority takes over drawing from the default loop.
  useFrame(({ gl, scene, camera }) => {
    if (!alive.current) return;
    const s = useScope.getState(), size = gl.getDrawingBufferSize(new THREE.Vector2());
    film.resize(size.x, size.y);
    film.section = s.section;
    film.marks.selected = s.selected ? [...(pieces.get(s.selected) ?? [])] : [];
    film.marks.hovered = s.hovered && s.hovered !== s.selected ? [...(pieces.get(s.hovered) ?? [])] : [];
    if (film.frame(scene, camera as THREE.PerspectiveCamera)) invalidate();
  }, 1);

  return <FilmContext.Provider value={film}>{children}</FilmContext.Provider>;
}
