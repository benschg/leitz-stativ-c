"use client";
import { useSyncExternalStore } from "react";

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (f: () => void) => {
  const m = window.matchMedia(query);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};

/** True when the person has asked their device for less movement. */
export const useCalm = () => useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
