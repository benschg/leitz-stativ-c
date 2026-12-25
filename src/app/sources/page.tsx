import type { Metadata } from "next";
import { Sources } from "@/components/text/Sources";
import { getLang } from "@/lib/prefs.server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "de" ? "Quellen" : "Sources" };
}

export default function Page() {
  return <Sources />;
}
