import type { Metadata } from "next";
import { UseIt } from "@/components/text/UseIt";
import { getLang } from "@/lib/prefs.server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "de" ? "Benutzen" : "Use yours" };
}

export default function Page() {
  return <UseIt />;
}
