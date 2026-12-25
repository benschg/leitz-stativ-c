"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { fineNotch, stopGlide } from "@/lib/assist";
import { useNum, useT } from "@/lib/i18n";
import type { ControlId, Look } from "@/lib/lessons";
import { drumReading, fineOffset } from "@/lib/optics";
import type { PartId } from "@/lib/parts";
import { SPECIMEN_ORDER, SPECIMENS } from "@/lib/specimens";
import { EYEPIECES, FOCUS, TUBE, type EyepieceId } from "@/lib/specs";
import { useScope, viewOf, type SlotIndex } from "@/lib/store";
import { Slider } from "../ui/Slider";
import { Choice, Toggle } from "../ui/Toggle";
import styles from "./Controls.module.css";
import { Dial } from "./Dial";
import { TiltPad } from "./TiltPad";

const get = () => useScope.getState();
/**
 * One control. Using it lights up the matching part in the 3D view;
 * the running lesson marks the one to use next.
 */
function Control({ id, part, hint, children, className }: { id?: ControlId; part: PartId; hint?: ControlId; children: ReactNode; className?: string }) {
  const hot = useScope((s) => s.selected === part);
  const ref = useRef<HTMLDivElement>(null);
  const wanted = !!id && hint === id;
  const was = useRef(wanted);
  useEffect(() => {
    const news = was.current !== wanted;
    was.current = wanted;
    if (!hot && !(news && wanted)) return;
    for (let d = ref.current?.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [wanted, hot]);
  const light = (on: boolean) => get().set({ hovered: on ? part : null });
  return (
    <div
      ref={ref}
      className={`${styles.control} ${className ?? ""}`}
      data-hint={wanted}
      data-hot={hot}
      onPointerEnter={() => light(true)}
      onPointerLeave={() => light(false)}
      onFocus={() => light(true)}
      onBlur={() => light(false)}
    >
      {children}
    </div>
  );
}

/** A group of controls. A lesson opens the one it needs and folds the others up. */
function Section({ title, state, live, holds, hint, free, onUse, children }: { title: string; state: string; live?: boolean; holds: ControlId[]; hint?: ControlId; free: boolean; onUse: () => void; children: ReactNode }) {
  const wanted = !!hint && holds.includes(hint), elsewhere = !hint || hint === "image" || hint === "closer";
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (free) box.current!.open = window.innerWidth > 1020 || holds.includes("coarse");
    else if (!elsewhere) box.current!.open = wanted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [free, hint]);
  return (
    <details ref={box} className={styles.section} data-wanted={wanted}>
      <summary><h2>{title}</h2><span data-live={live}>{state}</span></summary>
      <div onPointerDown={onUse}>{children}</div>
    </details>
  );
}

export function Controls({ hint, free, onLook }: { hint?: ControlId; free: boolean; onLook: (l: Look) => void }) {
  const t = useT();
  const num = useNum();
  const s = useScope();
  const v = viewOf(s);
  const set = s.set;
  const drum = drumReading(s.fineTurns);
  return (
    <div className={styles.controls} onPointerDownCapture={stopGlide} onKeyDownCapture={stopGlide} onWheelCapture={stopGlide}>
      <Section title={t("Focus", "Schärfe")} state={t(`gap ${num(v.gap, 1)} mm`, `Abstand ${num(v.gap, 1)} mm`)} live holds={["coarse", "fine"]} hint={hint} free={free} onUse={() => onLook("side")}>
        <div className={styles.dials}>
          <Control id="coarse" part="coarse" hint={hint}>
            <Dial
              label={t("Coarse", "Grobtrieb")}
              turns={s.coarse / FOCUS.coarsePerTurn}
              onTurn={(d) => s.moveCoarse(d * FOCUS.coarsePerTurn)}
              perPx={1 / 260}
              notch={0.012}
              valueNow={Math.round(s.coarse * 10) / 10}
              reading={t(`Gap to the glass ${num(v.gap, 1)} mm`, `Abstand zum Glas ${num(v.gap, 1)} mm`)}
            />
          </Control>
          <Control id="fine" part="fineKnobs" hint={hint}>
            <Dial
              label={t("Fine", "Feintrieb")}
              turns={s.fineTurns}
              onTurn={(d) => s.moveFine(d)}
              perPx={Math.max(1 / 900, Math.min(1 / 170, v.depthOfField / 1200))}
              notch={fineNotch()}
              valueNow={Math.round((fineOffset(s.fineTurns) + FOCUS.fineRange / 2) * 1000)}
              reading={t(`Drum ${drum}`, `Trommel ${drum}`)}
              show={t(`Drum ${drum}`, `Trommel ${drum}`)}
            />
          </Control>
        </div>
      </Section>

      <Section title={t("Lenses", "Linsen")} state={`${s.objective === "1/12" ? "" : `${t("No.", "Nr.")} `}${s.objective}, ${t("eyepiece", "Okular")} ${s.eyepiece}`} holds={["objective", "drawTube", "eyepiece"]} hint={hint} free={free} onUse={() => onLook("side")}>
        <Control id="objective" part="nosepiece" hint={hint}>
          <Choice
            label={t("Objective", "Objektiv")}
            value={s.slot}
            options={s.slots.map((o, i) => ({ value: i as SlotIndex, label: o === "1/12" ? t("1/12 oil", "1/12 Öl") : `${t("No.", "Nr.")} ${o}` }))}
            onChange={s.setSlot}
          />
        </Control>
        <Control id="drawTube" part="drawTube" hint={hint}>
          <Slider
            label={t("Drawtube", "Auszugsrohr")}
            min={TUBE.collapsed}
            max={TUBE.max}
            step={0.5}
            value={s.drawTube}
            onChange={(drawTube) => set({ drawTube: Math.abs(drawTube - TUBE.mark) < 1.2 ? TUBE.mark : drawTube })}
            reading={`${num(s.drawTube)}${s.drawTube === TUBE.mark ? t(", correct", ", richtig") : ""}`}
          />
        </Control>
        <details className={styles.more}>
          <summary>{t("More", "Mehr")}</summary>
          <Control id="eyepiece" part="eyepiece" hint={hint}>
            <Choice
              label={t("Eyepiece", "Okular")}
              value={s.eyepiece}
              options={(["I", "III", "IV"] as EyepieceId[]).map((e) => ({ value: e, label: `${e} · ${EYEPIECES[e].power}×` }))}
              onChange={(eyepiece) => set({ eyepiece })}
            />
          </Control>
          <Control part="objMid">
            <Choice
              label={t("Middle objective", "Mittleres Objektiv")}
              value={s.slots[1]}
              options={[{ value: "5" as const, label: t("Middle lens: 5", "Mitte: Nr. 5") }, { value: "7" as const, label: t("Middle lens: 7", "Mitte: Nr. 7") }]}
              onChange={(o) => set({ slots: [s.slots[0], o, s.slots[2]], objective: s.slot === 1 ? o : s.objective })}
            />
          </Control>
        </details>
      </Section>

      <Section title={t("Light", "Licht")} state={s.light === "window" ? t("from the window", "vom Fenster") : t("from the lamp", "von der Lampe")} holds={["mirror", "iris", "condenser", "oblique"]} hint={hint} free={free} onUse={() => onLook("below")}>
        <div className={styles.light}>
          <Control id="mirror" part="mirror" hint={hint}><TiltPad /></Control>
          <div>
            <Control id="iris" part="irisCarrier" hint={hint}>
              <Slider
                label={t("Lower iris", "Untere Blende")}
                value={Math.sqrt(s.iris)}
                onChange={(x) => set({ iris: x * x })}
                ends={[t("closed", "zu"), t("open", "offen")]}
                valueText={`${num(Math.min(100, v.fill * 100))} %`}
              />
            </Control>
            <Control id="condenser" part="substage" hint={hint}>
              <Slider
                label={t("Condenser", "Kondensor")}
                min={-18}
                max={0}
                step={0.1}
                value={-s.condenserDrop}
                onChange={(x) => set({ condenserDrop: -x })}
                reading={`${num(s.condenserDrop, 1)} mm`}
                ends={[t("low", "tief"), t("at the slide", "am Präparat")]}
              />
            </Control>
          </div>
        </div>
        <details className={styles.more}>
          <summary>{t("More", "Mehr")}</summary>
          <Control id="oblique" part="irisCarrier" hint={hint}>
            <Slider label={t("Shift the iris sideways", "Blende seitlich verschieben")} value={s.irisOffset} onChange={(irisOffset) => set({ irisOffset })} ends={[t("centred", "mittig"), t("slanting light", "schräges Licht")]} />
            {s.irisOffset > 0.02 && (
              <Slider label={t("Direction of the light", "Richtung des Lichts")} min={0} max={360} step={1} value={s.irisAzimuth} onChange={(irisAzimuth) => set({ irisAzimuth })} reading={`${num(s.irisAzimuth)}°`} />
            )}
          </Control>
          <Control part="cylIris">
            <Slider label={t("Upper iris (without condenser)", "Obere Blende (ohne Kondensor)")} value={s.cylinderIris} onChange={(cylinderIris) => set({ cylinderIris })} ends={[t("closed", "zu"), t("open", "offen")]} />
          </Control>
          <div className={styles.row}>
            <Choice label={t("Light source", "Lichtquelle")} value={s.light} options={[{ value: "window" as const, label: t("Window", "Fenster") }, { value: "lamp" as const, label: t("Lamp", "Lampe") }]} onChange={(light) => set({ light })} />
            <Toggle on={s.blueGlass} onClick={() => set({ blueGlass: !s.blueGlass })}>{t("Blue glass", "Blauglas")}</Toggle>
          </div>
          <div className={styles.row}>
            <Control part="mirror">
              <Choice label={t("Mirror side", "Spiegelseite")} value={s.mirror} options={[{ value: "plane" as const, label: t("Flat", "Flach") }, { value: "concave" as const, label: t("Hollow", "Hohl") }]} onChange={(mirror) => set({ mirror })} />
            </Control>
            <Control part="condenser">
              <Toggle on={s.condenserIn} onClick={() => set({ condenserIn: !s.condenserIn })}>{t("Condenser in", "Kondensor drin")}</Toggle>
            </Control>
          </div>
        </details>
      </Section>

      <Section title={t("Slide", "Präparat")} state={t(SPECIMENS[s.specimen].name)} holds={["slide", "oil", "scale"]} hint={hint} free={free} onUse={() => onLook("whole")}>
        <Control id="slide" part="slide" hint={hint}>
          <div className={styles.slides} role="group" aria-label={t("Slide", "Präparat")}>
            {SPECIMEN_ORDER.map((id) => (
              <button key={id} type="button" aria-pressed={s.specimen === id} onClick={() => set({ specimen: id, cracked: false })}>
                <i style={{ background: SPECIMENS[id].swatch }} />
                {t(SPECIMENS[id].name)}
              </button>
            ))}
          </div>
          <p className={styles.about}>{t(SPECIMENS[s.specimen].about)}</p>
        </Control>
        <div className={styles.row}>
          <Control id="oil" part="slide" hint={hint}>
            <Toggle on={s.oil} onClick={() => set({ oil: !s.oil })}>{t("Drop of oil", "Tropfen Öl")}</Toggle>
          </Control>
          <Control id="scale" part="eyepiece" hint={hint}>
            <Toggle on={s.micrometer} onClick={() => set({ micrometer: !s.micrometer })}>{t("Eyepiece scale", "Okularskala")}</Toggle>
          </Control>
          {s.smeared && <Toggle on={false} onClick={() => set({ smeared: false })}>{t("Wipe the lens", "Linse abwischen")}</Toggle>}
        </div>
        <details className={styles.more}>
          <summary>{t("More", "Mehr")}</summary>
          <Control part="stage">
            <Slider label={t("Turn the stage", "Tisch drehen")} min={-180} max={180} step={1} value={s.stageRotation} onChange={(stageRotation) => set({ stageRotation })} reading={`${num(s.stageRotation)}°`} />
          </Control>
          <Slider label={t("Turn the eyepiece scale", "Okularskala drehen")} min={-90} max={90} step={1} value={s.micrometerAngle} onChange={(micrometerAngle) => set({ micrometerAngle })} reading={`${num(s.micrometerAngle)}°`} disabled={!s.micrometer} />
        </details>
      </Section>
      <p className={styles.keys}>{t("Arrow keys or a joystick push the slide. E and Q turn the fine focus.", "Pfeiltasten oder ein Joystick schieben das Präparat. E und Q drehen den Feintrieb.")}</p>
    </div>
  );
}
