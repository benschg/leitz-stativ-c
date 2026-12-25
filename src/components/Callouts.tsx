"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useLang, useT } from "@/lib/i18n";
import { KEY_PARTS, PART, PARTS, type PartId } from "@/lib/parts";
import { useScope } from "@/lib/store";
import { anchors } from "./model/rig";
import styles from "./Callouts.module.css";

/**
 * Names with leader lines in two columns, the way Leitz labelled Fig. 1.
 * The driver runs inside the canvas and writes straight to the DOM each frame.
 */
const labelEls = new Map<PartId, HTMLButtonElement>();
const lineEls = new Map<PartId, SVGPolylineElement>();
const dotEls = new Map<PartId, SVGCircleElement>();
/** Measured label widths; cleared when the language or typeface changes. */
const widths = new Map<PartId, number>();

const GAP = 25;
const MARGIN = 14;

interface Box { left: number; right: number; top: number; bottom: number }
/** What else lies on the picture, above and below. Looked up now and then, not for each frame. */
const taken = { at: -Infinity, high: [] as Box[], low: [] as Box[] };

/** How far up and down names may stand that reach from `left` to `right`, so that none ends up behind a button or the caption. */
export function room(canvas: HTMLElement, left: number, right: number, height: number) {
  const now = performance.now(), scene = canvas.closest<HTMLElement>("[data-ready]");
  if (scene && now - taken.at > 200) {
    taken.at = now;
    const o = scene.getBoundingClientRect();
    const boxes = (what: string) => [...scene.querySelectorAll(what)].map((el) => el.getBoundingClientRect()).filter((b) => b.width)
      .map((b) => ({ left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, bottom: b.bottom - o.top }));
    taken.high = boxes("[data-switch]");
    taken.low = boxes("[data-tools], [data-hint], [data-caption]");
  }
  const meets = (b: Box) => left < b.right + 6 && right > b.left - 6;
  return {
    top: Math.max(MARGIN + 12, ...taken.high.filter(meets).map((b) => b.bottom + 16)),
    bottom: Math.min(height - MARGIN - 12, ...taken.low.filter(meets).map((b) => b.top - 16)),
  };
}

export function Callouts() {
  const t = useT();
  const { lang } = useLang();
  useEffect(() => { widths.clear(); }, [lang]);
  const labels = useScope((s) => s.labels);
  const selected = useScope((s) => s.selected);
  const hovered = useScope((s) => s.hovered);
  const focus = useScope((s) => s.focus);
  const photo = useScope((s) => s.photo), rays = useScope((s) => s.rays);
  // Whole, the stand gets only the names one needs to use it. Apart or cut open there is room for all.
  const few = useScope((s) => s.explode < 0.25 && !s.section), section = useScope((s) => s.section);
  const visible = (id: PartId) => {
    if (photo || (section && PART[id].cut === null)) return false;
    if (selected === id || hovered === id || focus?.includes(id)) return true;
    return labels && !rays && !focus && (!few || KEY_PARTS.has(id));
  };
  return (
    <div className={styles.layer} aria-hidden={!labels}>
      <svg className={styles.lines}>
        {PARTS.map((p) => {
          const on = visible(p.id);
          const hot = selected === p.id || hovered === p.id;
          return (
            <g key={p.id} data-on={on} data-hot={hot} data-calm={!!selected && !hot}>
              <polyline ref={(el) => { if (el) lineEls.set(p.id, el); else lineEls.delete(p.id); }} />
              <circle r={2.2} ref={(el) => { if (el) dotEls.set(p.id, el); else dotEls.delete(p.id); }} />
            </g>
          );
        })}
      </svg>
      {PARTS.map((p) => (
        <button
          key={p.id}
          type="button"
          tabIndex={visible(p.id) ? 0 : -1}
          className={styles.label}
          data-on={visible(p.id)}
          data-hot={selected === p.id || hovered === p.id}
          data-calm={!!selected && selected !== p.id && hovered !== p.id}
          ref={(el) => { if (el) labelEls.set(p.id, el); else labelEls.delete(p.id); }}
          onClick={() => useScope.getState().set({ selected: selected === p.id ? null : p.id })}
          onPointerEnter={() => useScope.getState().set({ hovered: p.id })}
          onPointerLeave={() => useScope.getState().set({ hovered: null })}
        >
          {t(p.name)}
        </button>
      ))}
    </div>
  );
}

/** Whether two leader lines cross that start one below the other at `x`. */
const cross = (x: number, a: Item, b: Item) => {
  // Compared where the shorter one ends.
  const [near, far] = Math.abs(a.x - x) < Math.abs(b.x - x) ? [a, b] : [b, a], long = far.x - x;
  if (Math.abs(long) < 1) return false;
  const y = far.ty + ((far.y - far.ty) * (near.x - x)) / long;
  return near.ty > far.ty ? near.y < y : near.y > y;
};

interface Item { id: PartId; x: number; y: number; w: number; left: boolean; /** Where the name goes. */ tx: number; ty: number; above: boolean }

export function CalloutDriver() {
  const size = useThree((s) => s.size), gl = useThree((s) => s.gl);
  const side = useRef(new Map<PartId, boolean>());
  const shown = useRef(new Map<PartId, number>());
  const v = useRef(new THREE.Vector3());

  useFrame(({ camera }, dt) => {
    const items: Item[] = [];
    let min = Infinity, max = -Infinity;
    for (const { id } of PARTS) {
      const a = anchors.get(id);
      const el = labelEls.get(id);
      if (!a || !el) continue;
      a.getWorldPosition(v.current).project(camera);
      const x = ((v.current.x + 1) / 2) * size.width;
      const y = ((1 - v.current.y) / 2) * size.height;
      min = Math.min(min, x);
      max = Math.max(max, x);
      // What lies outside the picture needs no name.
      const out = x < -6 || y < -6 || x > size.width + 6 || y > size.height + 6 || v.current.z > 1;
      const line = lineEls.get(id)?.parentElement;
      el.style.visibility = out ? "hidden" : "";
      if (line) line.style.visibility = el.style.visibility;
      if (out) continue;
      if (el.dataset.on !== "true") continue;
      let w = widths.get(id);
      if (!w) { w = el.offsetWidth; widths.set(id, w); }
      items.push({ id, x, y, w, left: true, tx: 0, ty: y, above: false });
    }
    if (!items.length) return;
    // Median split with hysteresis keeps the two columns balanced and calm while orbiting.
    const xs = items.map((i) => i.x).sort((a, b) => a - b);
    const mid = xs[xs.length >> 1];
    // Not across the light: the mirror is named on the side away from the window.
    const beam = useScope.getState().rays ? ((v.current.set(0, -70, -320).project(camera).x + 1) / 2) * size.width : null;
    for (const it of items) {
      const prev = side.current.get(it.id);
      const bias = prev === undefined ? 0 : prev ? 14 : -14;
      it.left = it.id === "mirror" && beam !== null ? beam > it.x : items.length === 1 ? it.x < size.width / 2 : it.x < mid + bias;
      side.current.set(it.id, it.left);
    }
    const pad = 34;
    for (const left of [true, false]) {
      const edge = left ? Math.max(MARGIN, min - pad) : Math.min(size.width - MARGIN, max + pad);
      const col = items.filter((i) => i.left === left);
      for (const it of col) {
        it.tx = left ? Math.max(MARGIN, edge - it.w) : Math.min(size.width - MARGIN - it.w, edge);
        // Without room beside it the name goes above, so that it does not cover what it names.
        it.above = left ? it.tx + it.w + 8 > it.x : it.tx - 8 < it.x;
        if (it.above) it.ty = it.y - 24;
      }
      if (!col.length) continue;
      col.sort((a, b) => a.ty - b.ty);
      const { top, bottom } = room(gl.domElement, Math.min(...col.map((i) => i.tx)), Math.max(...col.map((i) => i.tx + i.w)), size.height);
      const gap = Math.min(GAP, (bottom - top) / Math.max(1, col.length - 1));
      let cur = top - gap;
      for (const it of col) { it.ty = Math.max(it.ty, cur + gap); cur = it.ty; }
      let over = bottom;
      for (let i = col.length - 1; i >= 0; i--) { if (col[i].ty > over) col[i].ty = over; over = col[i].ty - gap; }
      // Neighbours whose lines cross change places.
      const bend = left ? edge + 16 : edge - 16, named = col.filter((i) => !i.above);
      for (let swaps = 0, i = 0; i < named.length - 1 && swaps < 60; i++) {
        const a = named[i], b = named[i + 1];
        if (!cross(bend, a, b)) continue;
        [a.ty, b.ty] = [b.ty, a.ty];
        [named[i], named[i + 1]] = [b, a];
        swaps++;
        i = Math.max(-1, i - 2);
      }
      for (const it of col) {
        const last = shown.current.get(it.id);
        const y = last === undefined ? it.ty : last + (it.ty - last) * (1 - Math.exp(-dt * 16));
        shown.current.set(it.id, y);
        const x = it.tx;
        const el = labelEls.get(it.id)!;
        el.style.transform = `translate(${x.toFixed(1)}px, ${(y - 11).toFixed(1)}px)`;
        const lx = left ? x + it.w + 4 : x - 4;
        const elbow = left ? lx + 12 : lx - 12;
        const from = it.above
          ? `${Math.min(x + it.w - 6, Math.max(x + 6, it.x)).toFixed(1)},${(y + 9).toFixed(1)}`
          : `${lx.toFixed(1)},${y.toFixed(1)} ${elbow.toFixed(1)},${y.toFixed(1)}`;
        lineEls.get(it.id)?.setAttribute("points", `${from} ${it.x.toFixed(1)},${it.y.toFixed(1)}`);
        const dot = dotEls.get(it.id);
        dot?.setAttribute("cx", it.x.toFixed(1));
        dot?.setAttribute("cy", it.y.toFixed(1));
      }
    }
  });
  return null;
}
