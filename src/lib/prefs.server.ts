import { cookies, headers } from "next/headers";
import { ERA_COOKIE, LANG_COOKIE, type Era, type Lang } from "./text";

/** The visitor's choice, or else the browser's preference. */
export async function getLang(): Promise<Lang> {
  const saved = (await cookies()).get(LANG_COOKIE)?.value;
  if (saved === "de" || saved === "en") return saved;
  return /^\s*de\b/i.test((await headers()).get("accept-language") ?? "") ? "de" : "en";
}

export async function getEra(): Promise<Era> {
  return (await cookies()).get(ERA_COOKIE)?.value === "today" ? "today" : "1919";
}
