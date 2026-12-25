"use client";
import { useEffect, useRef, useState } from "react";
import { keep, useGame } from "@/lib/game";
import { complete, CONTROLLER, hands, JOYSTICK, pad, profileOf, readPad, teach, usePad, type Bind, type Profile } from "@/lib/hands";
import { useT } from "@/lib/i18n";
import { sound } from "@/lib/sound";
import { tx } from "@/lib/text";
import { Toggle } from "../ui/Toggle";
import styles from "./Play.module.css";

/** What to do; by touch, mouse, joystick and keys. */
const HOW = [
  [tx("Follow", "Folgen"), tx("stick, or drag in the lens", "Knüppel oder im Bild ziehen"), tx("point there", "hinzeigen"), tx("stick", "Knüppel"), tx("arrows", "Pfeile")],
  [tx("Focus", "Schärfe"), tx("lever", "Hebel"), tx("wheel", "Rad"), tx("2nd stick", "2. Knüppel"), tx("E / Q", "E / Q")],
  [tx("Lens", "Objektiv"), tx("tap the lens", "ins Bild tippen"), tx("click", "Klick"), tx("button 1", "Knopf 1"), tx("space", "Leertaste")],
  [tx("Pause", "Pause"), tx("button", "Knopf"), tx("button above", "Knopf oben"), tx("Start", "Start"), tx("P", "P")],
];

/** How to steer, settings, and teaching an unknown joystick. */
export function Steering() {
  const t = useT();
  const { helper, sound: noise } = useGame();
  const { id, status } = usePad();
  return (
    <div className={styles.steering}>
      <h2>{t("Steering", "Steuerung")}</h2>
      <table>
        <thead>
          <tr>
            <th />
            <th scope="col" className={styles.touch}>{t("Touch", "Finger")}</th>
            <th scope="col" className={styles.desk}>{t("Mouse", "Maus")}</th>
            <th scope="col">Joystick</th>
            <th scope="col" className={styles.desk}>{t("Keys", "Tasten")}</th>
          </tr>
        </thead>
        <tbody>
          {HOW.map(([what, touch, mouse, stick, keys], i) => (
            <tr key={i}>
              <th scope="row">{t(what)}</th>
              <td className={styles.touch}>{t(touch)}</td>
              <td className={styles.desk}>{t(mouse)}</td>
              <td>{t(stick)}</td>
              <td className={styles.desk}>{t(keys)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{t("The further you push, the faster the slide moves.", "Je weiter du drückst, desto schneller läuft das Präparat.")}</p>

      <h2>Joystick</h2>
      {status === "ready" && id ? <Joystick key={id} id={id} /> : (
        <p>
          {status === "blocked"
            ? t("This browser only allows joysticks on the computer itself, at http://localhost:3000.", "Dieser Browser erlaubt Joysticks nur am Rechner selbst, unter http://localhost:3000.")
            : t("Plug it in and press any button.", "Einstecken und einen Knopf drücken.")}
        </p>
      )}

      <h2>{t("Settings", "Einstellungen")}</h2>
      <div className={styles.settings}>
        <Toggle on={helper} onClick={() => keep({ helper: !helper })}>{t("Focus by itself", "Schärfe von selbst")}</Toggle>
        <Toggle on={noise} onClick={() => { sound.on = !noise; keep({ sound: !noise }); }}>{t("Sound", "Ton")}</Toggle>
      </div>
      <p>{t("Focusing by hand: 1.5 × points. Strong lens: 2 ×.", "Selbst scharf stellen: 1,5-fache Punkte. Starkes Objektiv: 2-fach.")}</p>
    </div>
  );
}

const ASK = {
  right: tx("Push the stick to the right.", "Drück den Knüppel nach rechts."),
  down: tx("Pull it towards you.", "Zieh ihn zu dir."),
  focusUp: tx("Focus up: move or press what you like.", "Schärfe höher: beweg oder drück, was du magst."),
  focusDown: tx("Focus down.", "Schärfe tiefer."),
  lens: tx("Press the button that changes the lens.", "Drück den Knopf für den Objektivwechsel."),
};
type Ask = keyof typeof ASK;
const ORDER: Ask[] = ["right", "down", "focusUp", "focusDown", "lens"];

function Joystick({ id }: { id: string }) {
  const t = useT();
  const dot = useRef<HTMLElement>(null);
  const [asking, setAsking] = useState<Ask | null>(null);
  const learned = useRef<Partial<Profile>>({});

  // Live display, so you see at once whether it is understood.
  useEffect(() => {
    let f = 0;
    const loop = () => {
      f = requestAnimationFrame(loop);
      const p = pad();
      if (!p || !dot.current) return;
      const h = readPad(p, profileOf(p));
      dot.current.style.transform = `translate(${h.x * 15}px, ${h.y * 15}px)`;
      dot.current.parentElement!.style.setProperty("--focus", String(h.focus));
    };
    loop();
    return () => cancelAnimationFrame(f);
  }, []);

  useEffect(() => {
    hands.teaching = !!asking;
    if (!asking) return;
    let f = 0, calm = 0, rest: number[] | null = null;
    const loop = () => {
      const p = pad();
      if (!p) { f = requestAnimationFrame(loop); return; }
      const pressed = p.buttons.findIndex((b) => b.value > 0.6);
      if (!rest) {
        // Wait for the hand to let go, then take that as the resting position.
        calm = pressed < 0 ? calm + 1 : 0;
        if (calm > 24) rest = [...p.axes];
        f = requestAnimationFrame(loop);
        return;
      }
      const base = rest;
      const axis = p.axes.findIndex((v, i) => Math.abs(v - base[i]) > 0.55);
      const hit: Bind | null = pressed >= 0 ? { button: pressed } : axis >= 0 && asking !== "lens" ? { axis, sign: p.axes[axis] > base[axis] ? 1 : -1 } : null;
      if (!hit || ((asking === "right" || asking === "down") && "button" in hit)) { f = requestAnimationFrame(loop); return; }
      learned.current[asking] = hit;
      if (asking === "focusUp" && "axis" in hit) learned.current.focusDown = { axis: hit.axis, sign: hit.sign === 1 ? -1 : 1 };
      const next = ORDER.slice(ORDER.indexOf(asking) + 1).find((a) => !(a === "focusDown" && learned.current.focusDown));
      if (next) setAsking(next);
      else {
        const base = usePad.getState().standard ? CONTROLLER : JOYSTICK;
        teach(id, complete({ ...base, ...learned.current }, base, p.buttons.length));
        setAsking(null);
      }
    };
    f = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(f); hands.teaching = false; };
  }, [asking, id]);

  return (
    <div className={styles.joystick}>
      <span className={styles.scope}><i ref={dot} /></span>
      <div>
        <p>{asking ? <strong>{t(ASK[asking])}</strong> : id.replace(/\s*\(.*$/, "")}</p>
        {asking
          ? <button type="button" onClick={() => setAsking(null)}>{t("Cancel", "Abbrechen")}</button>
          : <button type="button" onClick={() => { learned.current = {}; setAsking("right"); }}>{t("Set it up yourself", "Selbst belegen")}</button>}
      </div>
    </div>
  );
}
