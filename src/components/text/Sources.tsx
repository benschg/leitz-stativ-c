"use client";
import { useT } from "@/lib/i18n";
import { tx, type Text } from "@/lib/text";
import styles from "./text.module.css";

const BASIS: [Text, Text][] = [
  [tx("Shape and size", "Form und Maße"), tx("Worked out from your photos. Most edges match within 1 to 2 mm.", "Aus deinen Fotos berechnet. Die meisten Kanten passen auf 1 bis 2 mm.")],
  [tx("Lenses", "Linsen"), tx("Leitz manual of 1910 and your card. Every number on the card comes out within 1.5 %.", "Leitz-Anleitung von 1910 und deine Karte. Jede Zahl der Karte stimmt auf 1,5 %.")],
  [tx("Inner parts", "Innenleben"), tx("Drawn after Leitz's own sections, not after yours. It was not opened for this.", "Nach Schnittzeichnungen von Leitz, nicht nach deinem Gerät. Es wurde dafür nicht geöffnet.")],
  [tx("Estimated", "Geschätzt"), tx("Travel of the coarse drive per turn, field of eyepieces I and IV, underside of the foot.", "Weg des Grobtriebs je Umdrehung, Sehfeld der Okulare I und IV, Unterseite des Fußes.")],
  [tx("Pond life", "Teichleben"), tx("Typical sizes. Fast swimmers are slowed to a quarter or less, so you can follow them.", "Übliche Größen. Schnelle Schwimmer sind auf ein Viertel oder weniger gebremst, damit du folgen kannst.")],
  [tx("Still open", "Noch offen"), tx("Whether the middle lens is a No. 5 or a No. 7. You can switch it in the simulator.", "Ob das mittlere Objektiv eine Nr. 5 oder Nr. 7 ist. Im Simulator umschaltbar.")],
];

const SOURCES: { title: string; url: string; use: Text }[] = [
  { title: "E. Leitz: The Microscope and some hints on how to use it, 1910", url: "https://archive.org/details/b28058896", use: tx("Lens data, fine focus, handling, engravings", "Linsendaten, Feintrieb, Handhabung, Stiche") },
  { title: "E. Leitz: Microscopes, 1907", url: "https://archive.org/details/b28058690", use: tx("Stand, condenser, nosepiece, mark 152", "Stativ, Kondensor, Revolver, Marke 152") },
  { title: "E. Leitz: Microscopes, 1923", url: "https://archive.org/details/leitz-microscopes-1923", use: tx("Purpose of Model C, eyepieces, condenser aperture", "Zweck von Modell C, Okulare, Apertur des Kondensors") },
  { title: "Museum optischer Instrumente: Nr. 117298, um 1909", url: "https://musoptin.com/item/labormikroskop-ernst-leitz-117298-1909/", use: tx("The same model and its use in clinics", "Dasselbe Modell und sein Einsatz in Kliniken") },
  { title: "Museum optischer Instrumente: Nr. 179569, 1917", url: "https://musoptin.com/item/mikroskop-fuer-gehirnschnitte-ernst-leitz-179569-1917/", use: tx("Dating by serial number", "Datierung über die Seriennummer") },
  { title: "Museum optischer Instrumente: Nr. 150563, 1912", url: "https://www.museum-optischer-instrumente.de/leitz_150563.html", use: tx("Dating by serial number", "Datierung über die Seriennummer") },
  { title: "Science History Institute: Leitz Type C, No. 255384", url: "https://digital.sciencehistory.org/works/39deev7", use: tx("Size of a later one", "Maße eines späteren Exemplars") },
  { title: "Micscape: The Leitz Stativ A", url: "http://www.microscopy-uk.org.uk/mag/artapr08/iw-leitzstativa.html", use: tx("The larger sister model", "Das größere Schwestermodell") },
  { title: "Neue Deutsche Biographie: Ernst Leitz", url: "https://www.deutsche-biographie.de/sfz50112.html", use: tx("His life", "Sein Leben") },
  { title: "Wikipedia: Ernst Leitz I", url: "https://de.wikipedia.org/wiki/Ernst_Leitz_I", use: tx("Pension fund, eight-hour day", "Pensionskasse, Achtstundentag") },
  { title: "Wikipedia: Ernst Leitz GmbH", url: "https://en.wikipedia.org/wiki/Ernst_Leitz_GmbH", use: tx("Production numbers", "Produktionszahlen") },
  { title: "Wikimedia Commons: Ernst Leitz circa 1910", url: "https://commons.wikimedia.org/wiki/File:Ernst_Leitz_circa_1910.jpg", use: tx("Portrait, public domain", "Porträt, gemeinfrei") },
];

export function Sources() {
  const t = useT();
  return (
    <main className={styles.page}>
      <header className={styles.head}><h1>{t("Sources", "Quellen")}</h1></header>
      <section className={styles.part2}>
        <h2>{t("How sure is it?", "Wie sicher ist das?")}</h2>
        <dl className={styles.pairs}>
          {BASIS.map(([a, b]) => <div key={a.en} className={styles.pair}><dt>{t(a)}</dt><dd>{t(b)}</dd></div>)}
        </dl>
      </section>
      <section className={styles.part2}>
        <h2>{t("Where it comes from", "Woher es kommt")}</h2>
        <ul className={styles.refs}>
          {SOURCES.map((s) => <li key={s.url}><a href={s.url}>{s.title}</a><span>{t(s.use)}</span></li>)}
        </ul>
      </section>
      <section className={styles.part2}>
        <h2>{t("Seen on your photos", "Auf deinen Fotos gesehen")}</h2>
        <div className={styles.photos}>
          {([
            ["/photos/inclined.jpg", tx("Tilted, all three lenses", "Geneigt, alle drei Objektive")],
            ["/photos/objectives.jpg", tx("The 1/12 is marked 1.30 and 100:1", "Das 1/12 trägt 1,30 und 100:1")],
            ["/photos/card.jpg", tx("The card, 24 September 1919", "Die Karte, 24. September 1919")],
          ] as [string, Text][]).map(([src, cap]) => (
            <figure key={src}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" loading="lazy" />
              <figcaption>{t(cap)}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
