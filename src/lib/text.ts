export type Lang = "en" | "de";
export type Text = Record<Lang, string>;

export type Era = "1919" | "today";

export const LANG_COOKIE = "lang";
export const ERA_COOKIE = "era";

/** A short text in both languages. */
export const tx = (en: string, de: string): Text => ({ en, de });

/** Decimal comma for German text built outside React. */
export const comma = (v: number, digits: number) => v.toFixed(digits).replace(".", ",");
