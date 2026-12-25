"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { glide, irisFor, sharpAt, stopGlide } from "@/lib/assist";
import { stopDemo } from "@/lib/demo";
import { useEra } from "@/lib/era";
import { useNum, useT } from "@/lib/i18n";
import { STATIONS } from "@/lib/lightpath";
import { PART, type PartId } from "@/lib/parts";
import { PHOTO_CAMERAS } from "@/lib/specs";
import { LIGHT_VIEW, STOPS } from "@/lib/stations";
import { AS_PHOTOGRAPHED, IDEAL, useScope, type CameraView, type ScopeState, type SlotIndex } from "@/lib/store";
import { tx, type Text } from "@/lib/text";
import styles from "./ModelView.module.css";
import { foldAll, PartDetail, PartIndex, PartNames, select, step } from "./PartPanel";
import { HOME, Scene } from "./Scene";
import { visit } from "./Stations";
import { Icon, type IconName } from "./ui/Icon";
import { Slider } from "./ui/Slider";
import { Choice } from "./ui/Toggle";

type ViewId = "whole" | "apart" | "cut" | "light" | "photos";

/** The cut removes the left half, so this is the side to look from. */
const CUT_SIDE: CameraView = { position: [-770, 90, 10], target: [0, 28, 24] };

const VIEWS: { id: ViewId; icon: IconName; name: Text; from: CameraView }[] = [
  { id: "whole", icon: "whole", name: tx("Whole", "Ganz"), from: HOME },
  { id: "apart", icon: "apart", name: tx("Apart", "Zerlegt"), from: HOME },
  { id: "cut", icon: "cut", name: tx("Cutaway", "Schnitt"), from: CUT_SIDE },
  { id: "light", icon: "light", name: tx("Light", "Licht"), from: LIGHT_VIEW },
  { id: "photos", icon: "photo", name: tx("Photos", "Fotos"), from: HOME },
];

const get = () => useScope.getState();
const isView = (v: string | null): v is ViewId => VIEWS.some((x) => x.id === v);

/** Everything back to how the instrument is used, whatever was shown before. */
const settled = (): Partial<ScopeState> => {
  const { view: _v, viewId: _i, plate: _p, labels: _l, explode: _e, ...rest } = IDEAL;
  return rest;
};

export function ModelView() {
  const t = useT();
  const { era } = useEra();
  const [view, setView] = useState<ViewId>("whole");
  const selected = useScope((s) => s.selected);
  /** Close to one part or station, where a title for the whole figure would be in the way. */
  const near = useScope((s) => !!s.selected || s.station !== null);

  const open = (v: ViewId, at?: number) => {
    stopDemo();
    stopGlide();
    foldAll();
    setView(v);
    if (v === "photos") return get().set({ ...settled(), ...AS_PHOTOGRAPHED, photo: "left" });
    // On a phone there is no room for all names.
    const names = v === "whole" || (window.innerWidth > 720 && window.innerHeight > 520);
    get().set({ ...settled(), section: v === "cut" || v === "light", rays: v === "light", labels: names });
    glide({ explode: v === "apart" ? 1 : 0 }, v === "apart" ? 1900 : 900);
    if (v === "light") visit(at ?? null);
    else get().goTo(VIEWS.find((x) => x.id === v)!.from);
  };

  useEffect(() => {
    get().reset({ labels: true });
    // Other pages link here with ?part=… or ?view=…
    const q = new URLSearchParams(window.location.search), part = q.get("part"), v = q.get("view");
    if (isView(v)) open(v);
    else if (part && part in PART) select(part as PartId);
    return stopDemo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input, select")) return;
      const s = get(), d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (e.key === "Escape") { if (s.selected) select(null); else if (s.station !== null) visit(null); }
      else if (d && s.selected) step(d);
      else if (d && s.rays) walk(d);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const home = () => {
    if (view === "light") return visit(null);
    select(null);
    get().goTo(VIEWS.find((x) => x.id === view)!.from);
  };

  const figure = { whole: 1, cut: 2, apart: 3, light: 4, photos: 0 }[view];
  const about = { whole: "", cut: t(", in section", ", im Schnitt"), light: t(", path of the light", ", Gang des Lichts"), apart: t(", in parts", ", zerlegt"), photos: "" }[view];
  return (
    <main className={styles.page} data-view={view}>
      <div className={styles.stage}>
        <Scene enter tools onHome={home} hint={view === "whole" && !selected}>
          {era === "1919" && view !== "photos" && (
            <>
              {!near && <p className={styles.caption} data-caption>Fig. {figure}. <i>Stativ C{about}.</i></p>}
              <div className={styles.plate} data-switch><Plate /></div>
            </>
          )}
        </Scene>
      </div>

      <div className={styles.bar}>
        <div className={styles.views} role="group" aria-label={t("What to show", "Was zu sehen ist")}>
          {VIEWS.map((v) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => open(v.id)}>
              <Icon name={v.icon} />
              {t(v.name)}
            </button>
          ))}
        </div>
        <div className={styles.control}>
          {view === "whole" && <p>{t("Pick a part to see what it does.", "Wähl ein Teil und sieh, was es tut.")}</p>}
          {view === "whole" && era === "1919" && <div className={styles.plateBelow}><Plate /></div>}
          {(view === "apart" || view === "cut") && <Spread />}
          {view === "light" && <Walk />}
          {view === "photos" && <Compare />}
        </div>
      </div>

      <aside className={styles.panel}>
        {selected ? <PartDetail id={selected} />
          : view === "photos" ? <PhotoNote />
          : view === "light" ? <LightNote />
          : view === "cut" ? <CutNote />
          : view === "apart" ? <ApartNote />
          : <Intro open={open} />}
      </aside>
    </main>
  );
}

/** The three ways a book of 1919 could show an instrument. */
function Plate() {
  const t = useT();
  const plate = useScope((s) => s.plate);
  return (
    <Choice
      label={t("Kind of picture", "Art des Bildes")}
      value={plate}
      options={[{ value: "colour" as const, label: t("Colour", "Farbe") }, { value: "photograph" as const, label: t("Photograph", "Fotografie") }, { value: "engraving" as const, label: t("Engraving", "Stich") }]}
      onChange={(v) => get().set({ plate: v })}
    />
  );
}

// ---- the control that belongs to each view -------------------------------------

function Spread() {
  const t = useT();
  const explode = useScope((s) => s.explode);
  return <Slider label={t("Take it apart", "Zerlegen")} value={explode} onChange={(v) => { stopGlide(); get().set({ explode: v }); }} ends={[t("Together", "Zusammen"), t("Apart", "Zerlegt")]} />;
}

/** One station on or back. Past the last one comes the whole way again. */
function walk(d: number) {
  const at = get().station, next = at === null ? (d > 0 ? 0 : STATIONS.length - 1) : at + d;
  visit(next < 0 || next >= STATIONS.length ? null : next);
}

function Walk() {
  const t = useT();
  const at = useScope((s) => s.station);
  const stop = at === null ? null : STOPS[STATIONS[at]];
  return (
    <div className={styles.walk}>
      <button type="button" onClick={() => walk(-1)} disabled={at === null} aria-label={t("Back", "Zurück")}><Icon name="prev" /></button>
      <p aria-live="polite">
        {stop ? <><strong>{at! + 1}. {t(stop.name)}</strong> {t(stop.text)}</> : <><strong>{t("From the window to your eye", "Vom Fenster zu deinem Auge")}</strong> {t("in eight stops.", "in acht Stationen.")}</>}
      </p>
      <button type="button" className={styles.next} onClick={() => walk(1)}>
        {at === null ? t("Start", "Los") : at === STATIONS.length - 1 ? t("Finish", "Fertig") : t("Next", "Weiter")}
        <Icon name="next" />
      </button>
    </div>
  );
}

function Compare() {
  const t = useT();
  const photo = useScope((s) => s.photo), mix = useScope((s) => s.photoMix);
  return (
    <div className={styles.compare}>
      <Choice label={t("Photo", "Foto")} value={photo} options={PHOTO_CAMERAS.map((c) => ({ value: c.id, label: t(c.label) }))} onChange={(id) => get().set({ photo: id })} />
      <Slider label={t("Compare", "Vergleichen")} value={mix} onChange={(v) => get().set({ photoMix: v })} ends={[t("Model", "Modell"), t("Your photo", "Dein Foto")]} />
    </div>
  );
}

// ---- the panel -------------------------------------------------------------------

function Intro({ open }: { open: (v: ViewId) => void }) {
  const t = useT();
  const ways: { icon: IconName; name: string; note: string; to: ViewId | string }[] = [
    { icon: "apart", name: t("Take it apart", "Zerlegen"), note: t("Every part and what it does", "Jedes Teil und was es tut"), to: "apart" },
    { icon: "light", name: t("Follow the light", "Dem Licht folgen"), note: t("From the window to your eye", "Vom Fenster bis zum Auge"), to: "light" },
    { icon: "eye", name: t("Learn to use it", "Bedienen lernen"), note: t("Practise, nothing can break", "Üben, nichts geht kaputt"), to: "/simulator" },
    { icon: "pond", name: t("Hunt pond life", "Teichleben jagen"), note: t("A game at the eyepiece", "Ein Spiel am Okular"), to: "/simulator?play=1" },
  ];
  return (
    <>
      <h1>{t("Your microscope", "Dein Mikroskop")}</h1>
      <p>{t("Ernst Leitz, Wetzlar. Stativ C No. 181824, card dated 24 September 1919.", "Ernst Leitz, Wetzlar. Stativ C Nr. 181824, Karte vom 24. September 1919.")}</p>
      <p>{t("Shows blood, bacteria, tissue and pond life, 51 to about 1000 times larger.", "Zeigt Blut, Bakterien, Gewebe und Teichleben, 51- bis etwa 1000-fach vergrößert.")}</p>
      <h2>{t("What would you like to do?", "Was möchtest du tun?")}</h2>
      <ul className={styles.ways}>
        {ways.map((w) => {
          const inner: ReactNode = <><Icon name={w.icon} size={26} /><span><b>{w.name}</b><small>{w.note}</small></span></>;
          return <li key={w.name}>{isView(w.to) ? <button type="button" onClick={() => open(w.to as ViewId)}>{inner}</button> : <Link href={w.to}>{inner}</Link>}</li>;
        })}
      </ul>
      <h2>{t("Parts", "Teile")}</h2>
      <PartIndex />
    </>
  );
}

function ApartNote() {
  const t = useT();
  return (
    <>
      <h1>{t("In parts", "In Einzelteilen")}</h1>
      <p>{t("Each part has slid out the way it is fitted. Pick one.", "Jedes Teil ist so herausgezogen, wie es eingebaut ist. Wähl eins aus.")}</p>
      <PartIndex open="optics" />
    </>
  );
}

function CutNote() {
  const t = useT();
  return (
    <>
      <h1>{t("Cut in half", "Aufgeschnitten")}</h1>
      <p>{t("Now you can see what is hidden inside:", "Jetzt siehst du, was sonst verborgen ist:")}</p>
      <PartNames ids={["eyepiece", "obj3", "condenser", "cylIris", "irisCarrier", "fineDrive"]} />
      <h2>{t("All parts", "Alle Teile")}</h2>
      <PartIndex />
    </>
  );
}

/** Settings to play with. The light follows at once. */
function LightNote() {
  const t = useT();
  const num = useNum();
  const s = useScope();
  const lens = (slot: SlotIndex) => {
    const objective = s.slots[slot];
    s.set({ slot, objective, coarse: sharpAt(objective, s.drawTube), fineTurns: 7.5, oil: objective === "1/12", iris: irisFor(objective) });
  };
  const changed = Math.abs(s.mirrorX) > 0.05 || Math.abs(s.iris - IDEAL.iris) > 0.005 || Math.abs(s.condenserDrop - IDEAL.condenserDrop) > 0.05 || s.slot !== 0;
  return (
    <>
      <h1>{t("Follow the light", "Dem Licht folgen")}</h1>
      <p>{t("Move something and watch what the light does.", "Verstell etwas und sieh, was das Licht macht.")}</p>
      {/* From up close one would miss what changes further along. */}
      <div className={styles.settings} onPointerDown={() => { stopGlide(); if (s.station !== null) visit(null); }}>
        <Slider label={t("Tilt the mirror", "Spiegel neigen")} min={-14} max={14} step={0.1} value={Math.abs(s.mirrorX) < 0.6 ? 0 : s.mirrorX} onChange={(mirrorX) => s.set({ mirrorX: Math.abs(mirrorX) < 0.6 ? 0 : mirrorX })} reading={Math.abs(s.mirrorX) < 0.6 ? t("correct", "richtig") : `${num(s.mirrorX)}°`} />
        <Slider label={t("Lower iris", "Untere Blende")} value={Math.sqrt(s.iris)} onChange={(x) => s.set({ iris: x * x })} ends={[t("closed", "zu"), t("open", "offen")]} />
        <Slider label={t("Condenser", "Kondensor")} min={-18} max={0} step={0.1} value={-s.condenserDrop} onChange={(x) => s.set({ condenserDrop: -x })} ends={[t("low", "tief"), t("at the slide", "am Präparat")]} />
        <div>
          <span className={styles.name}>{t("Objective", "Objektiv")}</span>
          <Choice label={t("Objective", "Objektiv")} value={s.slot} options={s.slots.map((o, i) => ({ value: i as SlotIndex, label: o === "1/12" ? t("1/12 oil", "1/12 Öl") : `${t("No.", "Nr.")} ${o}` }))} onChange={lens} />
        </div>
      </div>
      {changed && (
        <button type="button" className={styles.again} onClick={() => { lens(0); glide({ mirrorX: 0, mirrorY: 0, iris: IDEAL.iris, condenserDrop: IDEAL.condenserDrop }, 900); }}>
          {t("Set it right again", "Wieder richtig einstellen")}
        </button>
      )}
      <p className={styles.small}>{t("Amber, white and blue mark three points of the slide. The rays are drawn wider than they are.", "Gelb, Weiß und Blau gehören zu drei Punkten im Präparat. Die Strahlen sind breiter gezeichnet, als sie sind.")}</p>
    </>
  );
}

function PhotoNote() {
  const t = useT();
  return (
    <>
      <h1>{t("Laid over your photo", "Über deinem Foto")}</h1>
      <p>{t("Both are seen from the same spot. Most edges match within 1 to 2 mm.", "Beide vom selben Standpunkt gesehen. Die meisten Kanten passen auf 1 bis 2 mm.")}</p>
    </>
  );
}
