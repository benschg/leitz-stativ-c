"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useEra } from "@/lib/era";
import { useLang, useT } from "@/lib/i18n";
import { tx, type Era, type Lang } from "@/lib/text";
import styles from "./Nav.module.css";

const LINKS = [
  ["/", tx("Model", "Modell")],
  ["/how-it-works", tx("How it works", "So funktioniert's")],
  ["/simulator", tx("Simulator", "Simulator")],
  ["/use-it", tx("Use yours", "Benutzen")],
  ["/maker", tx("The maker", "Der Hersteller")],
  ["/sources", tx("Sources", "Quellen")],
] as const;

export function Nav() {
  const path = usePathname();
  const t = useT();
  const { lang, setLang } = useLang();
  const { era, setEra } = useEra();
  // On a phone the menu is wider than the screen: bring the current page into view.
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const m = menu.current, a = m?.querySelector("[aria-current]");
    if (!m || !a) return;
    const r = a.getBoundingClientRect(), box = m.getBoundingClientRect();
    m.scrollLeft += r.left + r.width / 2 - box.left - box.width / 2;
  }, [path, lang]);
  return (
    <header className={styles.nav}>
      <Link href="/" className={styles.name}>
        Leitz Stativ C <span>{t("No.", "Nr.")} 181824</span>
      </Link>
      <nav ref={menu} aria-label={t("Main", "Hauptmenü")}>
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            {t(label)}
          </Link>
        ))}
      </nav>
      <div className={styles.switch} role="group" aria-label={t("Look", "Ansicht")}>
        {(["1919", "today"] as Era[]).map((e) => (
          <button key={e} type="button" aria-pressed={era === e} onClick={() => setEra(e)}>
            {e === "1919" ? "1919" : t("Today", "Heute")}
          </button>
        ))}
      </div>
      <div className={styles.switch} role="group" aria-label={t("Language", "Sprache")}>
        {(["de", "en"] as Lang[]).map((l) => (
          <button key={l} type="button" lang={l} aria-pressed={lang === l} aria-label={l === "de" ? "Deutsch" : "English"} onClick={() => setLang(l)}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
    </header>
  );
}
