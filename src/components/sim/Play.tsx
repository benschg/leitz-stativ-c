"use client";
import { useEffect, useRef, useState } from "react";
import { irisFor, sharpAt } from "@/lib/assist";
import { darkroom } from "@/lib/darkroom";
import { keep, load, useGame } from "@/lib/game";
import { drive, hands, listen, raise, readHands } from "@/lib/hands";
import { Hunt, RULES } from "@/lib/hunt";
import { useNum, useT } from "@/lib/i18n";
import { pond, SPECIES, SPECIES_ORDER, type Creature } from "@/lib/pond";
import { sound } from "@/lib/sound";
import { useScope, viewOf, type ScopeState } from "@/lib/store";
import styles from "./Play.module.css";
import { TouchPads } from "./TouchPads";

let hunt = new Hunt();
let endedAt = 0;

const isStrong = (s: ScopeState) => s.slot !== 0;
/** Slide position to view position: field radii from the middle, y up, turned round as the tube turns it. */
function seen(s: ScopeState, field: number, c: { x: number; y: number }): [number, number] {
  const a = (s.stageRotation * Math.PI) / 180, dx = c.x + s.stageX, dy = c.y + s.stageY;
  return [(-(Math.cos(a) * dx - Math.sin(a) * dy) * 2) / field, ((Math.sin(a) * dx + Math.cos(a) * dy) * 2) / field];
}

/** No. 3 to find, the middle lens to look closely. Both come up sharp: parfocal, as Leitz promised. */
function swapLens() {
  const s = useScope.getState(), to = isStrong(s) ? 0 : 1;
  const up = viewOf(s).dz;
  s.setSlot(to);
  const now = useScope.getState();
  raise(up - viewOf(now).dz);
  now.set({ iris: irisFor(now.objective) });
  sound.click();
}

function prepare() {
  const s = useScope.getState();
  s.reset({
    specimen: "pond", slots: ["3", "5", "1/12"], slot: 0, objective: "3", drawTube: 152, coarse: sharpAt("3") + 0.02,
    condenserDrop: 2.4, iris: irisFor("3"), stageX: 0, stageY: 0, view: s.view,
  });
}

export function begin() {
  sound.on = useGame.getState().sound;
  sound.wake();
  pond.fill(Math.floor(Math.random() * 1e6));
  hunt = new Hunt();
  prepare();
  useGame.setState({ status: "run", left: RULES.start, score: 0, found: [], all: false, latest: null });
  (document.activeElement as HTMLElement | null)?.blur();
}

const pause = () => {
  const { status } = useGame.getState();
  if (status === "run") useGame.setState({ status: "pause" });
  else if (status === "pause") useGame.setState({ status: "run" });
  pond.halted = useGame.getState().status === "pause";
};

const press = {
  lens: () => {
    const { status } = useGame.getState();
    if (status === "run") swapLens();
    else if (status === "pause") pause();
    // A press meant for the lens must not skip the result.
    else if (performance.now() - endedAt > 1200) begin();
  },
  pause,
};

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  // For trying things out in the browser console: hunt().left = 5
  (window as unknown as { hunt: () => Hunt }).hunt = () => hunt;
}

/** Ring, compass and messages over the eyepiece, and the loop that runs the round. */
export function Hud() {
  const t = useT();
  const num = useNum();
  const root = useRef<SVGSVGElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const arc = useRef<SVGCircleElement>(null);
  const compass = useRef<SVGGElement>(null);
  const place = useRef<SVGTextElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const status = useGame((s) => s.status);
  const latest = useGame((s) => s.latest);
  const say = useRef({ t, num });
  useEffect(() => { say.current = { t, num }; });

  useEffect(() => {
    load();
    prepare();
    pond.fill(1919);
    useGame.setState({ status: "idle" });
    const off = listen(press);
    const hide = () => { if (document.hidden && useGame.getState().status === "run") pause(); };
    document.addEventListener("visibilitychange", hide);
    let id = 0, before = performance.now(), star: Creature | null = null, since = 0, beat = 0, wasK = 0;

    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      const g = useGame.getState();
      const h = readHands(press);
      if (g.status === "run") {
        drive(h, dt);
        let s = useScope.getState(), v = viewOf(s);
        const eye: [number, number] = [-s.stageX, -s.stageY];
        if (g.helper && !h.focus) {
          // Lean the focus towards what is in the middle.
          let c = hunt.target, d = v.field * 0.5;
          if (!c) for (const x of pond.creatures) { const e = Math.hypot(x.x - eye[0], x.y - eye[1]); if (!x.got && e < d) { d = e; c = x; } }
          if (c) raise((c.z - v.dz) * (1 - Math.exp(-dt * 3.2)));
          s = useScope.getState();
          v = viewOf(s);
        }
        const find = hunt.step(dt, pond, v, eye, isStrong(s), g.helper);
        const bell = pond.creatures.find((c) => c.id === "vorticella");
        if (bell) { if (bell.k > 0.5 && wasK <= 0.5 && Math.hypot(bell.x - eye[0], bell.y - eye[1]) < v.field / 2) sound.snap(); wasK = bell.k; }
        if (find) {
          const [x, y] = seen(s, v.field, find.creature);
          const src = darkroom.take?.(x, y, Math.min(1, (SPECIES[find.id].size * 0.72) / (v.field / 2))) ?? "";
          const old = useGame.getState().album[find.id];
          if (src && (!old || old.points <= find.points)) keep({ album: { ...useGame.getState().album, [find.id]: { src, points: find.points } } });
          useGame.setState({ score: hunt.score, found: [...hunt.found], latest: { id: find.id, points: find.points, n: (g.latest?.n ?? 0) + 1 } });
          sound.find();
          beat = 0;
        }
        if (Math.ceil(hunt.left) !== g.left) useGame.setState({ left: Math.ceil(hunt.left) });
        if (hunt.over) {
          endedAt = performance.now();
          useGame.setState({ status: "over", all: hunt.over === "all", score: hunt.score });
          if (hunt.score > useGame.getState().best) keep({ best: hunt.score });
          sound.end(hunt.over === "all");
        }
        show(s, v.field, v.apparent);
      } else if (g.status === "idle") {
        // Nobody at the eyepiece yet: drift after one creature, then another.
        since += dt;
        if (!star || since > 9) { since = 0; const pick = pond.creatures.filter((c) => c !== star && !SPECIES[c.id].small); star = pick[Math.floor(Math.random() * pick.length)]; }
        const s = useScope.getState(), q = 1 - Math.exp(-dt * 1.1);
        s.set({ stageX: s.stageX + (-star.x - s.stageX) * q, stageY: s.stageY + (-star.y - s.stageY) * q });
        raise((star.z - viewOf(s).dz) * q);
      }
    };

    const show = (s: ScopeState, field: number, apparent: number) => {
      const R = 500 * 0.985 * apparent, r = R * RULES.ring, C = 2 * Math.PI * r;
      ring.current?.setAttribute("r", String(r));
      arc.current?.setAttribute("r", String(r));
      const c = hunt.target, p = c?.progress ?? 0;
      arc.current?.setAttribute("stroke-dasharray", `${(p * C).toFixed(1)} ${C.toFixed(1)}`);
      ring.current?.setAttribute("data-on", String(!!c));
      const n = Math.floor(p * 8);
      if (c && n > beat) sound.step(p);
      beat = c ? n : 0;

      const { t: tt, num: nn } = say.current;
      let msg = "";
      if (c) {
        const name = tt(SPECIES[c.id].name);
        if (hunt.tooSmall(isStrong(s)) && p >= 0.25) msg = `${name}: ${tt("too small. Change the lens.", "zu klein. Objektiv wechseln.")}`;
        else if (c.id === "vorticella" && c.k > 0.3) msg = `${name}: ${tt("startled. Gently.", "erschrocken. Sachte.")}`;
        else if (hunt.sharp < 0.45) msg = hunt.error > 0 ? tt("Focus lower ▼", "Tiefer fokussieren ▼") : tt("Focus higher ▲", "Höher fokussieren ▲");
        // Sharper is faster, so keep showing the way until it is really sharp.
        else msg = useGame.getState().helper || hunt.sharp > 0.9 ? name : `${name} ${hunt.error > 0 ? "▼" : "▲"}`;
      }
      if (label.current && label.current.textContent !== msg) label.current.textContent = msg;

      const w = hunt.wanted;
      const g = compass.current;
      if (!g) return;
      if (w && w !== c) {
        const [x, y] = seen(s, field, w), d = Math.hypot(x, y);
        if (d > 0.98) {
          const an = Math.atan2(-y, x);
          g.style.display = "";
          g.setAttribute("transform", `translate(${((R - 46) * Math.cos(an)).toFixed(1)} ${((R - 46) * Math.sin(an)).toFixed(1)}) rotate(${((an * 180) / Math.PI).toFixed(1)})`);
          if (place.current) {
            place.current.textContent = `${tt(SPECIES[w.id].name)} ${nn((d * field) / 2000, 1)} mm`;
            const inward = R - 88;
            place.current.setAttribute("x", (inward * Math.cos(an)).toFixed(1));
            place.current.setAttribute("y", (inward * Math.sin(an) + 7).toFixed(1));
            place.current.setAttribute("text-anchor", Math.cos(an) > 0.35 ? "end" : Math.cos(an) < -0.35 ? "start" : "middle");
            place.current.style.display = "";
          }
          return;
        }
      }
      g.style.display = "none";
      if (place.current) place.current.style.display = "none";
    };

    id = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(id); document.removeEventListener("visibilitychange", hide); off(); hands.pointer = null; pond.halted = false; useGame.setState({ status: "idle" }); };
  }, []);

  return (
    <>
      <svg ref={root} className={styles.hud} viewBox="-500 -500 1000 1000" aria-hidden data-run={status === "run"}>
        <circle ref={ring} className={styles.ring} />
        <circle ref={arc} className={styles.arc} transform="rotate(-90)" />
        <g ref={compass} style={{ display: "none" }}><path className={styles.needle} d="M22 0L-14 -17L-5 0L-14 17Z" /></g>
        <text ref={place} className={styles.place} style={{ display: "none" }} />
      </svg>
      <p ref={label} className={styles.label} data-run={status === "run"} />
      {status === "run" && latest && <Found key={latest.n} />}
      {status !== "run" && <Gate />}
    </>
  );
}

/** Name, points and one fact, for a few seconds after a find. */
function Found() {
  const t = useT();
  const latest = useGame((s) => s.latest)!;
  const sp = SPECIES[latest.id];
  return (
    <div className={styles.found} role="status">
      <strong>{t(sp.name)} <span>+{latest.points}</span></strong>
      {t(sp.fact)}
    </div>
  );
}

/** What stands between you and the drop: start, pause and the end of a round. */
function Gate() {
  const t = useT();
  const num = useNum();
  const { status, all, score, best, found } = useGame();
  return (
    <div className={styles.gate} data-status={status}>
      {status === "idle" && (
        <>
          <h1>{t("Hunt in a water drop", "Jagd im Wassertropfen")}</h1>
          <p>{t("Keep a creature in the ring until the ring closes.", "Halte ein Tierchen im Ring, bis der Ring sich schließt.")}</p>
          <button type="button" onClick={begin}>{t("Start", "Los")}</button>
        </>
      )}
      {status === "pause" && (
        <>
          <h1>{t("Paused", "Pause")}</h1>
          <button type="button" onClick={pause}>{t("Go on", "Weiter")}</button>
        </>
      )}
      {status === "over" && (
        <>
          <h1>{all ? t("All eight found", "Alle acht gefunden") : t("The drop has dried up", "Der Tropfen ist trocken")}</h1>
          <p>{t(`${found.length} of 8 kinds, ${num(score)} points.`, `${found.length} von 8 Arten, ${num(score)} Punkte.`)} {score >= best && score > 0 ? t("Your best yet.", "Neuer Rekord.") : t(`Best: ${num(best)}.`, `Rekord: ${num(best)}.`)}</p>
          <button type="button" onClick={begin}>{t("New drop", "Neuer Tropfen")}</button>
        </>
      )}
    </div>
  );
}

/** Water, points and finds, above the lens. */
export function Tally() {
  const t = useT();
  const num = useNum();
  const { status, left, score, found, best } = useGame();
  const magnification = useScope((s) => Math.round(viewOf(s).magnification));
  const secs = status === "idle" ? RULES.start : left;
  return (
    <dl className={styles.tally}>
      <div className={styles.water} data-low={status === "run" && secs <= 20}>
        <dt>{t("Water left", "Wasser")}</dt>
        <dd><i><b style={{ transform: `scaleX(${Math.min(1, secs / RULES.most)})` }} /></i>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</dd>
      </div>
      <div><dt>{t("Points", "Punkte")}</dt><dd>{num(score)}</dd></div>
      <div><dt>{t("Found", "Gefunden")}</dt><dd>{found.length} / {SPECIES_ORDER.length}</dd></div>
      <div className={styles.best}><dt>{t("Best", "Rekord")}</dt><dd>{num(best)}</dd></div>
      <div><dt>{t("Lens", "Objektiv")}</dt><dd>{magnification}×</dd></div>
      <button type="button" disabled={status !== "run" && status !== "pause"} onClick={(e) => { e.currentTarget.blur(); pause(); }}>{status === "pause" ? t("Go on", "Weiter") : "Pause"}</button>
    </dl>
  );
}

/** Shows where long German names may break. */
const hyphens = (s: string) => s.replace(/(?<=[a-zä])(tierchen|lings|larve)/g, "\u00AD$1");

/** Your own pictures, taken at the moment the ring closed. */
export function Notebook() {
  const t = useT();
  const album = useGame((s) => s.album);
  const found = useGame((s) => s.found);
  const status = useGame((s) => s.status);
  const [open, setOpen] = useState<string | null>(null);
  const seenKinds = SPECIES_ORDER.filter((id) => album[id]).length;
  return (
    <div className={styles.notebook}>
      <h2>{t("Your notebook", "Dein Notizbuch")} <span>{seenKinds} / {SPECIES_ORDER.length}</span></h2>
      <ul>
        {SPECIES_ORDER.map((id) => {
          const p = album[id];
          return (
            <li key={id} data-now={status !== "idle" && found.includes(id)}>
              <button type="button" disabled={!p} aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p ? <img src={p.src} alt="" /> : <span aria-hidden>?</span>}
                {hyphens(t(SPECIES[id].name))}
              </button>
            </li>
          );
        })}
      </ul>
      {open && album[open as keyof typeof album] && <p>{t(SPECIES[open as keyof typeof SPECIES].fact)} {t(`${SPECIES[open as keyof typeof SPECIES].size / 1000} mm long.`, `${String(SPECIES[open as keyof typeof SPECIES].size / 1000).replace(".", ",")} mm lang.`)}</p>}
    </div>
  );
}

/** Reads the pointer over the whole dark area: outside the field means full speed. */
export function useSteering(area: React.RefObject<HTMLElement | null>, lens: React.RefObject<HTMLElement | null>, playing: boolean) {
  useEffect(() => {
    const el = area.current;
    if (!el || !playing) return;
    let origin: { x: number; y: number; t: number; moved: boolean } | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        if (!origin) return;
        const dx = (e.clientX - origin.x) / 62, dy = (e.clientY - origin.y) / 62, d = Math.max(1, Math.hypot(dx, dy));
        if (Math.hypot(dx, dy) > 0.18) origin.moved = true;
        hands.device = "touch";
        hands.stick = { x: dx / d, y: dy / d };
        return;
      }
      const r = lens.current!.getBoundingClientRect(), k = (r.width / 2) * viewOf(useScope.getState()).apparent;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) hands.device = "mouse";
      hands.pointer = { x: (e.clientX - r.left - r.width / 2) / k, y: (e.clientY - r.top - r.height / 2) / k };
    };
    const inLens = (e: PointerEvent) => !!lens.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest("button");
    const down = (e: PointerEvent) => {
      if (!inLens(e)) return;
      if (e.pointerType === "touch") { origin = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; el.setPointerCapture(e.pointerId); }
      else if (e.button === 0 && useGame.getState().status === "run") press.lens();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !origin) return;
      if (!origin.moved && performance.now() - origin.t < 260 && useGame.getState().status === "run") press.lens();
      origin = null;
      hands.stick = { x: 0, y: 0 };
    };
    const leave = (e: PointerEvent) => { if (e.pointerType !== "touch") hands.pointer = null; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      hands.pointer = null;
      hands.stick = { x: 0, y: 0 };
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
    };
  }, [area, lens, playing]);
}

export function PlayPads() {
  const status = useGame((s) => s.status);
  return <TouchPads live={status === "run"} onLens={press.lens} onPause={pause} />;
}
