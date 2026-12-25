"use client";
import type { ReactNode } from "react";
import styles from "./ui.module.css";

interface Props {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
  /** Words at either end of the scale. */
  ends?: [ReactNode, ReactNode];
  /** Shown at the right of the label. */
  reading?: ReactNode;
  valueText?: string;
  disabled?: boolean;
}

/** A graduated slider: ticks like the drawtube scale, thumb like a milled head. */
export function Slider({ label, value, min = 0, max = 1, step = 0.001, onChange, ends, reading, valueText, disabled }: Props) {
  return (
    <label className={styles.slider} data-disabled={disabled}>
      <span className={styles.sliderHead}>
        <span>{label}</span>
        {reading !== undefined && <span className={styles.reading}>{reading}</span>}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        onChange={(e) => onChange(+e.target.value)}
      />
      {ends && (
        <span className={styles.ends}>
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
    </label>
  );
}
