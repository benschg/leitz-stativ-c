"use client";
import type { ReactNode } from "react";
import styles from "./ui.module.css";

export function Toggle({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={styles.toggle} aria-pressed={on} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

/** One choice out of a few, as a joined row of buttons. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T | null;
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.choice} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} disabled={o.disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
