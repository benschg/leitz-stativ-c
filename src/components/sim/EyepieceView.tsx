"use client";
import { useEffect, useRef, useState } from "react";
import { fineNotch, stopGlide } from "@/lib/assist";
import { CANNOT } from "@/lib/cannot";
import { darkroom } from "@/lib/darkroom";
import { useNum, useT } from "@/lib/i18n";
import { pond } from "@/lib/pond";
import { SPECIMENS } from "@/lib/specimens";
import { OBJECTIVES } from "@/lib/specs";
import { useScope, viewOf } from "@/lib/store";
import styles from "./EyepieceView.module.css";
import { EyepieceRenderer } from "./renderer";

/**
 * The round field you see through the tube. Drag it to move the slide,
 * scroll to turn the fine focus, hold Shift and scroll for the coarse one.
 */
export function EyepieceView({ zoom = 1, still = false }: { zoom?: number; /** The game does its own steering. */ still?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const zoomRef = useRef(zoom);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    zoomRef.current = zoom;
    kick.current();
  }, [zoom]);

  useEffect(() => {
    const el = canvas.current!;
    let r: EyepieceRenderer;
    try {
      r = new EyepieceRenderer(el);
    } catch (e) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      console.warn(e);
      return;
    }
    let frame = 0;
    let swungAt = -1e9;
    let slot = useScope.getState().slot;
    let gone = false, away = false;
    let before = performance.now();
    let where = [0, 0], hand = 0;
    let share = 1, late = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      frame = 0;
      if (gone || away) return;
      const now = performance.now(), gap = now - before, dt = Math.min(0.05, gap / 1000), s = useScope.getState();
      before = now;
      if (SPECIMENS[s.specimen].live) {
        // A slow graphics chip gets fewer pixels rather than fewer pictures.
        late = Math.max(0, late + (gap > 26 ? 1 : -0.5));
        if (late > 40 && share > 0.5) { share *= 0.75; late = 0; fit(); }
        // How fast the slide is being pushed: some of them notice.
        if (dt > 0) hand += (Math.hypot(s.stageX - where[0], s.stageY - where[1]) / dt - hand) * 0.25;
        where = [s.stageX, s.stageY];
        pond.step(dt, hand, [-s.stageX, -s.stageY]);
        request();
      }
      const t = (performance.now() - swungAt) / 420;
      const cover = t < 1 ? Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 1.6) : 0;
      // The first picture after a rest comes late, but the eye has only begun to adapt.
      r.draw(useScope.getState(), zoomRef.current, cover, calm ? 10 : Math.min(gap / 1000, r.restless ? 0.25 : 0.02));
      if (t < 1 || r.restless) request();
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
    kick.current = request;
    darkroom.take = (x, y, half) => {
      if (gone || away) return "";
      const state = useScope.getState(), v = r.draw(state, zoomRef.current, 0);
      const k = (el.width / 2) * 0.985 * v.apparent * zoomRef.current;
      const side = Math.min(el.width, 2 * half * k), out = document.createElement("canvas");
      out.width = out.height = 200;
      out.getContext("2d")!.drawImage(el, el.width / 2 + x * k - side / 2, el.height / 2 - y * k - side / 2, side, side, 0, 0, 200, 200);
      return out.toDataURL("image/jpeg", 0.84);
    };
    const unsub = useScope.subscribe((s) => {
      if (s.slot !== slot) { slot = s.slot; swungAt = performance.now(); }
      request();
    });
    const fit = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2) * share;
      const px = Math.max(64, Math.min(1400, Math.round(el.clientWidth * d)));
      if (el.width !== px) { el.width = px; el.height = px; }
    };
    const size = new ResizeObserver(() => { fit(); request(); });
    size.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopGlide();
      const n = -(e.deltaY || e.deltaX) / 100;
      const s = useScope.getState();
      if (e.shiftKey) s.moveCoarse(n * 0.35);
      else s.moveFine(n * fineNotch());
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    // A phone that slept may have thrown away everything on its graphics chip.
    const lost = (e: Event) => { e.preventDefault(); away = true; r.dispose(); };
    const back = () => { r = new EyepieceRenderer(el); away = false; request(); };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", back);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      unsub();
      size.disconnect();
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", back);
      darkroom.take = null;
      r.dispose();
    };
  }, []);

  const drag = useRef<{ x: number; y: number } | null>(null);
  const move = (dx: number, dy: number) => {
    // The image is inverted: to carry the picture right, the slide has to go left.
    const s = useScope.getState();
    const v = viewOf(s);
    const el = canvas.current!;
    const perPx = v.field / zoomRef.current / (el.clientWidth * v.apparent);
    const a = (s.stageRotation * Math.PI) / 180;
    const wx = -dx * perPx, wz = -dy * perPx;
    s.set({
      stageX: clamp(s.stageX + wx * Math.cos(a) - wz * Math.sin(a)),
      stageY: clamp(s.stageY + wx * Math.sin(a) + wz * Math.cos(a)),
    });
  };

  const t = useT();
  const num = useNum();
  const view = useScope(viewOf);
  const micrometer = useScope((s) => s.micrometer);
  const angle = useScope((s) => s.micrometerAngle);
  const objective = useScope((s) => s.objective);
  return (
    <div className={styles.frame}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        tabIndex={0}
        role="img"
        aria-label={`${t("View through the eyepiece", "Blick durchs Okular")}, ${num(view.magnification)}×. ${view.problems[0] ? t(view.problems[0].title) : t("Sharp image", "Scharfes Bild")}. ${t("Arrow keys move the slide, plus and minus turn the fine focus.", "Pfeiltasten verschieben das Präparat, Plus und Minus drehen den Feintrieb.")}`}
        onPointerDown={(e) => { if (still) return; stopGlide(); drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          move(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => {
          if (e.key === "+" || e.key === "=") useScope.getState().moveFine(fineNotch());
          else if (e.key === "-") useScope.getState().moveFine(-fineNotch());
        }}
      />
      {micrometer && <Micrometer divisionUm={OBJECTIVES[objective].micrometer} fieldUm={view.field / zoom} apparent={view.apparent * 0.985} angle={angle} />}
      {failed && <p className={styles.error}>{t(CANNOT)}</p>}
    </div>
  );
}

const clamp = (v: number) => Math.max(-9000, Math.min(9000, v));

/** Scale engraved on glass inside the eyepiece: 50 parts, always sharp, turned with the eyepiece. */
function Micrometer({ divisionUm, fieldUm, apparent, angle }: { divisionUm: number; fieldUm: number; apparent: number; angle: number }) {
  const step = (divisionUm / fieldUm) * apparent * 1000;
  const half = 25 * step;
  return (
    <svg className={styles.micrometer} viewBox="-500 -500 1000 1000" aria-hidden>
      <clipPath id="field"><circle r={500 * apparent} /></clipPath>
      <g clipPath="url(#field)">
        <g transform={`rotate(${angle})`}>
          <path d={`M${-half} 0H${half}`} />
          {Array.from({ length: 51 }, (_, i) => {
            const x = -half + i * step;
            const h = i % 10 === 0 ? 34 : i % 5 === 0 ? 25 : 16;
            return <path key={i} d={`M${x} 0V${-h}`} />;
          })}
          {[0, 10, 20, 30, 40, 50].map((n) => (
            <text key={n} x={-half + n * step} y={-42} textAnchor="middle">{n}</text>
          ))}
        </g>
      </g>
    </svg>
  );
}
