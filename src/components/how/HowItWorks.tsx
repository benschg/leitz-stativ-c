"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { glide, sharpAt, stopGlide } from "@/lib/assist";
import { useT } from "@/lib/i18n";
import type { PartId } from "@/lib/parts";
import { IDEAL, useScope, type CameraView, type ScopeState } from "@/lib/store";
import { tx, type Text } from "@/lib/text";
import { HOME, Scene } from "../Scene";
import { Icon } from "../ui/Icon";
import { Toggle } from "../ui/Toggle";
import { Card, Cone, Oil } from "./Figures";
import styles from "./HowItWorks.module.css";

interface Chapter {
  id: string;
  title: Text;
  view: CameraView;
  state: Partial<ScopeState>;
}

const lensOff: Partial<ScopeState> = { objective: "3", slot: 0, coarse: IDEAL.coarse, oil: false };

const CHAPTERS: Chapter[] = [
  { id: "purpose", title: tx("How it works", "So funktioniert's"), view: HOME, state: { ...lensOff } },
  { id: "light", title: tx("Light climbs through it", "Das Licht steigt hindurch"), view: { position: [-720, 84, 10], target: [0, 30, 18] }, state: { ...lensOff, section: true, rays: true } },
  { id: "power", title: tx("Two lenses multiply", "Zwei Linsen multiplizieren sich"), view: { position: [520, 190, -330], target: [0, 92, -6] }, state: { ...lensOff, focus: ["eyepiece", "obj3"] } },
  { id: "cone", title: tx("Fine detail needs a wide cone", "Feine Details brauchen einen weiten Kegel"), view: { position: [205, 34, -128], target: [0, 22, -12] }, state: { ...lensOff, rays: true } },
  { id: "oil", title: tx("Why the strongest lens needs oil", "Warum das stärkste Objektiv Öl braucht"), view: { position: [118, 25, -62], target: [0, 10, -2] }, state: { objective: "1/12", slot: 2, coarse: sharpAt("1/12") + 0.6, oil: true, rays: true } },
  { id: "focus", title: tx("Two focus drives", "Zwei Triebe"), view: { position: [330, 190, 330], target: [0, 86, 34] }, state: { ...lensOff, focus: ["coarse", "fineDrive", "fineKnobs", "carriage"] } },
  { id: "irises", title: tx("Two irises", "Zwei Blenden"), view: { position: [235, 18, -285], target: [0, -40, 0] }, state: { ...lensOff, focus: ["irisCarrier", "cylIris", "mirror"], rays: true } },
  { id: "pencil", title: tx("Numbers in red pencil", "Zahlen in Rotstift"), view: { position: [430, 330, -270], target: [0, 120, 0] }, state: { ...lensOff } },
];

function show(c: Chapter) {
  const { view: _v, viewId: _i, plate: _p, explode, coarse, fineTurns, ...rest } = IDEAL;
  const s = useScope.getState();
  s.set({ ...rest, ...c.state, coarse: s.coarse, labels: false } as Partial<ScopeState>);
  glide({ explode, fineTurns, coarse: c.state.coarse ?? coarse }, 900);
  s.goTo(c.view);
}

/** On an upright phone or tablet the picture covers the upper half, so chapters start below it. */
const UPRIGHT = "(max-width: 1020px) and (min-height: 521px), (max-width: 599px)";
const narrow = () => window.matchMedia(UPRIGHT).matches;

/** Text scrolls, the instrument stays and turns to what is being explained. */
export function HowItWorks() {
  const t = useT();
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const steps = useRef<HTMLElement>(null);
  /** The chapter a button leads to. Those passed on the way there are not shown. */
  const aim = useRef<number | null>(null);

  const go = useCallback((i: number) => {
    const el = refs.current[i];
    if (!el || !steps.current) return;
    aim.current = i;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (narrow()) return el.scrollIntoView({ behavior, block: "start" });
    // Into the middle between menu and buttons. What is taller than that starts at the top.
    const from = el.firstElementChild!.getBoundingClientRect().top, to = el.lastElementChild!.getBoundingClientRect().bottom;
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav")), bottom = steps.current.getBoundingClientRect().top;
    window.scrollTo({ top: window.scrollY + from - top - Math.max(16, (bottom - top - (to - from)) / 2), behavior });
  }, []);

  useEffect(() => {
    const free = () => { aim.current = null; };
    const key = (e: KeyboardEvent) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return free();
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input, select")) return;
      go((aim.current ?? active) + d);
    };
    window.addEventListener("wheel", free, { passive: true });
    window.addEventListener("touchmove", free, { passive: true });
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("wheel", free); window.removeEventListener("touchmove", free); window.removeEventListener("keydown", key); };
  }, [active, go]);

  useEffect(() => {
    const s = useScope.getState();
    s.reset();
    s.goTo(HOME);
    return stopGlide;
  }, []);

  /** Counts how often the device was turned. */
  const [turned, setTurned] = useState(0);
  useEffect(() => {
    const m = window.matchMedia(UPRIGHT), turn = () => setTurned((n) => n + 1);
    m.addEventListener("change", turn);
    return () => m.removeEventListener("change", turn);
  }, []);

  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const i = refs.current.indexOf(e.target as HTMLElement);
          if (!e.isIntersecting || (aim.current !== null && aim.current !== i)) continue;
          aim.current = null;
          setActive(i);
        }
      },
      { rootMargin: narrow() ? "-64% 0px -32% 0px" : "-48% 0px -48% 0px" },
    );
    for (const el of refs.current) if (el) seen.observe(el);
    return () => seen.disconnect();
  }, [turned]);

  useEffect(() => { show(CHAPTERS[active]); }, [active]);

  const body: Record<string, ReactNode> = {
    purpose: (
      <>
        <p>{t("A laboratory microscope looks through things, not at them: blood, bacteria, tissue, pond water.", "Ein Labormikroskop schaut durch Dinge hindurch, nicht darauf: Blut, Bakterien, Gewebe, Teichwasser.")}</p>
        <p>{t("Clinics used this model every day. A coin or a beetle stays dark, because no light gets through.", "Kliniken nutzten dieses Modell täglich. Eine Münze oder ein Käfer bleibt dunkel, weil kein Licht hindurchkommt.")}</p>
      </>
    ),
    light: (
      <>
      <ol className={styles.path}>
        <li><b>{t("Mirror", "Spiegel")}</b> {t("catches daylight.", "fängt Tageslicht ein.")}</li>
        <li><b>{t("Condenser", "Kondensor")}</b> {t("gathers it on the specimen.", "bündelt es im Präparat.")}</li>
        <li><b>{t("Objective", "Objektiv")}</b> {t("forms an enlarged image inside the tube.", "erzeugt im Tubus ein vergrößertes Bild.")}</li>
        <li><b>{t("Eyepiece", "Okular")}</b> {t("enlarges that image once more for your eye.", "vergrößert dieses Bild noch einmal für dein Auge.")}</li>
      </ol>
      <p className={styles.go}><Link href="/?view=light">{t("Follow it step by step", "Schritt für Schritt folgen")}</Link></p>
      </>
    ),
    power: (
      <>
        <p>{t("Objective times eyepiece gives the magnification. Your card has the results. Pick a number.", "Objektiv mal Okular ergibt die Vergrößerung. Deine Karte nennt die Ergebnisse. Wähle eine Zahl.")}</p>
        <Card />
      </>
    ),
    cone: (
      <>
        <p>{t("Magnifying only makes things bigger. How much detail you see depends on how wide a cone of light the lens takes in.", "Vergrößern macht nur größer. Wie viele Details du siehst, hängt davon ab, wie weit der Lichtkegel ist, den die Linse aufnimmt.")}</p>
        <Cone />
      </>
    ),
    oil: (
      <>
        <p>{t("Slanting rays bend away when they leave glass for air. Oil bends light like glass does, so they run straight on into the lens.", "Schräge Strahlen knicken weg, wenn sie aus Glas in Luft treten. Öl bricht Licht wie Glas, also laufen sie gerade weiter in die Linse.")}</p>
        <Oil />
      </>
    ),
    focus: <Drives />,
    irises: (
      <>
        <p>{t("The lower iris trades contrast for detail: narrow gives strong edges, wide gives fine lines.", "Die untere Blende wägt ab: eng gibt kräftige Kanten, weit gibt feine Linien.")}</p>
        <p>{t("The upper iris is for weak lenses, when the condenser is swung out.", "Die obere ist für schwache Objektive, wenn der Kondensor ausgeschwenkt ist.")}</p>
      </>
    ),
    pencil: (
      <>
        <p>{t("Someone calibrated this microscope for measuring. With eyepiece III and No. 7, one division of the eyepiece scale is 2.65 µm on the specimen.", "Jemand hat dieses Mikroskop zum Messen geeicht. Mit Okular III und Nr. 7 entspricht ein Skalenteil 2,65 µm im Präparat.")}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.photo} src="/photos/card.jpg" alt={t("Your card, with red numbers under the eyepiece III column", "Deine Karte mit roten Zahlen unter der Spalte Okular III")} />
        <p className={styles.go}>
          <Link href="/simulator?lesson=measure">{t("Measure a blood cell", "Eine Blutzelle messen")}</Link>
          <Link href="/simulator">{t("Start in the simulator", "Im Simulator beginnen")}</Link>
        </p>
      </>
    ),
  };

  return (
    <main className={styles.page}>
      <div className={styles.stage}><Scene /></div>
      <div className={styles.text}>
        {CHAPTERS.map((c, i) => {
          const H = i === 0 ? "h1" : "h2";
          return (
            <section key={c.id} id={c.id} ref={(el) => { refs.current[i] = el; }} data-active={i === active}>
              <H>{t(c.title)}</H>
              {body[c.id]}
            </section>
          );
        })}
        <nav ref={steps} className={styles.steps} aria-label={t("Chapters", "Kapitel")}>
          <button type="button" onClick={() => go((aim.current ?? active) - 1)} disabled={active === 0} aria-label={t("Back", "Zurück")}><Icon name="prev" /></button>
          <ol>
            {CHAPTERS.map((c, i) => (
              <li key={c.id}><button type="button" title={t(c.title)} aria-label={t(c.title)} aria-current={i === active ? "step" : undefined} onClick={() => go(i)} /></li>
            ))}
          </ol>
          {active === CHAPTERS.length - 1
            ? <Link className={styles.next} href="/simulator">{t("Simulator", "Simulator")}<Icon name="next" /></Link>
            : <button type="button" className={styles.next} onClick={() => go((aim.current ?? active) + 1)}>{t("Next", "Weiter")}<Icon name="next" /></button>}
        </nav>
      </div>
    </main>
  );
}

function Drives() {
  const t = useT();
  const [side, setSide] = useState<"coarse" | "fine" | null>(null);
  const run = (which: "coarse" | "fine") => {
    const s = useScope.getState();
    const parts: PartId[] = which === "coarse" ? ["coarse", "bodyTube"] : ["fineDrive", "fineKnobs", "carriage"];
    setSide(which);
    s.set({ focus: parts });
    if (which === "coarse") glide({ coarse: s.coarse > 15 ? 0 : 30 }, 2600);
    else glide({ fineTurns: s.fineTurns > 11 ? 0.2 : 14.8 }, 5200);
  };
  return (
    <>
      <p>{t("Coarse: a toothed rack, about 2 cm per turn. Fine: a worm and a heart-shaped cam, 0.2 mm per turn.", "Grob: eine Zahnstange, etwa 2 cm je Umdrehung. Fein: Schnecke und Herzkurve, 0,2 mm je Umdrehung.")}</p>
      <p>{t("One mark on the fine drum is 0.002 mm, a quarter of a blood cell.", "Ein Strich auf der Feintrommel ist 0,002 mm, ein Viertel einer Blutzelle.")}</p>
      <p className={styles.go}>
        <Toggle on={side === "coarse"} onClick={() => run("coarse")}>{t("Turn the coarse drive", "Grobtrieb drehen")}</Toggle>
        <Toggle on={side === "fine"} onClick={() => run("fine")}>{t("Turn the fine drive", "Feintrieb drehen")}</Toggle>
      </p>
    </>
  );
}
