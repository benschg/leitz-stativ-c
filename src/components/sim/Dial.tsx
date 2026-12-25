"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import styles from "./Dial.module.css";

interface Props {
  label: string;
  /** Position in turns; only used to draw the head. */
  turns: number;
  /** Positive raises the tube. */
  onTurn: (turns: number) => void;
  /** Turns per pixel of drag. */
  perPx: number;
  /** Turns per notch of the wheel or press of a key. */
  notch: number;
  /** Spoken value. */
  reading: string;
  show?: string;
  valueNow: number;
  children?: ReactNode;
}

const TEETH = 72;

/** A milled head. Drag up to raise the tube, down to lower it; wheel, arrow keys and buttons do the same. */
export function Dial({ label, turns, onTurn, perPx, notch, reading, show, valueNow, children }: Props) {
  const t = useT();
  const head = useRef<SVGSVGElement>(null);
  const live = useRef({ onTurn, notch, perPx });
  useEffect(() => { live.current = { onTurn, notch, perPx }; });

  useEffect(() => {
    const el = head.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      live.current.onTurn((-(e.deltaY || e.deltaX) / 100) * live.current.notch);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const last = useRef<{ y: number; x: number } | null>(null);
  const step = (n: number) => live.current.onTurn(n * live.current.notch);
  return (
    <div className={styles.dial}>
      <svg
        ref={head}
        viewBox="-60 -60 120 120"
        className={styles.head}
        tabIndex={0}
        role="slider"
        aria-label={label}
        aria-valuenow={valueNow}
        aria-valuetext={reading}
        onPointerDown={(e) => { last.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!last.current) return;
          const d = last.current.y - e.clientY + (e.clientX - last.current.x) * 0.5;
          last.current = { x: e.clientX, y: e.clientY };
          // Small movements count for less, so a slow hand can be precise.
          onTurn(d * perPx * (Math.abs(d) <= 2 ? 0.35 : 1));
        }}
        onPointerUp={() => { last.current = null; }}
        onPointerCancel={() => { last.current = null; }}
        onKeyDown={(e) => {
          const n = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 6, PageDown: -6 }[e.key];
          if (!n) return;
          e.preventDefault();
          step(n);
        }}
      >
        <circle r="57" className={styles.edge} />
        <g transform={`rotate(${(-turns * 360) % 360})`}>
          {Array.from({ length: TEETH }, (_, i) => (
            <path key={i} d="M0 -57V-50.5" transform={`rotate(${(i * 360) / TEETH})`} className={styles.tooth} />
          ))}
        </g>
        <circle r="49.5" className={styles.face} />
        <circle r="44" className={styles.ring} />
        <circle r="17" className={styles.ring} />
        <g transform={`rotate(${(-turns * 360) % 360})`}>
          <circle r="11" className={styles.screw} />
          <path d="M-10 0H10" className={styles.slot} />
          <circle cy="-31" r="2.6" className={styles.mark} />
        </g>
      </svg>
      <div className={styles.side}>
        <span className={styles.name}>{label}</span>
        {show && <span className={styles.reading}>{show}</span>}
        {children}
        <span className={styles.steps}>
          <Hold label={`${label}: ${t("raise", "heben")}`} onStep={() => step(1)}>▲</Hold>
          <Hold label={`${label}: ${t("lower", "senken")}`} onStep={() => step(-1)}>▼</Hold>
        </span>
      </div>
    </div>
  );
}

/** Repeats while held down. */
export function Hold({ label, onStep, children }: { label: string; onStep: () => void; children: ReactNode }) {
  const timer = useRef(0);
  const run = useRef(onStep);
  useEffect(() => { run.current = onStep; });
  const stop = () => { window.clearInterval(timer.current); timer.current = 0; };
  useEffect(() => stop, []);
  return (
    <button
      type="button"
      className={styles.hold}
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        run.current();
        const t0 = performance.now();
        timer.current = window.setInterval(() => { if (performance.now() - t0 > 320) run.current(); }, 60);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); run.current(); } }}
    >
      {children}
    </button>
  );
}
