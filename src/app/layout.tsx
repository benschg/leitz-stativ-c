import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Nav } from "@/components/Nav";
import { LangProvider } from "@/lib/i18n";
import { EraProvider } from "@/lib/era";
import { getEra, getLang } from "@/lib/prefs.server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const de = (await getLang()) === "de";
  return {
    title: { default: `Leitz Stativ C, ${de ? "Nr." : "No."} 181824`, template: "%s · Leitz Stativ C" },
    description: de
      ? "3D-Modell, Erklärung und Simulator für ein Mikroskop von Ernst Leitz, Wetzlar, 1919."
      : "3D model, explainer and simulator for an Ernst Leitz Wetzlar microscope from 1919.",
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12181a" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [lang, era] = await Promise.all([getLang(), getEra()]);
  return (
    <html lang={lang} data-era={era}>
      <body>
        <LangProvider initial={lang}>
          <EraProvider initial={era}>
            <Nav />
            {children}
          </EraProvider>
        </LangProvider>
      </body>
    </html>
  );
}
