"use client";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { CANNOT } from "@/lib/cannot";
import { useEra } from "@/lib/era";
import { useT } from "@/lib/i18n";
import { PHOTO_CAMERAS } from "@/lib/specs";
import { useScope, type CameraView } from "@/lib/store";
import { Callouts, CalloutDriver } from "./Callouts";
import { Microscope } from "./model/Microscope";
import { camera as moves, pieces, stage1 } from "./model/rig";
import styles from "./Scene.module.css";
import { StationDriver, Stations } from "./Stations";
import { Filmed, useFilm } from "./studio/Filmed";
import { Desk } from "./studio/Studio";
import { Icon, type IconName } from "./ui/Icon";

/** Same side as Fig. 1 in Leitz's manual: limb on the left, tube on the right. */
export const HOME: CameraView = { position: [640, 210, -400], target: [0, 27, 20] };
const FOV = 30;
/** How much further back the camera stands when everything is apart. */
const SPREAD = 0.72;
/** … and how much higher it looks, mm. */
const LIFT = 60;

interface Props {
  home?: CameraView;
  children?: ReactNode;
  /** How dark the room gets when the light path is shown, 0 to 1. */
  night?: number;
  /** Buttons for names, zoom and the way back. `onHome` is what the last one does. */
  tools?: boolean;
  onHome?: () => void;
  /** Tells newcomers how to turn the model. */
  hint?: boolean;
  /** Comes round into the first view, which shows that this is no still picture. */
  enter?: boolean;
}

export function Scene({ home = HOME, children, night = 1, tools = false, onHome, hint = false, enter = false }: Props) {
  const { era } = useEra();
  const plate = useScope((s) => s.plate);
  const look = era === "today" ? "colour" : plate === "colour" ? "autochrome" : plate;
  const dark = useScope((s) => s.rays) && night > 0.5 && (look === "colour" || look === "autochrome");
  const t = useT();
  const [state, setState] = useState<"building" | "ready" | "unable">("building");
  const onReady = useCallback(() => setState("ready"), []);
  if (state === "unable") return <div className={styles.scene}><p className={styles.none}>{t(CANNOT)}</p></div>;
  return (
    <div className={styles.scene} data-night={dark} data-look={look} data-ready={state === "ready"}>
      <Canvas
        frameloop="demand"
        flat
        dpr={[1, 2]}
        camera={{ fov: FOV, near: 5, far: 4000, position: home.position }}
        gl={(given) => {
          try { return new THREE.WebGLRenderer({ ...given, antialias: true, alpha: true, powerPreference: "high-performance" }); }
          catch (e) { setState("unable"); throw e; }
        }}
        onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
        onPointerMissed={(e) => { if (e.type === "click") useScope.getState().set({ selected: null }); }}
      >
        <Filmed look={look} night={night} onReady={onReady}>
          <Suspense fallback={null}><Microscope /></Suspense>
          <Desk />
          <Doze era={era} />
        </Filmed>
        <Rig home={home} enter={enter} />
        <Resolution fine={look === "engraving"} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.09} minDistance={CLOSEST} maxDistance={FARTHEST} zoomSpeed={0.8} />
        <CalloutDriver />
        <StationDriver />
      </Canvas>
      {state === "building" && <p className={styles.wait}>{t("Setting it up …", "Wird aufgebaut …")}</p>}
      <Callouts />
      <Stations />
      <PhotoOverlay />
      {children}
      {tools && <Tools onHome={onHome ?? (() => useScope.getState().goTo(home))} />}
      {hint && <Hint />}
    </div>
  );
}

const CLOSEST = 100, FARTHEST = 2200;

/** What one does all the time, within reach on the picture itself. */
function Tools({ onHome }: { onHome: () => void }) {
  const t = useT();
  const labels = useScope((s) => s.labels), photo = useScope((s) => s.photo), rays = useScope((s) => s.rays);
  if (photo) return null;
  const button = (icon: IconName, label: string, act: () => void, on?: boolean) => (
    <button type="button" title={label} aria-label={label} aria-pressed={on} onClick={act}><Icon name={icon} /></button>
  );
  return (
    <div className={styles.tools} data-tools>
      {!rays && button("names", labels ? t("Hide names", "Namen ausblenden") : t("Show names", "Namen zeigen"), () => useScope.getState().set({ labels: !labels }), labels)}
      <div className={styles.zoom}>
        {button("plus", t("Closer", "Näher"), () => moves.zoom(0.72))}
        {button("minus", t("Further away", "Weiter weg"), () => moves.zoom(1.39))}
      </div>
      {button("back", t("Back to the full view", "Zurück zur ganzen Ansicht"), onHome)}
    </div>
  );
}

/** Says once how to turn the model, until it has been turned. */
function Hint() {
  const t = useT();
  const [show, setShow] = useState<"mouse" | "touch" | null>(null);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    try { if (localStorage.getItem("turned")) return; } catch { /* no storage: show it */ }
    setShow(window.matchMedia("(pointer: coarse)").matches ? "touch" : "mouse");
  }, []);
  useEffect(() => {
    const scene = ref.current?.parentElement;
    if (!show || !scene) return;
    const canvas = scene.querySelector("canvas");
    let at: [number, number] | null = null;
    const down = (e: PointerEvent) => { at = [e.clientX, e.clientY]; };
    const done = () => { setShow(null); try { localStorage.setItem("turned", "1"); } catch { /* fine */ } };
    const move = (e: PointerEvent) => { if (at && e.buttons && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 40) done(); };
    canvas?.addEventListener("pointerdown", down);
    canvas?.addEventListener("pointermove", move);
    return () => { canvas?.removeEventListener("pointerdown", down); canvas?.removeEventListener("pointermove", move); };
  }, [show]);
  if (!show) return null;
  return (
    <p ref={ref} className={styles.hint} data-hint>
      {show === "touch" ? t("Drag to turn, pinch to zoom.", "Ziehen dreht, zwei Finger zoomen.") : t("Drag to turn, scroll to zoom.", "Ziehen dreht, Scrollen zoomt.")}
    </p>
  );
}

/** Fine lines need more pixels than an ordinary screen has. Stay within what a small graphics chip can fill. */
function Resolution({ fine }: { fine: boolean }) {
  const { width, height } = useThree((s) => s.size);
  const setDpr = useThree((s) => s.setDpr);
  useEffect(() => {
    const want = fine ? 2 : Math.min(2, Math.max(1, window.devicePixelRatio));
    setDpr(Math.max(1, Math.min(want, Math.sqrt(5.5e6 / (width * height)))));
  }, [fine, width, height, setDpr]);
  return null;
}

/** Draws while something moves and a moment longer, and never out of sight. A resting model costs no power. */
function Doze({ era }: { era: string }) {
  const film = useFilm();
  const { invalidate, clock, gl } = useThree();
  const state = useRef({ until: 0, visible: true, asleep: false });

  useEffect(() => {
    const s = state.current, el = gl.domElement;
    const wake = (ms = 2600) => {
      s.until = Math.max(s.until, performance.now() + ms);
      if (!s.visible) return;
      // Otherwise the first step would span the whole rest, and movements would jump.
      if (s.asleep) { clock.getDelta(); s.asleep = false; }
      invalidate();
    };
    const move = () => wake();
    const off = useScope.subscribe(move);
    const seen = new IntersectionObserver(([e]) => { film.seen = s.visible = e.isIntersecting; if (s.visible) wake(); });
    seen.observe(el);
    const kinds = ["pointerdown", "pointermove", "wheel"] as const;
    for (const k of kinds) el.addEventListener(k, move, { passive: true });
    void document.fonts?.ready.then(move);
    wake(6000);
    return () => { off(); seen.disconnect(); for (const k of kinds) el.removeEventListener(k, move); };
  }, [invalidate, clock, gl, era, film]);

  useFrame(() => {
    const s = state.current;
    if (s.visible && performance.now() < s.until) invalidate();
    else s.asleep = true;
  });
  return null;
}

/** Where the camera stands and what it looks at. */
interface Stand { p: THREE.Vector3; t: THREE.Vector3 }

/** The exploded drawing is taller, so one backs away in step with it: there … */
const far = ({ p, t }: Stand, e: number): Stand => {
  const target = t.clone();
  target.y += LIFT * e;
  return { p: p.clone().sub(t).multiplyScalar(1 + SPREAD * e).add(target), t: target };
};
/** … and back. */
const near = ({ p, t }: Stand, e: number): Stand => {
  const target = t.clone();
  target.y -= LIFT * e;
  return { p: p.clone().sub(t).divideScalar(1 + SPREAD * e).add(target), t: target };
};
/** On an arc around the instrument rather than straight through it. */
const between = (a: Stand, b: Stand, q: number): Stand => {
  const t = a.t.clone().lerp(b.t, q), s0 = new THREE.Spherical().setFromVector3(a.p.clone().sub(a.t)), s1 = new THREE.Spherical().setFromVector3(b.p.clone().sub(b.t));
  const turn = Math.atan2(Math.sin(s1.theta - s0.theta), Math.cos(s1.theta - s0.theta));
  const s = new THREE.Spherical(s0.radius * (s1.radius / s0.radius) ** q, s0.phi + (s1.phi - s0.phi) * q, s0.theta + turn * q);
  return { p: new THREE.Vector3().setFromSpherical(s).add(t), t };
};

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

function Rig({ home, enter }: { home: CameraView; enter: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const size = useThree((s) => s.size);
  const viewId = useScope((s) => s.viewId);
  const photo = useScope((s) => s.photo);
  /** A flight, given for the assembled stand. The exploded one is seen from further away, whatever the flight. */
  const move = useRef<{ from: Stand; to: Stand; quick: number; t: number } | null>(null);
  const spread = useRef(0);
  const before = useRef<Stand | null>(null);
  /** Where one stood before moving up to a part. */
  const away = useRef<Stand | null>(null);
  const ready = useRef(false);
  const here = (): Stand => near({ p: camera.position.clone(), t: controls!.target.clone() }, spread.current);

  // Step back on narrow screens so the whole stand fits.
  const fit = Math.max(1, 0.86 / (size.width / size.height));

  const place = (v: CameraView) => {
    const t = new THREE.Vector3(...v.target);
    const p = new THREE.Vector3(...v.position).sub(t).multiplyScalar(fit).add(t);
    return { p, t };
  };

  useEffect(() => {
    if (!controls || ready.current) return;
    ready.current = true;
    const { p, t } = place(useScope.getState().view ?? home);
    if (enter && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const from = p.clone().sub(t).multiplyScalar(1.16).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.62).add(t);
      move.current = { from: { p: from, t: t.clone() }, to: { p: p.clone(), t: t.clone() }, quick: 0.55, t: 0 };
      p.copy(from);
    }
    camera.position.copy(p);
    controls.target.copy(t);
    controls.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls]);

  useEffect(() => {
    const v = useScope.getState().view;
    if (!v || !controls || viewId === 0) return;
    const { p, t } = place(v);
    away.current = null;
    move.current = { from: here(), to: { p, t }, quick: 1, t: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewId, controls]);

  useEffect(() => {
    if (!controls) return;
    const stop = () => { move.current = null; };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);

  useEffect(() => {
    if (!controls) return;
    const go = (to: Stand, quick = 1) => {
      move.current = { from: here(), to, quick, t: 0 };
      useScope.getState().set({}); // wakes the picture
    };
    moves.zoom = (k) => {
      const { p, t } = move.current?.to ?? here(), d = p.clone().sub(t);
      d.setLength(Math.min(FARTHEST, Math.max(CLOSEST, d.length() * k)));
      go({ p: d.add(t), t: t.clone() }, 3);
    };
    moves.frame = (id, reach) => {
      const box = new THREE.Box3();
      for (const g of pieces.get(id) ?? []) box.expandByObject(g);
      if (box.isEmpty()) return;
      const t = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      t.y -= LIFT * spread.current;
      const now = move.current?.to ?? here();
      away.current ??= now;
      go({ p: now.p.clone().sub(now.t).setLength((reach ?? Math.min(980, Math.max(250, r * 7.5))) * fit).add(t), t });
    };
    moves.back = () => {
      if (away.current) go(away.current);
      away.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls, camera, fit]);

  // Photo comparison: stand exactly where the phone stood.
  useEffect(() => {
    if (!controls) return;
    if (photo) {
      before.current ??= here();
      move.current = null;
      away.current = null;
      controls.enabled = false;
      const c = PHOTO_CAMERAS.find((x) => x.id === photo)!;
      const shown = Math.min(size.height, size.width / 0.75);
      camera.fov = (2 * Math.atan(Math.tan((c.fov * Math.PI) / 360) * (size.height / shown)) * 180) / Math.PI;
      camera.position.set(...c.position);
      camera.quaternion.set(...c.quaternion);
      camera.updateProjectionMatrix();
    } else if (before.current) {
      camera.fov = FOV;
      camera.updateProjectionMatrix();
      const { p, t } = far(before.current, spread.current);
      camera.position.copy(p);
      controls.target.copy(t);
      controls.enabled = true;
      controls.update();
      before.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, controls, camera, size]);

  useFrame((_, dt) => {
    if (!controls || photo) return;
    const e = stage1(useScope.getState().explode), m = move.current;
    if (!m && e === spread.current) return;
    let at = here();
    if (m) {
      m.t = Math.min(1, m.t + (dt * m.quick) / 1.15);
      at = between(m.from, m.to, smoother(m.t));
      if (m.t >= 1) move.current = null;
    }
    const { p, t } = far(at, e);
    camera.position.copy(p);
    controls.target.copy(t);
    spread.current = e;
  });
  return null;
}

function PhotoOverlay() {
  const t = useT();
  const photo = useScope((s) => s.photo);
  const mix = useScope((s) => s.photoMix), plate = useScope((s) => s.plate);
  if (!photo) return null;
  const c = PHOTO_CAMERAS.find((x) => x.id === photo)!;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.photo} data-plate={plate} src={c.src} alt={`${t("Your microscope", "Dein Mikroskop")}: ${t(c.label)}`} style={{ opacity: mix }} />;
}
