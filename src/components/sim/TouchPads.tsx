"use client";
import { useEffect, useRef, useState } from "react";
import { hands } from "@/lib/hands";
import { useT } from "@/lib/i18n";
import styles from "./Play.module.css";

/** On-screen joystick and focus lever, for thumbs. Shown on touch screens. */
export function TouchPads({ live, onLens, onPause }: { live: boolean; onLens: () => void; onPause: () => void }) {
  const t = useT();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [lever, setLever] = useState(0);
  useEffect(() => () => { hands.stick = { x: 0, y: 0 }; hands.lever = 0; }, []);
  const stick = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);

  const push = (e: React.PointerEvent) => {
    const r = stick.current!.getBoundingClientRect(), k = r.width * 0.36;
    const x = (e.clientX - r.left - r.width / 2) / k, y = (e.clientY - r.top - r.height / 2) / k, d = Math.max(1, Math.hypot(x, y));
    hands.device = "touch";
    hands.stick = { x: x / d, y: y / d };
    setKnob(hands.stick);
  };
  const rest = () => { hands.stick = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); };
  const tip = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    hands.lever = Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height / 2) / (r.height * 0.36)));
    setLever(hands.lever);
  };
  const drop = () => { hands.lever = 0; setLever(0); };
  return (
    <div className={styles.pads} data-live={live}>
      <div>
        <small aria-hidden>{t("Follow", "Folgen")}</small>
        <div
          ref={stick}
          className={styles.stick}
          aria-label={t("Push the slide", "Präparat schieben")}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); push(e); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) push(e); }}
          onPointerUp={rest}
          onPointerCancel={rest}
        >
          <i style={{ transform: `translate(${knob.x * 36}px, ${knob.y * 36}px)` }} />
        </div>
      </div>
      <div className={styles.thumbs}>
        <button type="button" onClick={onLens}>{t("Lens", "Objektiv")}</button>
        <button type="button" onClick={onPause}>{t("Pause", "Pause")}</button>
      </div>
      <div>
        <small aria-hidden>{t("Focus", "Schärfe")}</small>
        <div
          ref={bar}
          className={styles.lever}
          aria-label={t("Focus", "Schärfe")}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); tip(e); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) tip(e); }}
          onPointerUp={drop}
          onPointerCancel={drop}
        >
          <i style={{ transform: `translateY(${-lever * 36}px)` }} />
        </div>
      </div>
    </div>
  );
}
