"use client";
import { useEffect, useState, type ReactNode } from "react";
import { glide, remedy } from "@/lib/assist";
import { useT } from "@/lib/i18n";
import { LESSONS, type Step } from "@/lib/lessons";
import type { Problem, ProblemId } from "@/lib/optics";
import { useScope, viewOf } from "@/lib/store";
import styles from "./Simulator.module.css";

/** What can spoil a step without being part of it. */
const IN_THE_WAY = new Set<ProblemId>(["dark-mirror", "touching", "smeared", "no-condenser", "cylinder-closed", "dark-ground"]);
const help = (p: Problem) => void glide(remedy(p.id, useScope.getState()));

/** Below the picture: one thing to do next, and a hand for whoever wants it. */
export function Coach({ lesson, step, onStep, onLesson }: { lesson: number; step: number; onStep: (n: number) => void; onLesson: (n: number) => void }) {
  const t = useT();
  const problems = useScope((s) => viewOf(s).problems);
  const cracked = useScope((s) => s.cracked);
  const L = LESSONS[lesson], current: Step | undefined = L?.steps[step], note = L?.steps[step - 1]?.note;
  const [known, setKnown] = useState<ProblemId[]>([]);
  useEffect(() => { setKnown(viewOf(useScope.getState()).problems.map((p) => p.id)); }, [lesson, step]);

  if (cracked) {
    return (
      <Line say={t("The slide is cracked. Search upwards, never down.", "Das Präparat ist gesprungen. Immer nach oben suchen, nie nach unten.")}>
        <button type="button" onClick={() => { const s = useScope.getState(); s.set({ cracked: false, coarse: s.coarse + 6 }); }}>{t("New slide", "Neues Präparat")}</button>
      </Line>
    );
  }
  if (current) {
    const trouble = problems.find((p) => IN_THE_WAY.has(p.id) && !known.includes(p.id));
    const { ask, show } = current;
    return (
      <Line count={[step + 1, L.steps.length]} say={t(current.text)} note={note && t(note)}
        under={ask ? <Ask key={step} ask={ask} onRight={() => onStep(step + 1)} />
          : trouble && <p className={styles.trouble}>{t(trouble.title)}. <button type="button" onClick={() => help(trouble)}>{t("Put it right", "Beheben")}</button></p>}
      >
        {show && <button type="button" onClick={() => void glide(show(useScope.getState()), 1500)}>{t("Show me", "Zeig's mir")}</button>}
      </Line>
    );
  }
  if (L) {
    const next = LESSONS[lesson + 1];
    return (
      <Line say={t("Lesson done.", "Lektion geschafft.")} note={note && t(note)}>
        <button type="button" data-main onClick={() => onLesson(lesson + 1)}>{next ? `${t("Next", "Weiter")}: ${t(next.name)}` : t("Free practice", "Freies Üben")}</button>
      </Line>
    );
  }
  const problem = problems[0];
  if (problem) return <Line say={`${t(problem.title)}. ${t(problem.fix)}`}><button type="button" onClick={() => help(problem)}>{t("Show me", "Zeig's mir")}</button></Line>;
  return <Line say={t("Sharp and well lit. Drag the picture to explore.", "Scharf und gut beleuchtet. Zieh am Bild, um dich umzusehen.")} />;
}

function Line({ count, say, note, under, children }: { count?: [number, number]; say: string; note?: string; under?: ReactNode; children?: ReactNode }) {
  const t = useT();
  return (
    <section className={styles.coach} aria-label={t("What to do", "Was zu tun ist")}>
      {count && <span className={styles.count}>{count[0]}<small>/{count[1]}</small></span>}
      <div className={styles.say} aria-live="polite">
        {note && <p className={styles.note}>{note}</p>}
        <p className={styles.task}>{say}</p>
        {under}
      </div>
      {children}
    </section>
  );
}

function Ask({ ask, onRight }: { ask: NonNullable<Step["ask"]>; onRight: () => void }) {
  const t = useT();
  const [wrong, setWrong] = useState<number | null>(null);
  return (
    <p className={styles.ask}>
      {ask.options.map((o, i) => (
        <button key={i} type="button" data-wrong={wrong === i} onClick={() => (i === ask.right ? onRight() : setWrong(i))}>{t(o)}</button>
      ))}
    </p>
  );
}
