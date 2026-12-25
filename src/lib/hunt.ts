/** The rules of the hunt in the water drop. No drawing, no input. */
import { SPECIES, SPECIES_ORDER, type Creature, type Pond, type SpeciesId } from "./pond";

export const RULES = {
  /** Seconds of water at the start, the most there can be, and what a find adds. */
  start: 150,
  most: 180,
  bonus: 30,
  /** Ring in the middle of the lens, as a share of the field radius. */
  ring: 0.36,
  /** Seconds in the ring to record something, with the weak and the strong lens. */
  hold: [4, 3] as const,
  /** Drop radius when full and when dry, µm. */
  drop: [2600, 950] as const,
};

export interface Find { id: SpeciesId; points: number; first: boolean; creature: Creature }
/** What the lens shows; a slice of the optical model's result. */
export interface Sight { field: number; dz: number; depthOfField: number }

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Hunt {
  left = RULES.start;
  score = 0;
  found: SpeciesId[] = [];
  /** The creature in the ring. */
  target: Creature | null = null;
  /** Where the arrow points: the nearest kind not yet recorded. */
  wanted: Creature | null = null;
  /** 0 blurred to 1 sharp, for the target. */
  sharp = 0;
  /** Focus error for the target, µm. Positive: tube too high. */
  error = 0;
  over: "all" | "dry" | null = null;

  step(dt: number, pond: Pond, v: Sight, eye: [number, number], strong: boolean, helped: boolean): Find | null {
    if (this.over) return null;
    this.left -= dt;
    pond.radius = RULES.drop[1] + (RULES.drop[0] - RULES.drop[1]) * Math.min(1, Math.max(0, this.left / RULES.most));
    const ring = (v.field / 2) * RULES.ring;
    const away = (c: Creature) => Math.hypot(c.x - eye[0], c.y - eye[1]);

    // Hold on to the present one until it is clearly out of the ring.
    if (this.target && (this.target.got || away(this.target) > ring * 1.2)) this.target = null;
    if (!this.target) {
      let best = ring;
      for (const c of pond.creatures) if (!c.got && away(c) < best) { best = away(c); this.target = c; }
    }

    let wantedAway = this.wanted && !this.found.includes(this.wanted.id) ? away(this.wanted) * 0.7 : Infinity;
    if (wantedAway === Infinity) this.wanted = null;
    for (const c of pond.creatures) if (!this.found.includes(c.id) && away(c) < wantedAway) { wantedAway = away(c); this.wanted = c; }

    let find: Find | null = null;
    for (const c of pond.creatures) if (c !== this.target && !c.got) c.progress = Math.max(0, c.progress - dt * 0.05);
    const c = this.target;
    this.sharp = 0;
    this.error = 0;
    if (c) {
      const sp = SPECIES[c.id];
      this.error = v.dz - c.z;
      this.sharp = 1 - smooth(Math.max(1.3 * v.depthOfField, 6), Math.max(5 * v.depthOfField, 26), Math.abs(this.error));
      const cap = this.tooSmall(strong) ? 0.25 : 1;
      if (c.progress < cap) c.progress = Math.min(cap, c.progress + (dt * this.sharp) / RULES.hold[strong ? 1 : 0]);
      if (c.progress >= 1) {
        c.got = true;
        const first = !this.found.includes(c.id);
        const points = Math.round((sp.points * (strong ? 2 : 1) * (helped ? 1 : 1.5) * (first ? 1 : 0.5)) / 5) * 5;
        this.score += points;
        this.left = Math.min(RULES.most, this.left + (first ? RULES.bonus : RULES.bonus / 3));
        if (first) this.found.push(c.id);
        this.target = null;
        find = { id: c.id, points, first, creature: c };
      }
    }
    if (this.found.length === SPECIES_ORDER.length) {
      this.over = "all";
      this.score += Math.round(this.left) * 5;
    } else if (this.left <= 0) {
      this.left = 0;
      this.over = "dry";
    }
    return find;
  }

  tooSmall(strong: boolean): boolean {
    return !strong && !!this.target && !!SPECIES[this.target.id].small;
  }
}
