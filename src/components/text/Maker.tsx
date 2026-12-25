"use client";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import { tx, type Text } from "@/lib/text";
import styles from "./text.module.css";

const LIFE: { year: number; text: Text; yours?: boolean }[] = [
  { year: 1843, text: tx("Born on 26 April in Sulzburg, Baden, a teacher's son.", "Geboren am 26. April in Sulzburg, Baden, als Sohn eines Lehrers.") },
  { year: 1864, text: tx("Joins the Optical Institute in Wetzlar, founded by Carl Kellner.", "Kommt an das Optische Institut in Wetzlar, gegründet von Carl Kellner.") },
  { year: 1869, text: tx("Takes it over. A year later 20 people work there.", "Übernimmt es. Ein Jahr später arbeiten dort 20 Leute.") },
  { year: 1885, text: tx("First 1/12 oil lens. A support fund for the workers.", "Erstes Ölobjektiv 1/12. Eine Unterstützungskasse für die Arbeiter.") },
  { year: 1887, text: tx("Microscope No. 10,000.", "Mikroskop Nr. 10.000.") },
  { year: 1902, text: tx("Fine focus with a knob on each side, as on yours.", "Feintrieb mit Knöpfen auf beiden Seiten, wie bei deinem.") },
  { year: 1907, text: tx("Microscope No. 100,000. It goes to Robert Koch.", "Mikroskop Nr. 100.000. Es geht an Robert Koch.") },
  { year: 1910, text: tx("Honorary doctorate from the University of Marburg.", "Ehrendoktor der Universität Marburg.") },
  { year: 1919, text: tx("No. 181824, yours. Its card is dated 24 September.", "Nr. 181824, deines. Die Karte ist vom 24. September."), yours: true },
  { year: 1920, text: tx("Dies on 10 July. His son Ernst leads the firm on.", "Stirbt am 10. Juli. Sein Sohn Ernst führt die Firma weiter.") },
  { year: 1921, text: tx("Microscope No. 200,000.", "Mikroskop Nr. 200.000.") },
  { year: 1925, text: tx("The firm brings out a small camera, the Leica.", "Die Firma bringt eine kleine Kamera heraus, die Leica.") },
];

export function Maker() {
  const t = useT();
  return (
    <main className={styles.page}>
      <article className={styles.maker}>
        <figure className={styles.portrait}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/ernst-leitz-1910-portrait.jpg" width={900} height={1080} alt={t("Ernst Leitz, white-haired and bearded, seated on a settee", "Ernst Leitz, weißhaarig mit Bart, sitzend auf einem Sofa")} />
          <figcaption>
            <a href="https://commons.wikimedia.org/wiki/File:Ernst_Leitz_circa_1910.jpg">{t("Ernst Leitz, about 1910. Photographer unknown.", "Ernst Leitz, um 1910. Fotograf unbekannt.")}</a>
          </figcaption>
        </figure>
        <div>
          <h1>Ernst Leitz</h1>
          <p className={styles.dates}>1843 – 1920</p>
          <p>{t("He was meant to study theology. He became a mechanic instead.", "Er sollte Theologie studieren. Er wurde lieber Mechaniker.")}</p>
          <p>{t("In a Swiss clock and telegraph works he learned to build precise things in series. In 1864 he came to a small optical workshop in Wetzlar. Five years later it was his, and he built microscopes the same way.", "In einem Schweizer Uhren- und Telegrafenwerk lernte er, Präzises in Serie zu bauen. 1864 kam er in eine kleine optische Werkstatt in Wetzlar. Fünf Jahre später gehörte sie ihm, und er baute Mikroskope genauso.")}</p>
          <p>{t("By 1907 the firm had made 100,000. His workers had a pension fund from 1899 and the eight-hour day from 1906.", "Bis 1907 hatte die Firma 100.000 gebaut. Seine Arbeiter hatten ab 1899 eine Pensionskasse und ab 1906 den Achtstundentag.")}</p>
          <p className={styles.red}>{t("When the card for your microscope was written, he was 76 and still at work in the firm. He died less than ten months later.", "Als die Karte zu deinem Mikroskop geschrieben wurde, war er 76 und noch in der Firma tätig. Keine zehn Monate später starb er.")}</p>
        </div>
      </article>

      <section className={styles.part2}>
        <h2>{t("His life and your microscope", "Sein Leben und dein Mikroskop")}</h2>
        <ol className={styles.life}>
          {LIFE.map((l) => <li key={l.year} data-yours={l.yours}><b>{l.year}</b><span>{t(l.text)}</span></li>)}
        </ol>
      </section>

      <section className={styles.part2}>
        <h2>{t("His people, in your hands", "Seine Leute, in deinen Händen")}</h2>
        <dl className={styles.pairs}>
          <dt>Carl Metz</dt>
          <dd>{t("From 1887 he calculated the lenses, all for a tube of 170 mm.", "Er berechnete ab 1887 die Linsen, alle für 170 mm Tubuslänge.")} <Link href="/?part=drawTube">{t("Drawtube", "Auszugsrohr")}</Link></dd>
          <dt>Emil Keller</dt>
          <dd>{t("In 1902 he devised the fine focus with worm and heart-shaped cam.", "Er entwarf 1902 den Feintrieb mit Schnecke und Herzkurve.")} <Link href="/?part=fineDrive">{t("Fine-focus drive", "Feintrieb")}</Link></dd>
          <dt>{t("Unknown", "Unbekannt")}</dt>
          <dd>{t("Whoever assembled No. 181824. The Leica archive in Wetzlar can look up build dates.", "Wer Nr. 181824 zusammengebaut hat. Das Leica-Archiv in Wetzlar kann Baudaten nachschlagen.")}</dd>
        </dl>
      </section>
    </main>
  );
}
