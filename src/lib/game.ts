"use client";
import { create } from "zustand";
import type { SpeciesId } from "./pond";

export type Status = "idle" | "run" | "pause" | "over";
export interface Picture { src: string; points: number }

interface Game {
  status: Status;
  /** Whole seconds of water left. */
  left: number;
  score: number;
  found: SpeciesId[];
  all: boolean;
  best: number;
  /** The focus follows by itself. */
  helper: boolean;
  sound: boolean;
  /** Best picture of each kind, kept between visits. */
  album: Partial<Record<SpeciesId, Picture>>;
  latest: { id: SpeciesId; points: number; n: number } | null;
}

export const useGame = create<Game>(() => ({ status: "idle", left: 0, score: 0, found: [], all: false, best: 0, helper: true, sound: true, album: {}, latest: null }));

const STORE = "hunt";
type Kept = Pick<Game, "best" | "album" | "helper" | "sound">;
export function load() {
  try { useGame.setState(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Kept); } catch { /* first visit */ }
}
export function keep(p: Partial<Kept>) {
  useGame.setState(p);
  const { best, album, helper, sound } = useGame.getState();
  try { localStorage.setItem(STORE, JSON.stringify({ best, album, helper, sound })); } catch { /* storage full or off: the round goes on */ }
}
