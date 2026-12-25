"use client";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import { PART, type PartId } from "@/lib/parts";
import { tx, type Text } from "@/lib/text";
import styles from "./text.module.css";

const CHECKS: { id: string; text: Text; part: PartId }[] = [
  { id: "middle", part: "objMid", text: tx("Read the number on the middle lens, 5 or 7. It tells you which row of the card to use.", "Lies die Zahl auf dem mittleren Objektiv, 5 oder 7. Sie sagt, welche Zeile der Karte gilt.") },
  { id: "oil", part: "objOil", text: tx("Clean the 1/12 lens: your photos show residue on its ring. Lens tissue and a little lens cleaner.", "Reinige das 1/12: Auf deinen Fotos klebt ein Rest am Ring. Linsenpapier und etwas Linsenreiniger.") },
  { id: "tube", part: "drawTube", text: tx("Pull the drawtube out to 152. On your photos it is pushed right in.", "Zieh das Auszugsrohr auf 152. Auf deinen Fotos ist es ganz eingeschoben.") },
  { id: "knobs", part: "fineKnobs", text: tx("Turn both focus knobs. If one is stiff, stop: old grease has hardened. That is a job for a repairer.", "Drehe beide Triebe. Geht einer schwer, hör auf: Altes Fett ist verharzt. Das löst eine Werkstatt.") },
  { id: "iris", part: "irisCarrier", text: tx("Open and close both irises gently. The blades are very thin.", "Öffne und schließe beide Blenden sanft. Die Lamellen sind sehr dünn.") },
];

const NEEDS: [Text, Text][] = [
  [tx("Light", "Licht"), tx("A window with bright cloud, or a white LED lamp. Never the sun: it can blind you.", "Ein Fenster mit hellen Wolken oder eine weiße LED-Lampe. Nie die Sonne: Sie kann dich blenden, auch dauerhaft.")],
  [tx("Glass", "Glas"), tx("Slides, and cover glasses 0.17 mm thick (No. 1.5).", "Objektträger und Deckgläser mit 0,17 mm (Nr. 1,5).")],
  [tx("Oil", "Öl"), tx("Modern immersion oil, only for the 1/12 lens.", "Modernes Immersionsöl, nur für das 1/12.")],
  [tx("Lens tissue", "Linsenpapier"), tx("For every wipe of a lens. No kitchen paper.", "Für jedes Abwischen. Kein Küchenpapier.")],
];

const STEPS: { text: Text; part?: PartId }[] = [
  { part: "foot", text: tx("Set it down with the mirror towards the light. Carry it by the limb and the foot.", "Stell es mit dem Spiegel zum Licht. Trag es am Tubusträger und am Fuß.") },
  { part: "nosepiece", text: tx("Turn No. 3 into place until it clicks.", "Dreh Nr. 3 ein, bis sie einrastet.") },
  { part: "slide", text: tx("Lay the slide on the stage, cover glass up.", "Leg das Präparat auf den Tisch, Deckglas nach oben.") },
  { part: "mirror", text: tx("Flat side of the mirror. Tilt it until the field is evenly bright.", "Flache Spiegelseite. Neige ihn, bis das Feld gleichmäßig hell ist.") },
  { part: "coarse", text: tx("Look from the side. Lower the tube to 5 mm above the glass.", "Schau von der Seite. Senke den Tubus bis 5 mm über das Glas.") },
  { part: "fineKnobs", text: tx("Look in. Raise slowly until something appears, then sharpen with the fine knob.", "Schau hinein. Langsam heben, bis etwas erscheint, dann mit dem Feintrieb scharfstellen.") },
  { part: "irisCarrier", text: tx("Close the lower iris until the edges are clear.", "Schließe die untere Blende, bis die Kanten klar sind.") },
  { part: "objMid", text: tx("Want more? Centre the spot and turn to the middle lens. Now only the fine knob.", "Mehr? Stelle in die Mitte, dreh das mittlere Objektiv ein. Jetzt nur noch Feintrieb.") },
];

const OIL: Text[] = [
  tx("Focus with the middle lens. Raise the tube.", "Mit dem mittleren Objektiv scharfstellen. Tubus heben."),
  tx("One small drop on the cover glass, no bubbles.", "Ein kleiner Tropfen aufs Deckglas, keine Blasen."),
  tx("Turn in the 1/12. From the side, lower it until it touches the oil. Then the fine knob.", "Das 1/12 eindrehen. Von der Seite senken, bis es das Öl berührt. Dann Feintrieb."),
  tx("Wipe lens and slide afterwards, every time.", "Danach Linse und Präparat abwischen, jedes Mal."),
];

const FIRST: [Text, Text, Text][] = [
  [tx("Onion skin", "Zwiebelhaut"), tx("Thin inner skin, a drop of water, some iodine", "Dünnes Häutchen, Tropfen Wasser, etwas Jod"), tx("No. 3", "Nr. 3")],
  [tx("Pond water", "Teichwasser"), tx("A drop from between the plants", "Ein Tropfen zwischen den Pflanzen heraus"), tx("No. 3, then middle", "Nr. 3, dann Mitte")],
  [tx("Hair, wool, dust", "Haar, Wolle, Staub"), tx("In a drop of water", "In einem Tropfen Wasser"), tx("No. 3", "Nr. 3")],
  [tx("Inner cheek", "Mundschleimhaut"), tx("Cotton bud, smear thinly", "Wattestäbchen, dünn ausstreichen"), tx("Middle", "Mitte")],
  [tx("Yoghurt", "Joghurt"), tx("A trace in water: bacteria", "Eine Spur in Wasser: Bakterien"), tx("Middle, then oil", "Mitte, dann Öl")],
];

const TROUBLE: [Text, Text][] = [
  [tx("Dark, or half the field dark", "Dunkel oder halbes Feld dunkel"), tx("The nosepiece has not clicked in, or the mirror is off.", "Revolver nicht eingerastet, oder Spiegel verstellt.")],
  [tx("The middle lens never gets sharp", "Das mittlere Objektiv wird nie scharf"), tx("The slide is upside down.", "Das Präparat liegt verkehrt herum.")],
  [tx("Milky with the 1/12", "Milchig mit dem 1/12"), tx("No oil, or a bubble in it.", "Kein Öl oder eine Luftblase.")],
  [tx("Specks turn with the eyepiece", "Flecken drehen sich mit dem Okular"), tx("Dust on the eyepiece.", "Staub auf dem Okular.")],
  [tx("The window frame shows", "Das Fensterkreuz ist zu sehen"), tx("Lower the condenser a little.", "Kondensor etwas senken.")],
];

const CARE: Text[] = [
  tx("Dust: a soft brush. Lenses: breathe on them, then lens tissue.", "Staub: weicher Pinsel. Linsen: anhauchen, dann Linsenpapier."),
  tx("No alcohol on the brass. It dissolves the lacquer.", "Kein Alkohol ans Messing. Er löst den Lack."),
  tx("Never unscrew the lenses inside an objective.", "Nie die Linsen in einem Objektiv auseinanderschrauben."),
  tx("Never lower the tube while looking into it.", "Nie den Tubus senken, während du hineinschaust."),
];

const STORE = "checks";

export function UseIt() {
  const t = useT();
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(STORE) ?? "[]")); } catch { /* first visit */ }
  }, []);
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };
  const Part = ({ id }: { id: PartId }) => <Link className={styles.part} href={`/?part=${id}`}>{t(PART[id].name)}</Link>;
  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>{t("Use yours", "Dein Mikroskop benutzen")}</h1>
        <p>{t("Try each step in the simulator first. Nothing can break there.", "Übe jeden Schritt zuerst im Simulator. Dort geht nichts kaputt.")} <Link href="/simulator">{t("Open the simulator", "Simulator öffnen")}</Link></p>
      </header>

      <section className={styles.part2}>
        <h2>{t("Check it first", "Erst prüfen")}</h2>
        <ul className={styles.checks}>
          {CHECKS.map((c) => (
            <li key={c.id}>
              <label>
                <input type="checkbox" checked={done.includes(c.id)} onChange={() => toggle(c.id)} />
                <span>{t(c.text)}</span>
              </label>
              <Part id={c.part} />
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.part2}>
        <h2>{t("What you need", "Was du brauchst")}</h2>
        <dl className={styles.pairs}>
          {NEEDS.map(([a, b]) => <Fragment key={a.en}><dt>{t(a)}</dt><dd>{t(b)}</dd></Fragment>)}
        </dl>
      </section>

      <section className={styles.part2}>
        <h2>{t("Eight steps to a picture", "In acht Schritten zum Bild")}</h2>
        <ol className={styles.steps}>
          {STEPS.map((s) => <li key={s.text.en}><span>{t(s.text)}</span>{s.part && <Part id={s.part} />}</li>)}
        </ol>
      </section>

      <section className={styles.part2}>
        <h2>{t("With oil", "Mit Öl")}</h2>
        <ol className={styles.steps}>
          {OIL.map((s, i) => <li key={s.en}><span>{t(s)}</span>{i === 0 && <Link className={styles.part} href="/simulator?lesson=oil">{t("Practise", "Üben")}</Link>}</li>)}
        </ol>
      </section>

      <section className={styles.part2}>
        <h2>{t("Good first specimens", "Gute erste Objekte")}</h2>
        <table className={styles.table}>
          <thead><tr><th>{t("What", "Was")}</th><th>{t("How", "Wie")}</th><th>{t("Lens", "Objektiv")}</th></tr></thead>
          <tbody>{FIRST.map(([a, b, c]) => <tr key={a.en}><th scope="row">{t(a)}</th><td>{t(b)}</td><td>{t(c)}</td></tr>)}</tbody>
        </table>
      </section>

      <section className={styles.part2}>
        <h2>{t("If it goes wrong", "Wenn es nicht klappt")}</h2>
        <table className={styles.table}>
          <thead><tr><th>{t("You see", "Du siehst")}</th><th>{t("Usual cause", "Meist liegt es daran")}</th></tr></thead>
          <tbody>{TROUBLE.map(([a, b]) => <tr key={a.en}><th scope="row">{t(a)}</th><td>{t(b)}</td></tr>)}</tbody>
        </table>
      </section>

      <section className={styles.part2}>
        <h2>{t("Look after it", "Pflege")}</h2>
        <ul className={styles.plain}>{CARE.map((c) => <li key={c.en}>{t(c)}</li>)}</ul>
      </section>
    </main>
  );
}
