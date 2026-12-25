"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { demoOf, perform, stopDemo } from "@/lib/demo";
import { useT } from "@/lib/i18n";
import { GROUPS, PART, PARTS, SOURCE_LABEL, type PartGroup, type PartId } from "@/lib/parts";
import { useScope } from "@/lib/store";
import { camera } from "./model/rig";
import styles from "./PartPanel.module.css";
import { Icon } from "./ui/Icon";
import { Toggle } from "./ui/Toggle";

/** Picks a part from a list and moves up to it. With null one steps back again. */
export function select(id: PartId | null) {
  stopDemo();
  const { explode, section, set } = useScope.getState();
  // Parts that sit inside others would stay hidden, so the rest fades back.
  set({ selected: id, hovered: null, focus: id && PART[id].inside && explode < 0.3 && !section ? [id] : null });
  if (id) camera.frame(id);
  else camera.back();
}

export function step(d: number) {
  const i = PARTS.findIndex((x) => x.id === useScope.getState().selected);
  select(PARTS[(i + d + PARTS.length) % PARTS.length].id);
}

/** Names of parts. Pointing at one lights it up in the model. */
export function PartNames({ ids }: { ids: readonly PartId[] }) {
  const t = useT();
  const hovered = useScope((s) => s.hovered);
  const light = (id: PartId | null) => useScope.getState().set({ hovered: id });
  return (
    <ul className={styles.names}>
      {ids.map((id) => (
        <li key={id}>
          <button type="button" data-hot={hovered === id} onClick={() => select(id)} onPointerEnter={() => light(id)} onPointerLeave={() => light(null)} onFocus={() => light(id)} onBlur={() => light(null)}>
            {t(PART[id].name)}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The group someone has unfolded. It is still open when they come back from a part. */
let unfolded: PartGroup | null = null;
export const foldAll = () => { unfolded = null; };

/** Every part, folded up by function. */
export function PartIndex({ open }: { open?: PartGroup }) {
  const t = useT();
  const [first] = useState(() => unfolded ?? open);
  return (
    <div className={styles.index}>
      {GROUPS.map((g) => {
        const ids = PARTS.filter((p) => p.group === g.id).map((p) => p.id);
        return (
          <details key={g.id} name="parts" open={g.id === first} onToggle={(e) => { if (e.currentTarget.open) unfolded = g.id; else if (unfolded === g.id) unfolded = null; }}>
            <summary><Icon name="next" size={16} />{t(g.name)} <span>{ids.length}</span></summary>
            <PartNames ids={ids} />
          </details>
        );
      })}
    </div>
  );
}

/** Lesson in the simulator that practises a part. */
const LESSON: Partial<Record<PartId, string>> = {
  eyepiece: "measure", drawTube: "power", nosepiece: "power", obj3: "focus", objMid: "power", objOil: "oil",
  coarse: "focus", carriage: "focus", fineDrive: "focus", fineKnobs: "focus", mechStage: "focus",
  condenser: "light", irisCarrier: "contrast", substage: "light", mirror: "light",
};

export function PartDetail({ id }: { id: PartId }) {
  const t = useT();
  const p = PART[id];
  const alone = useScope((s) => s.focus?.length === 1 && s.focus[0] === id);
  const demo = useScope((s) => demoOf(id, s.section));
  const [moving, setMoving] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);
  /** Where page and panel stood before. */
  const [from] = useState(() => ({ page: window.scrollY, panel: document.querySelector("aside")?.scrollTop ?? 0 }));
  const back = () => {
    select(null);
    // As soon as the lists are in place again.
    requestAnimationFrame(() => {
      window.scrollTo({ top: from.page });
      document.querySelector("aside")?.scrollTo({ top: from.panel });
    });
  };
  useEffect(() => {
    setMoving(false);
    const panel = top.current?.closest("aside");
    if (!panel) return;
    // Beside the picture the panel scrolls; on a phone it stands below, and the page does.
    if (panel.scrollHeight > panel.clientHeight) panel.scrollTo({ top: 0 });
    const name = top.current!.getBoundingClientRect(), picture = document.querySelector("canvas")?.getBoundingClientRect();
    const covered = !!picture && panel.getBoundingClientRect().left < picture.right && name.top < picture.bottom + 30;
    if (covered || name.bottom > window.innerHeight - 90) panel.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [id]);
  const move = async () => {
    setMoving(true);
    camera.frame(id, demo?.reach);
    await perform(id);
    setMoving(false);
  };
  return (
    <article className={styles.detail}>
      <button type="button" className={styles.back} onClick={back}><Icon name="prev" size={16} />{t("Back", "Zurück")}</button>
      <h2 ref={top}>{t(p.name)}</h2>
      <p>{t(p.what)}</p>
      <p>{t(p.use)}</p>
      {p.yours && <p className={styles.yours}>{t(p.yours)}</p>}
      {(demo || LESSON[id]) && (
        <p className={styles.tries}>
          {demo && <button type="button" onClick={move} disabled={moving}>{t("Show how it moves", "Bewegung zeigen")}</button>}
          {LESSON[id] && <Link href={`/simulator?lesson=${LESSON[id]}`}>{t("Practise", "Üben")}</Link>}
        </p>
      )}
      <div className={styles.actions}>
        <Toggle on={alone} onClick={() => useScope.getState().set({ focus: alone ? null : [id] })}>{t("Only this part", "Nur dieses Teil")}</Toggle>
        <span>
          <button type="button" className={styles.step} onClick={() => step(-1)} aria-label={t("Previous part", "Voriges Teil")}><Icon name="prev" size={18} /></button>
          <button type="button" className={styles.step} onClick={() => step(1)} aria-label={t("Next part", "Nächstes Teil")}><Icon name="next" size={18} /></button>
        </span>
      </div>
      <p className={styles.sources}>{t("Source", "Quelle")}: {p.sources.map((s) => t(SOURCE_LABEL[s])).join("; ")}</p>
    </article>
  );
}
