"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ERA_COOKIE, type Era } from "./text";

const EraContext = createContext<{ era: Era; setEra: (e: Era) => void }>({ era: "1919", setEra: () => {} });

/** "1919" dresses the app like a page of Leitz's 1910 manual; "today" shows it in natural colour. */
export function EraProvider({ initial, children }: { initial: Era; children: ReactNode }) {
  const [era, set] = useState(initial);
  const setEra = useCallback((e: Era) => {
    set(e);
    document.documentElement.dataset.era = e;
    document.cookie = `${ERA_COOKIE}=${e}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  const value = useMemo(() => ({ era, setEra }), [era, setEra]);
  return <EraContext.Provider value={value}>{children}</EraContext.Provider>;
}

export const useEra = () => useContext(EraContext);
