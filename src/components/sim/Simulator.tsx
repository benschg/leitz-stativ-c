"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { stopGlide } from "@/lib/assist";
import { useGame } from "@/lib/game";
import { drive, listen, readHands } from "@/lib/hands";
import { useNum, useT } from "@/lib/i18n";
import { FREE, LESSONS, type ControlId, type Look, type Step } from "@/lib/lessons";
import { useScope, viewOf, type CameraView } from "@/lib/store";
import { Scene } from "../Scene";
import { Icon } from "../ui/Icon";
import { Choice } from "../ui/Toggle";
import { Coach } from "./Coach";
import { Controls } from "./Controls";
import { EyepieceView } from "./EyepieceView";
import { Hud, Notebook, PlayPads, Tally, useSteering } from "./Play";
import styles from "./Simulator.module.css";
import { Steering } from "./Steering";

const LOOKS: Record<Look, CameraView> = {
  whole: { position: [640, 210, -400], target: [0, 27, 20] },
  side: { position: [262, 34, -112], target: [0, 19, 0] },
  below: { position: [235, 6, -285], target: [0, -62, 14] },
};

/** Outside the game, joystick and held keys work the instrument as well. */
function useHandsOn(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const press = {
      lens: () => { const s = useScope.getState(); s.setSlot(((s.slot + 1) % 3) as 0 | 1 | 2); },
      pause: () => {},
    };
    const off = listen(press);
    let id = 0, before = performance.now();
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      const h = readHands(press);
      if (h.x || h.y || h.focus) { stopGlide(); drive(h, Math.min(0.05, (now - before) / 1000)); }
      before = now;
    };
    id = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(id); off(); };
  }, [on]);
}

const DONE = "lessons";

export function Simulator() {
  const t = useT();
  const [mode, setMode] = useState<"learn" | "play">("learn");
  useHandsOn(mode === "learn");
  const [lesson, setLesson] = useState(0);
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState<string[]>([]);
  const [look, setLook] = useState<Look>("whole");
  const looking = useRef<Look>("whole");
  const L = LESSONS[lesson];
  const current: Step | undefined = L?.steps[step];

  /** Swings the 3D view to where the action is. `again` also returns from a turned view. */
  const onLook = useCallback((l: Look, again = false) => {
    if (looking.current === l && !again) return;
    looking.current = l;
    setLook(l);
    useScope.getState().goTo(LOOKS[l]);
  }, []);

  const begin = (i: number) => {
    stopGlide();
    setLesson(i);
    setStep(0);
    const { view } = useScope.getState();
    useScope.getState().reset({ ...(LESSONS[i]?.start ?? FREE), view });
    onLook(LESSONS[i]?.steps[0].look ?? "whole");
  };

  useEffect(() => {
    try { setFinished(JSON.parse(localStorage.getItem(DONE) ?? "[]")); } catch { /* first visit */ }
    // Other pages link here with ?lesson=…
    const q = new URLSearchParams(window.location.search);
    const i = LESSONS.findIndex((x) => x.id === q.get("lesson"));
    if (q.has("play")) setMode("play");
    else if (i > 0) begin(i);
    else useScope.getState().reset({ ...LESSONS[0].start });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!L || step < L.steps.length || finished.includes(L.id)) return;
    const all = [...finished, L.id];
    setFinished(all);
    try { localStorage.setItem(DONE, JSON.stringify(all)); } catch { /* not remembered, then */ }
  }, [L, step, finished]);

  // Watches the instrument and ticks a step off once its condition has held for a moment.
  useEffect(() => {
    if (mode === "play") return;
    if (current?.look) onLook(current.look);
    const done = current?.done;
    if (!done) return;
    const from = useScope.getState();
    let timer = 0;
    const holds = () => done(useScope.getState(), viewOf(useScope.getState()), from);
    const check = () => {
      if (timer || !holds()) return;
      timer = window.setTimeout(() => { timer = 0; if (holds()) setStep((n) => n + 1); else check(); }, 500);
    };
    const unsub = useScope.subscribe(check);
    check();
    return () => { unsub(); window.clearTimeout(timer); };
  }, [current, onLook, mode]);

  const names = [...LESSONS.map((x) => t(x.name)), t("Free practice", "Freies Üben")];
  return (
    <main className={styles.page} data-mode={mode}>
      <section className={styles.lesson} aria-label={mode === "play" ? t("Game", "Spiel") : t("Lessons", "Lektionen")}>
        <div className={styles.mode}>
          <Choice
            label={t("Learn or play", "Lernen oder spielen")}
            value={mode}
            options={[{ value: "learn" as const, label: t("Learn", "Lernen") }, { value: "play" as const, label: t("Play", "Spielen") }]}
            onChange={(m) => { if (m === mode) return; setMode(m); if (m === "learn") begin(lesson); else onLook("whole"); }}
          />
        </div>
        {mode === "play" ? <Notebook /> : (
          <>
            {/* On a phone the list folds up into a menu. */}
            <select value={lesson} onChange={(e) => begin(+e.target.value)} aria-label={t("Choose a lesson", "Lektion wählen")}>
              {names.map((n, i) => <option key={i} value={i}>{LESSONS[i] ? `${i + 1}. ${n}` : n}</option>)}
            </select>
            <ol className={styles.lessons}>
              {names.map((n, i) => {
                const done = !!LESSONS[i] && finished.includes(LESSONS[i].id);
                return (
                  <li key={i}>
                    <button type="button" aria-current={i === lesson ? "true" : undefined} onClick={() => begin(i)}>
                      <span>{LESSONS[i] ? i + 1 : "–"}</span>{n}{done && <i role="img" aria-label={t("done", "geschafft")}>✓</i>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </section>

      <div className={styles.view}>
        <section className={styles.scope} aria-label={t("The microscope", "Das Mikroskop")}>
          <Scene home={LOOKS.whole} night={0.5} />
          <div className={styles.looks}>
            <Choice
              label={t("Look from", "Blick von")}
              value={look}
              options={[{ value: "whole" as Look, label: t("Whole", "Ganz") }, { value: "side" as Look, label: t("Lens", "Linse") }, { value: "below" as Look, label: t("Light", "Licht") }]}
              onChange={(l) => onLook(l, true)}
            />
            <Rays />
          </div>
        </section>
        {mode === "play" ? <DarkEye /> : <Eye hint={current?.at} />}
        {mode === "learn" && <Coach lesson={lesson} step={step} onStep={setStep} onLesson={begin} />}
      </div>

      <section className={styles.panel} aria-label={t("Controls", "Bedienung")}>
        {mode === "play" ? <Steering /> : <Controls hint={current?.at} free={!L} onLook={onLook} />}
      </section>
    </main>
  );
}

function Rays() {
  const t = useT();
  const rays = useScope((s) => s.rays), name = t("Show the light", "Licht zeigen");
  return <button type="button" className={styles.rays} aria-pressed={rays} title={name} aria-label={name} onClick={() => useScope.getState().set({ rays: !rays })}><Icon name="light" size={20} /></button>;
}

/** The eyepiece in the game: nothing but the bright field in the dark. */
function DarkEye() {
  const t = useT();
  const area = useRef<HTMLElement>(null), lens = useRef<HTMLDivElement>(null);
  const running = useGame((s) => s.status === "run");
  useSteering(area, lens, true);
  useEffect(() => { if (running) area.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [running]);
  return (
    <section ref={area} className={styles.eye} aria-label={t("Eyepiece", "Okular")}>
      <Tally />
      <div className={styles.well}>
        <div ref={lens} className={styles.lens}><EyepieceView still /><Hud /></div>
      </div>
      <PlayPads />
    </section>
  );
}

/** The eyepiece while learning. Figures stand in the corners the round picture leaves free. */
function Eye({ hint }: { hint?: ControlId }) {
  const t = useT();
  const num = useNum();
  const v = useScope(viewOf);
  const closer = useScope((s) => s.closer);
  const field = v.field >= 1000 ? `${num(v.field / 1000, 2)} mm` : `${num(v.field)} µm`;
  return (
    <section className={styles.eye} aria-label={t("Eyepiece", "Okular")}>
      <div className={styles.well}>
        <div className={styles.lens} data-hint={hint === "image"}><EyepieceView zoom={closer} /></div>
      </div>
      <p className={styles.power}><strong>{num(v.magnification)}<i>×</i></strong><span>{t("Field", "Sehfeld")} {field}</span></p>
      <details className={styles.values}>
        <summary>{t("Values", "Werte")}</summary>
        <dl>
          <dt>{t("Finest detail", "Feinstes Detail")}</dt><dd>{num(v.resolution, 2)} µm</dd>
          <dt>{t("Sharp depth", "Schärfentiefe")}</dt><dd>{num(v.depthOfField, v.depthOfField < 10 ? 1 : 0)} µm</dd>
          <dt>{t("Gap to the glass", "Abstand zum Glas")}</dt><dd>{num(v.gap, v.gap < 1 ? 2 : 1)} mm</dd>
        </dl>
      </details>
      <button type="button" className={styles.closer} data-hint={hint === "closer"} aria-pressed={closer === 3} onClick={() => useScope.getState().set({ closer: closer === 3 ? 1 : 3 })}>
        <Icon name="plus" size={18} /><span>{t("Look closer", "Näher ansehen")}</span>
      </button>
    </section>
  );
}
