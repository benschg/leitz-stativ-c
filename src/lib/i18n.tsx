"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { LANG_COOKIE, type Lang, type Text } from "./text";

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

/** Holds the chosen language and remembers it in a cookie, so the server renders the right one next time. */
export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, set] = useState(initial);
  const setLang = useCallback((l: Lang) => {
    set(l);
    document.documentElement.lang = l;
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

/** `const t = useT(); t(TEXTS.title)` or `t("Names", "Namen")`. */
export function useT() {
  const { lang } = useLang();
  return useCallback(
    (a: Text | string, de?: string): string => (typeof a === "string" ? (lang === "de" && de !== undefined ? de : a) : a[lang]),
    [lang],
  );
}

/** Numbers with the decimal sign of the current language. */
export function useNum() {
  const { lang } = useLang();
  return useCallback(
    (v: number, digits = 0) => new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }).format(v),
    [lang],
  );
}
