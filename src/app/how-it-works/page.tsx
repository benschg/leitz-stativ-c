import type { Metadata } from "next";
import { HowItWorks } from "@/components/how/HowItWorks";
import { getLang } from "@/lib/prefs.server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "de" ? "So funktioniert's" : "How it works" };
}

export default function Page() {
  return <HowItWorks />;
}
