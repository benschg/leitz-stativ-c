import type { Metadata } from "next";
import { Maker } from "@/components/text/Maker";
import { getLang } from "@/lib/prefs.server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "de" ? "Ernst Leitz" : "Ernst Leitz" };
}

export default function Page() {
  return <Maker />;
}
