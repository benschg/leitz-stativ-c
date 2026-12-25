"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useT } from "@/lib/i18n";
import { lightPath, STATIONS, WINDOW_DISTANCE, WINDOW_NAMED } from "@/lib/lightpath";
import { LIGHT_VIEW, STOPS } from "@/lib/stations";
import { useScope } from "@/lib/store";
import { room } from "./Callouts";
import styles from "./Stations.module.css";

/** Numbered names along the light path. The driver runs inside the canvas and writes straight to the page. */
const labels: (HTMLButtonElement | null)[] = [], lines: (SVGPolylineElement | null)[] = [], dots: (SVGCircleElement | null)[] = [];

/** Goes to one station, or with null shows the whole way. */
export function visit(i: number | null) {
  const s = useScope.getState();
  s.set({ station: i, selected: null, focus: null });
  s.goTo(i === null ? LIGHT_VIEW : STOPS[STATIONS[i]].view);
}

export function Stations() {
  const t = useT();
  const on = useScope((s) => s.rays && s.section && !s.photo);
  const now = useScope((s) => s.station);
  if (!on) return null;
  return (
    <div className={styles.layer}>
      <svg className={styles.lines}>
        {STATIONS.map((id, i) => (
          <g key={id} data-now={now === i} data-off={now !== null && now !== i}>
            <polyline ref={(el) => { lines[i] = el; }} />
            <circle r={3} ref={(el) => { dots[i] = el; }} />
          </g>
        ))}
      </svg>
      {STATIONS.map((id, i) => (
        <button
          key={id}
          type="button"
          ref={(el) => { labels[i] = el; }}
          data-now={now === i}
          data-off={now !== null && now !== i}
          aria-current={now === i ? "step" : undefined}
          onClick={() => visit(i)}
        >
          <b>{i + 1}</b> {t(STOPS[id].name)}
        </button>
      ))}
    </div>
  );
}

const GAP = 29;

export function StationDriver() {
  const size = useThree((s) => s.size), gl = useThree((s) => s.gl);
  /** Whether the window's name hangs under the light. */
  const under = useRef(false);
  useFrame(({ camera }) => {
    if (!labels[0]?.isConnected) return;
    const path = lightPath(useScope.getState()), v = new THREE.Vector3();
    const at = STATIONS.map((id, i) => {
      v.set(...path.stations[id]).project(camera);
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      // A station outside the picture needs no name.
      const show = x > 0 && y > 0 && x < size.width && y < size.height ? "" : "hidden";
      labels[i]!.style.visibility = show;
      dots[i]!.parentElement!.style.visibility = show;
      return { x, y };
    });
    // Names stand left of the tube, above the light that falls in. The mirror's stands on the dark foot.
    const wide = Math.abs(at[7].y - at[2].y) / 236;
    const edge = Math.max(8, at[4].x - Math.max(74, 62 * wide));
    const col = [2, 3, 4, 5, 6, 7].map((i) => { const w = labels[i]!.offsetWidth; return { i, w, x: Math.max(8, edge - w), y: at[i].y, on: !labels[i]!.style.visibility }; });
    const there = col.filter((c) => c.on);
    const { top, bottom } = room(gl.domElement, Math.min(edge, ...there.map((c) => c.x)), edge, size.height);
    let floor = bottom, ceiling = top;
    // Where the light comes in from the left, the lowest name keeps clear of its upper edge.
    const fall = at[1].x - at[0].x;
    if (fall > 60 && there.length) {
      const x = Math.max(there[0].x - 4, at[1].x - (fall * WINDOW_DISTANCE) / WINDOW_NAMED);
      floor = Math.min(floor, at[1].y - ((at[1].y - at[0].y) * (at[1].x - x)) / fall - path.width * wide - 14);
    }
    for (const c of there) { c.y = Math.min(c.y, floor); floor = c.y - GAP; }
    for (const c of there.toReversed()) { c.y = Math.max(c.y, ceiling); ceiling = c.y + GAP; }
    for (const c of col) place(c.i, c.x, c.y, c.x + c.w + 5, at[c.i]);
    const m = labels[1], w = labels[0];
    if (m) place(1, Math.min(size.width - m.offsetWidth - 8, at[1].x + Math.max(56, 44 * wide)), at[1].y + 6, Math.min(size.width - m.offsetWidth - 8, at[1].x + Math.max(56, 44 * wide)) - 5, at[1]);
    if (w) {
      const x = Math.min(size.width - w.offsetWidth - 8, Math.max(8, at[0].x - w.offsetWidth / 2)), off = Math.max(34, 26 * wide);
      // Under the light where the other names need the room above it. It does not jump back at once.
      const apart = under.current ? GAP + 10 : GAP;
      under.current = size.width < 640 || there.some((c) => c.x < x + w.offsetWidth + 8 && c.x + c.w > x - 8 && Math.abs(c.y - (at[0].y - off)) < apart);
      const below = under.current ? -1 : 1, y = at[0].y - below * off;
      w.style.transform = `translate(${x.toFixed(1)}px, ${(y - 13).toFixed(1)}px)`;
      lines[0]?.setAttribute("points", `${at[0].x.toFixed(1)},${(y + 13 * below).toFixed(1)} ${at[0].x.toFixed(1)},${at[0].y.toFixed(1)}`);
      dots[0]?.setAttribute("cx", at[0].x.toFixed(1));
      dots[0]?.setAttribute("cy", at[0].y.toFixed(1));
    }
  });
  return null;
}

function place(i: number, x: number, y: number, from: number, p: { x: number; y: number }) {
  labels[i]!.style.transform = `translate(${x.toFixed(1)}px, ${(y - 13).toFixed(1)}px)`;
  const elbow = from + (p.x > from ? 12 : -12);
  lines[i]?.setAttribute("points", `${from.toFixed(1)},${y.toFixed(1)} ${elbow.toFixed(1)},${y.toFixed(1)} ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  dots[i]?.setAttribute("cx", p.x.toFixed(1));
  dots[i]?.setAttribute("cy", p.y.toFixed(1));
}
