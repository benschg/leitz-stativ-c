"use client";
import { useState } from "react";
import { useNum, useT } from "@/lib/i18n";
import { resolution } from "@/lib/optics";
import { CARD, EYEPIECES, OBJECTIVES, type EyepieceId, type ObjectiveId } from "@/lib/specs";
import { useScope, type SlotIndex } from "@/lib/store";
import { Choice } from "../ui/Toggle";
import styles from "./Figures.module.css";

const ROWS: ObjectiveId[] = ["3", "5", "7", "1/12"];
const COLS: EyepieceId[] = ["I", "III", "IV"];

/** The card from the case, as a working table. Choosing a number sets the lenses in the 3D model. */
export function Card() {
  const t = useT();
  const num = useNum();
  const objective = useScope((s) => s.objective);
  const eyepiece = useScope((s) => s.eyepiece);
  const pick = (o: ObjectiveId, e: EyepieceId) => {
    const s = useScope.getState();
    const slot: SlotIndex = o === "3" ? 0 : o === "1/12" ? 2 : 1;
    s.set({
      objective: o, eyepiece: e, slot,
      slots: slot === 1 ? [s.slots[0], o, s.slots[2]] : s.slots,
      focus: ["eyepiece", o === "3" ? "obj3" : o === "1/12" ? "objOil" : "objMid"],
    });
  };
  return (
    <figure className={styles.figure}>
      <table className={styles.card}>
        <caption>Mikroskop <i>C</i> Nr. <i>181824</i></caption>
        <thead>
          <tr><th rowSpan={2} scope="col">Objektive</th><th colSpan={3} scope="colgroup">Okulare</th></tr>
          <tr>{COLS.map((e) => <th key={e} scope="col" data-on={e === eyepiece}>{e}</th>)}</tr>
        </thead>
        <tbody>
          {ROWS.map((o) => (
            <tr key={o}>
              <th scope="row" data-on={o === objective}>{o === "1/12" ? "1/12 Öl" : o}</th>
              {COLS.map((e) => (
                <td key={e}>
                  <button type="button" aria-pressed={o === objective && e === eyepiece} onClick={() => pick(o, e)}>
                    {CARD[o][e]}
                    {e === "III" && <small>{num(OBJECTIVES[o].micrometer, o === "1/12" ? 1 : 2)} µ</small>}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption>
        {t("Objective", "Objektiv")} {num(OBJECTIVES[objective].beta, 1)}× · {t("eyepiece", "Okular")} {EYEPIECES[eyepiece].power}× = <strong>{CARD[objective][eyepiece]}×</strong>
      </figcaption>
    </figure>
  );
}

const DEG = Math.PI / 180;
/** Server and browser can differ in the last digit of a sine, so drawings are rounded. */
const r1 = (v: number) => Math.round(v * 10) / 10;

/** The cone of light each objective takes in, drawn at its true angle. */
export function Cone() {
  const t = useT();
  const num = useNum();
  const [id, setId] = useState<"3" | "7" | "1/12">("3");
  const o = OBJECTIVES[id];
  const n = o.immersion ? 1.515 : 1;
  const a = Math.asin(o.na / n);
  const R = 38;
  const y = r1(176 - R / Math.tan(a));
  return (
    <figure className={styles.figure}>
      <Choice label={t("Objective", "Objektiv")} value={id} options={[{ value: "3" as const, label: t("No. 3", "Nr. 3") }, { value: "7" as const, label: t("No. 7", "Nr. 7") }, { value: "1/12" as const, label: t("1/12 oil", "1/12 Öl") }]} onChange={setId} />
      <svg viewBox="0 0 340 214" className={styles.drawing} role="img" aria-label={t(`Cone of ${num((2 * a) / DEG)} degrees`, `Kegel von ${num((2 * a) / DEG)} Grad`)}>
        {o.immersion && <path d={`M${170 - R - 8} ${y - 2}L${170 - R - 26} 176H${170 + R + 26}L${170 + R + 8} ${y - 2}Z`} className={styles.oil} />}
        <path d={`M170 176L${170 - R} ${y}H${170 + R}Z`} className={styles.cone} />
        <g className={styles.lens} transform={`translate(170 ${y})`}>
          <path d={`M${-R} 0H${R}C${R} -20 22 -30 0 -30S${-R} -20 ${-R} 0Z`} />
          <path d={`M${-R - 9} 5V-16L${-R + 10} -44M${R + 9} 5V-16L${R - 10} -44`} />
        </g>
        <path d="M40 177.5H300M40 190H300" className={styles.glass} />
        <circle cx="170" cy="176" r="3.2" className={styles.dot} />
        <text x="170" y="208" textAnchor="middle">{t("specimen", "Präparat")}</text>
      </svg>
      <figcaption>
        {t("Cone", "Kegel")} {num((2 * a) / DEG)}°. {t("Separates points", "Trennt Punkte mit")} <strong>{num(resolution(o.na, o.na), 2)} µm</strong> {t("apart.", "Abstand.")}
      </figcaption>
    </figure>
  );
}

/** Rays leaving the cover glass into air or oil. Angles follow the law of refraction. */
export function Oil() {
  const t = useT();
  const num = useNum();
  const [oil, setOil] = useState(false);
  const G = 1.515, top = 118, x0 = 170, y0 = 184;
  const lens = { y: 62, r: 82 };
  const rays = [-58, -47, -36, -24, -12, 0, 12, 24, 36, 47, 58].map((d) => {
    const x1 = r1(x0 + (y0 - top) * Math.tan(d * DEG));
    const s = (Math.sin(d * DEG) * G) / (oil ? G : 1);
    if (Math.abs(s) >= 1) return { d: `M${x0} ${y0}L${x1} ${top}L${r1(x1 + (x1 - x0) * 0.62)} ${r1(top + (y0 - top) * 0.62)}`, caught: false };
    const out = Math.asin(s);
    const x2 = x1 + (top - lens.y) * Math.tan(out);
    const caught = Math.abs(x2 - x0) < lens.r + 14;
    const x3 = caught ? x2 : x1 + 70 * Math.sin(out), y3 = caught ? lens.y : top - 70 * Math.cos(out);
    return { d: `M${x0} ${y0}L${x1} ${top}L${r1(x3)} ${r1(y3)}`, caught };
  });
  const got = rays.filter((r) => r.caught).length;
  return (
    <figure className={styles.figure}>
      <Choice label={t("Between glass and lens", "Zwischen Glas und Linse")} value={oil ? "oil" : "air"} options={[{ value: "air", label: t("Air", "Luft") }, { value: "oil", label: t("Oil", "Öl") }]} onChange={(v) => setOil(v === "oil")} />
      <svg viewBox="0 0 340 214" className={styles.drawing} role="img" aria-label={t(`${got} of ${rays.length} rays reach the lens`, `${got} von ${rays.length} Strahlen erreichen die Linse`)}>
        {oil && <path d={`M${x0 - lens.r - 14} ${lens.y}L${x0 - lens.r - 34} ${top}H${x0 + lens.r + 34}L${x0 + lens.r + 14} ${lens.y}Z`} className={styles.oil} />}
        <rect x="14" y={top} width="312" height={y0 - top} className={styles.cover} />
        {rays.map((r, i) => <path key={i} d={r.d} className={r.caught ? styles.ray : styles.lost} />)}
        <g className={styles.lens} transform={`translate(${x0} ${lens.y})`}>
          <path d={`M${-lens.r - 14} 0H${lens.r + 14}C${lens.r + 8} -34 46 -50 0 -50S${-lens.r - 8} -34 ${-lens.r - 14} 0Z`} />
        </g>
        <circle cx={x0} cy={y0} r="3.2" className={styles.dot} />
        <text x="22" y={y0 - 8}>{t("cover glass", "Deckglas")}</text>
        <text x={x0} y="206" textAnchor="middle">{t("specimen", "Präparat")}</text>
      </svg>
      <figcaption><strong>{num(got)}</strong> {t(`of ${rays.length} rays reach the lens.`, `von ${rays.length} Strahlen erreichen die Linse.`)}</figcaption>
    </figure>
  );
}
