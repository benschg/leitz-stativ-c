"use client";
/**
 * Mouse, keys, touch and joystick, boiled down to what two hands do at a microscope:
 * one pushes the slide, the other turns the fine focus.
 */
import { create } from "zustand";
import { fineRising } from "./optics";
import { useScope, viewOf } from "./store";

export interface Hand {
  /** Push of the slide, −1 to 1. Right and towards the viewer are positive. The picture pans the same way. */
  x: number;
  y: number;
  /** Positive raises the tube. */
  focus: number;
}

// ---------------------------------------------------------------- joystick
export type Bind = { axis: number; sign: 1 | -1 } | { button: number };
export interface Profile { right: Bind; down: Bind; focusUp: Bind; focusDown: Bind; lens: Bind; pause: Bind }

/** Game controllers: left stick moves, right stick focuses, bottom button changes the lens. */
export const CONTROLLER: Profile = {
  right: { axis: 0, sign: 1 }, down: { axis: 1, sign: 1 }, focusUp: { axis: 3, sign: -1 }, focusDown: { axis: 3, sign: 1 }, lens: { button: 0 }, pause: { button: 9 },
};
/** Plain joysticks: trigger changes the lens, two thumb buttons focus. Can be taught otherwise. */
export const JOYSTICK: Profile = {
  right: { axis: 0, sign: 1 }, down: { axis: 1, sign: 1 }, focusUp: { button: 3 }, focusDown: { button: 2 }, lens: { button: 0 }, pause: { button: 7 },
};

interface PadLike { id: string; mapping: string; axes: readonly number[]; buttons: readonly { value: number; pressed: boolean }[] }

const raw = (p: PadLike, b: Bind) => ("button" in b ? p.buttons[b.button]?.value ?? 0 : (p.axes[b.axis] ?? 0) * b.sign);
/** Ignores the slack in the middle and gives slow movements finer control. */
export const curve = (v: number, dead = 0.14, power = 1.5) => Math.sign(v) * Math.pow(Math.max(0, (Math.min(1, Math.abs(v)) - dead) / (1 - dead)), power);

export function readPad(p: PadLike, m: Profile): Hand & { lens: boolean; pause: boolean } {
  const b = (i: number) => p.buttons[i]?.value ?? 0;
  const std = p.mapping === "standard";
  let x = raw(p, m.right), y = raw(p, m.down);
  if (std) { x += b(15) - b(14); y += b(13) - b(12); }
  const up = Math.max(0, raw(p, m.focusUp)), down = Math.max(0, raw(p, m.focusDown));
  const f = curve(up - down) + (std ? b(7) - b(6) : 0);
  const len = Math.hypot(x, y), g = len > 0 ? curve(Math.min(1, len)) / len : 0;
  return { x: x * g, y: y * g, focus: Math.max(-1, Math.min(1, f)), lens: raw(p, m.lens) > 0.5, pause: raw(p, m.pause) > 0.5 };
}

export type PadStatus = "none" | "ready" | "blocked";
export const usePad = create<{ id: string | null; standard: boolean; status: PadStatus }>(() => ({ id: null, standard: false, status: "none" }));

const taught = new Map<string, Profile>();
const key = (id: string) => `joystick:${id}`;
export function profileOf(p: PadLike): Profile {
  let m = taught.get(p.id);
  if (!m) {
    try { m = JSON.parse(localStorage.getItem(key(p.id)) ?? "null") ?? undefined; } catch { /* damaged entry */ }
    m ??= p.mapping === "standard" ? CONTROLLER : JOYSTICK;
    taught.set(p.id, m);
  }
  return m;
}
/** Completes what was taught. The pause button moves aside if it is needed for something else. */
export function complete(m: Profile, base: Profile, buttons: number): Profile {
  const used = new Set([m.right, m.down, m.focusUp, m.focusDown, m.lens].map((b) => ("button" in b ? b.button : -1)));
  const free = [("button" in base.pause ? base.pause.button : -1), 9, 8, 7, 6, 5, 4, 3, 2, 1].find((i) => i >= 0 && i < buttons && !used.has(i));
  return { ...m, pause: { button: free ?? 99 } };
}
export function teach(id: string, m: Profile | null) {
  taught.delete(id);
  try {
    if (m) localStorage.setItem(key(id), JSON.stringify(m));
    else localStorage.removeItem(key(id));
  } catch { /* storage off: keep it for this visit */ }
  if (m) taught.set(id, m);
}

export function pad(): PadLike | null {
  if (typeof navigator === "undefined") return null;
  if (!navigator.getGamepads) {
    if (usePad.getState().status !== "blocked") usePad.setState({ status: "blocked", id: null });
    return null;
  }
  let found: PadLike | null = null;
  try { found = [...navigator.getGamepads()].find((p) => p && p.connected && p.axes.length > 1) ?? null; } catch { /* not allowed here */ }
  const now = usePad.getState();
  if ((found?.id ?? null) !== now.id || (now.status === "blocked")) usePad.setState({ id: found?.id ?? null, standard: found?.mapping === "standard", status: found ? "ready" : "none" });
  return found;
}

// ---------------------------------------------------------------- keys, pointer, touch
const held = new Set<string>();
type Device = "mouse" | "keys" | "pad" | "touch";
export const hands = {
  /** The device that moved last steers; a mouse left lying about does not interfere. */
  device: "mouse" as Device,
  /** Pointer in the eyepiece, 1 is the edge of the field. Only used in the game. */
  pointer: null as { x: number; y: number } | null,
  stick: { x: 0, y: 0 },
  lever: 0,
  teaching: false,
};

const KEYS: Record<string, [keyof Hand, number]> = {
  ArrowRight: ["x", 1], ArrowLeft: ["x", -1], ArrowDown: ["y", 1], ArrowUp: ["y", -1],
  KeyD: ["x", 1], KeyA: ["x", -1], KeyS: ["y", 1], KeyW: ["y", -1],
  KeyE: ["focus", 1], KeyQ: ["focus", -1], PageUp: ["focus", 1], PageDown: ["focus", -1],
};

export interface Presses { lens: () => void; pause: () => void }

/** Listens for held keys. Fields, sliders and buttons keep the keys they need. */
export function listen(on: Presses): () => void {
  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement;
    if (el.closest?.("input, select, textarea, [role=slider], [role=application]")) return;
    if (KEYS[e.code]) { held.add(e.code); hands.device = "keys"; e.preventDefault(); return; }
    if (e.repeat || el.closest?.("button, a, summary")) return;
    if (e.code === "Space") { e.preventDefault(); on.lens(); }
    else if (e.code === "KeyP" || e.code === "Escape") on.pause();
  };
  const up = (e: KeyboardEvent) => held.delete(e.code);
  const drop = () => held.clear();
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", drop);
  return () => {
    held.clear();
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", drop);
  };
}

let was = { lens: false, pause: false };

/** One reading of everything. Calls `on` once per press of a joystick button. */
export function readHands(on: Presses): Hand {
  const h: Hand = { x: 0, y: 0, focus: 0 };
  const k: Hand = { x: 0, y: 0, focus: 0 };
  for (const c of held) { const [a, v] = KEYS[c]; k[a] += v; }
  const p = pad();
  const j = p && !hands.teaching ? readPad(p, profileOf(p)) : null;
  if (j) {
    if (Math.hypot(j.x, j.y) > 0.08) hands.device = "pad";
    if (j.lens && !was.lens) on.lens();
    if (j.pause && !was.pause) on.pause();
    was = { lens: j.lens, pause: j.pause };
  }
  const from = hands.device === "pad" ? j : hands.device === "keys" ? k : hands.device === "touch" ? hands.stick : null;
  if (from) { h.x = from.x; h.y = from.y; }
  else if (hands.pointer) {
    const r = Math.hypot(hands.pointer.x, hands.pointer.y);
    const g = r > 0 ? curve(Math.min(1, r / 0.95), 0.12, 1.35) / r : 0;
    h.x = hands.pointer.x * g;
    h.y = hands.pointer.y * g;
  }
  const len = Math.hypot(h.x, h.y);
  if (len > 1) { h.x /= len; h.y /= len; }
  h.focus = Math.max(-1, Math.min(1, k.focus + (j?.focus ?? 0) + hands.lever));
  return h;
}

// ---------------------------------------------------------------- the instrument
const LIMIT = 9000;
/** Slide speed at full push, µm/s: about half a field per second. */
export const pushSpeed = (field: number) => 160 + field * 0.45;
/** Focus speed at full deflection, µm/s. */
export const focusSpeed = (depth: number) => 10 + 7 * depth;

/** Raises or lowers the tube by µm with the fine drive, whichever half of its cam it is on. */
export function raise(um: number) {
  const s = useScope.getState();
  s.moveFine(((fineRising(s.fineTurns) ? 1 : -1) * um) / 200);
}

export function drive(h: Hand, dt: number) {
  const s = useScope.getState();
  if (h.x || h.y) {
    const v = pushSpeed(viewOf(s).field) * dt, a = (s.stageRotation * Math.PI) / 180;
    const wx = h.x * v, wz = h.y * v;
    const clamp = (n: number) => Math.max(-LIMIT, Math.min(LIMIT, n));
    s.set({ stageX: clamp(s.stageX + wx * Math.cos(a) - wz * Math.sin(a)), stageY: clamp(s.stageY + wx * Math.sin(a) + wz * Math.cos(a)) });
  }
  if (h.focus) raise(h.focus * focusSpeed(viewOf(s).depthOfField) * dt);
}
