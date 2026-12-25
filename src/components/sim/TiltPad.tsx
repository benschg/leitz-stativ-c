"use client";
import { useRef } from "react";
import { useT } from "@/lib/i18n";
import { useScope } from "@/lib/store";
import styles from "./Controls.module.css";

/** The right angle is not at the middle of the pad: you find it by watching the light, as on the real thing. */
const REST = { x: 5, y: -4 };
const RANGE = 22;

/** Tilts the mirror in both directions at once. */
export function TiltPad() {
  const t = useT();
  const x = useScope((s) => s.mirrorX);
  const y = useScope((s) => s.mirrorY);
  const ref = useRef<HTMLDivElement>(null);
  const put = (px: number, py: number) => {
    const k = Math.min(1, (RANGE * 0.9) / Math.max(1e-6, Math.hypot(px, py)));
    useScope.getState().set({ mirrorY: px * k - REST.y, mirrorX: py * k - REST.x });
  };
  const point = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    put(((e.clientX - r.left) / r.width) * 2 * RANGE - RANGE, ((e.clientY - r.top) / r.height) * 2 * RANGE - RANGE);
  };
  const px = 50 + ((y + REST.y) / RANGE) * 50, py = 50 + ((x + REST.x) / RANGE) * 50;
  return (
    <div className={styles.tilt}>
      <div
        ref={ref}
        className={styles.pad}
        tabIndex={0}
        role="application"
        aria-label={t("Mirror tilt. Arrow keys tilt the mirror.", "Spiegelneigung. Pfeiltasten neigen den Spiegel.")}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); point(e); }}
        onPointerMove={(e) => { if (e.buttons & 1) point(e); }}
        onKeyDown={(e) => {
          const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
          if (!d) return;
          e.preventDefault();
          put(y + REST.y + d[1], x + REST.x + d[0]);
        }}
      >
        <span className={styles.puck} style={{ left: `${px}%`, top: `${py}%` }} />
      </div>
      <span className={styles.caption}>{t("Mirror tilt", "Spiegel neigen")}</span>
    </div>
  );
}
