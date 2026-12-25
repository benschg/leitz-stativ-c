/**
 * A drop of pond water and what lives in it. Pure simulation, no drawing.
 * Micrometres and seconds, in the same frame as the slide. Sizes are true to life;
 * the fast swimmers are slowed to about a quarter so that a hand can follow them.
 */
import { tx, type Text } from "./text";

export type SpeciesId = "amoeba" | "vorticella" | "euglena" | "volvox" | "paramecium" | "rotifer" | "tardigrade" | "nauplius";

export interface Species {
  id: SpeciesId;
  name: Text;
  fact: Text;
  /** Length in µm. */
  size: number;
  /** Cruising speed in µm/s. */
  speed: number;
  /** Too small to record with No. 3. */
  small?: boolean;
  /** Stays on the glass instead of swimming at changing depth. */
  crawls?: boolean;
  points: number;
}

export const SPECIES: Record<SpeciesId, Species> = {
  amoeba: {
    id: "amoeba", size: 300, speed: 13, crawls: true, points: 100,
    name: tx("Amoeba", "Amöbe"),
    fact: tx("Flows along and has no fixed shape.", "Fließt voran und hat keine feste Form."),
  },
  tardigrade: {
    id: "tardigrade", size: 340, speed: 42, crawls: true, points: 150,
    name: tx("Water bear", "Bärtierchen"),
    fact: tx("Eight legs with claws. Dried out, it can wait for years.", "Acht Beine mit Krallen. Ausgetrocknet kann es jahrelang warten."),
  },
  volvox: {
    id: "volvox", size: 400, speed: 95, points: 150,
    name: tx("Volvox", "Kugelalge"),
    fact: tx("Thousands of cells roll as one ball, with young balls inside.", "Tausende Zellen rollen als eine Kugel, mit jungen Kugeln darin."),
  },
  vorticella: {
    id: "vorticella", size: 70, speed: 0, small: true, crawls: true, points: 200,
    name: tx("Bell animal", "Glockentierchen"),
    fact: tx("Its stalk snaps back when startled. Move gently.", "Der Stiel schnellt bei Schreck zurück. Beweg dich sanft."),
  },
  rotifer: {
    id: "rotifer", size: 330, speed: 120, points: 200,
    name: tx("Wheel animal", "Rädertierchen"),
    fact: tx("Crowns of hairs that look like two turning wheels.", "Wimpernkränze, die wie zwei drehende Räder aussehen."),
  },
  euglena: {
    id: "euglena", size: 54, speed: 62, small: true, points: 250,
    name: tx("Euglena", "Augentierchen"),
    fact: tx("Green like a plant, swims like an animal. The red spot finds light.", "Grün wie eine Pflanze, schwimmt wie ein Tier. Der rote Fleck findet Licht."),
  },
  paramecium: {
    id: "paramecium", size: 220, speed: 235, points: 250,
    name: tx("Slipper animal", "Pantoffeltierchen"),
    fact: tx("Thousands of hairs row it along. It bumps, backs off and turns.", "Tausende Wimpern rudern. Es stößt an, setzt zurück und dreht."),
  },
  nauplius: {
    id: "nauplius", size: 175, speed: 0, points: 300,
    name: tx("Copepod larva", "Hüpferlingslarve"),
    fact: tx("One red eye, six legs, always jumping.", "Ein rotes Auge, sechs Beine, immer am Hüpfen."),
  },
};

export const SPECIES_ORDER = Object.keys(SPECIES) as SpeciesId[];

export interface Creature {
  key: number;
  id: SpeciesId;
  x: number;
  y: number;
  /** Height above the glass. */
  z: number;
  zAim: number;
  /** Heading in radians. */
  a: number;
  v: number;
  /** Beat of hairs, wheels or legs; or how far it has rolled. */
  ph: number;
  /** Contraction, 0 to 1. */
  k: number;
  mood: number;
  clock: number;
  aim: number;
  depthClock: number;
  seed: number;
  /** Foot of the stalk, for the one that has one. */
  foot: [number, number];
  /** Share of the observation done, 0 to 1. */
  progress: number;
  got: boolean;
}

const TAU = Math.PI * 2;
const near = (from: number, to: number) => ((((to - from) % TAU) + TAU + Math.PI) % TAU) - Math.PI;
const approach = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));

export class Pond {
  creatures: Creature[] = [];
  /** Radius of the drop. It shrinks as the water dries. */
  radius = 2600;
  time = 0;
  /** Nothing moves while the game is paused. */
  halted = false;
  private s = 1;

  constructor(seed = 1919) { this.fill(seed); }

  private r() {
    // mulberry32
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** One of each, and a few more of the common ones, spread through the drop. */
  fill(seed: number) {
    this.s = seed | 0;
    this.time = 0;
    this.radius = 2600;
    const cast: SpeciesId[] = [...SPECIES_ORDER, "paramecium", "euglena", "euglena", "volvox", "nauplius"];
    this.creatures = cast.map((id, i) => {
      // Sunflower spacing keeps them apart; the slow ones start near the middle.
      const d = 330 + 1900 * Math.sqrt((i + 0.4) / cast.length), an = i * 2.39996 + this.r() * 0.7;
      return this.make(id, i, Math.cos(an) * d, Math.sin(an) * d);
    });
  }

  make(id: SpeciesId, key: number, x: number, y: number): Creature {
    const sp = SPECIES[id];
    const z = sp.crawls ? this.r() * 5 : 8 + this.r() * 50;
    const a = this.r() * TAU;
    return {
      key, id, x, y, z, zAim: z, a, v: sp.speed, ph: this.r() * TAU, k: 0, mood: 0, clock: 1 + this.r() * 3, aim: a,
      depthClock: 2 + this.r() * 4, seed: this.r() * 100, foot: [x - Math.cos(a) * 235, y - Math.sin(a) * 235], progress: 0, got: false,
    };
  }

  /** `hand` is how fast the slide is being pushed, µm/s; `eye` is the middle of the view. */
  step(dt: number, hand = 0, eye: [number, number] = [0, 0]) {
    if (this.halted) return;
    this.time += dt;
    for (const c of this.creatures) this.move(c, dt, hand, eye);
  }

  private move(c: Creature, dt: number, hand: number, eye: [number, number]) {
    const sp = SPECIES[c.id];
    const r = () => this.r();
    c.clock -= dt;
    c.depthClock -= dt;
    if (c.depthClock < 0) {
      c.depthClock = 3 + r() * 5;
      c.zAim = sp.crawls ? r() * 5 : 4 + r() * 62;
    }
    c.z = approach(c.z, c.zAim, 0.45, dt);

    let turn = 1.4;
    switch (c.id) {
      case "amoeba":
        c.v = sp.speed;
        if (c.clock < 0) { c.clock = 6 + r() * 8; c.aim = c.a + (r() - 0.5) * 1.6; }
        turn = 0.18;
        break;
      case "tardigrade":
        // trundles, then stops to look about
        if (c.clock < 0) { c.mood = c.mood ? 0 : 1; c.clock = c.mood ? 0.8 + r() * 1.4 : 3 + r() * 5; c.aim = c.a + (r() - 0.5) * 1.8; }
        c.v = approach(c.v, c.mood ? 0 : sp.speed, 5, dt);
        c.ph += dt * (0.5 + (c.v / sp.speed) * 6.2);
        turn = 0.8;
        break;
      case "volvox":
        c.v = sp.speed;
        c.ph += (dt * c.v) / 105;
        if (c.clock < 0) { c.clock = 4 + r() * 5; c.aim = c.a + (r() - 0.5) * 1.5; }
        turn = 0.35;
        break;
      case "vorticella": {
        const close = Math.hypot(c.x - eye[0], c.y - eye[1]) < 420;
        if (c.mood === 0 && (c.clock < 0 || (close && hand > 230))) { c.mood = 1; c.clock = 0.7 + r() * 0.5; }
        else if (c.mood === 1 && c.clock < 0) { c.mood = 2; c.clock = 2.2; }
        else if (c.mood === 2 && c.clock < 0) { c.mood = 0; c.clock = 5 + r() * 6; }
        c.k = c.mood === 1 ? approach(c.k, 1, 30, dt) : approach(c.k, 0, 1.6, dt);
        c.ph += dt * (1 - c.k);
        c.a = c.aim + 0.13 * Math.sin(this.time * 0.8 + c.seed);
        const L = 235 + (40 - 235) * c.k;
        c.x = c.foot[0] + Math.cos(c.a) * L;
        c.y = c.foot[1] + Math.sin(c.a) * L;
        return;
      }
      case "rotifer":
        // 0 swims with its wheels, 1 holds on and feeds, 2 loops along like a leech
        if (c.clock < 0) {
          c.mood = (c.mood + 1 + Math.floor(r() * 2)) % 3;
          c.clock = c.mood === 0 ? 2.5 + r() * 2 : 2.6 + r() * 2.6;
          c.aim = c.a + (r() - 0.5) * 2;
        }
        if (c.mood === 2) {
          const loop = Math.sin(this.time * 4.4 + c.seed);
          c.k = 0.5 + 0.5 * loop;
          c.v = loop < 0 ? 0 : 120 * Math.cos(this.time * 4.4 + c.seed) ** 2;
        } else {
          c.k = approach(c.k, 0, 4, dt);
          c.v = approach(c.v, c.mood === 0 ? sp.speed : 3, 3, dt);
        }
        c.ph += dt;
        turn = 1;
        break;
      case "euglena":
        if (c.clock < 0) { c.mood = c.mood ? 0 : r() < 0.35 ? 1 : 0; c.clock = c.mood ? 1.6 + r() : 2 + r() * 4; c.aim = c.a + (r() - 0.5) * 2.4; }
        c.k = approach(c.k, c.mood ? 0.5 + 0.5 * Math.sin(this.time * 2.6) : 0, 3, dt);
        c.v = approach(c.v, c.mood ? 6 : sp.speed, 3, dt);
        c.ph += dt;
        break;
      case "paramecium":
        // cruise, bump, back off, turn, cruise
        if (c.clock < 0) {
          if (c.mood === 0) { c.mood = 1; c.clock = 0.55; }
          else { c.mood = 0; c.clock = 2.6 + r() * 3.6; c.aim = c.a + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 1.5); }
        }
        c.v = approach(c.v, c.mood ? -130 : sp.speed, 7, dt);
        c.ph += dt * (c.v / sp.speed) * 3.4;
        c.aim += Math.sin(this.time * 1.7 + c.seed) * 0.22 * dt;
        turn = 2.6;
        break;
      case "nauplius":
        // hangs still, then a stroke of all six legs
        if (c.clock < 0) { c.clock = 0.55 + r() * 1.5; c.v = 760 + r() * 420; c.aim = c.a + (r() - 0.5) * 1.7; c.a = c.aim; c.k = 1; }
        c.v = approach(c.v, 5, 5.2, dt);
        c.k = approach(c.k, 0, 5.5, dt);
        c.ph += dt;
        break;
    }

    // Everything turns back before the edge of the water.
    const d = Math.hypot(c.x, c.y), room = this.radius - 170 - sp.size * 0.4;
    if (d > room) {
      const home = Math.atan2(-c.y, -c.x);
      if (Math.abs(near(c.a, home)) > 1.1) c.aim = home + (r() - 0.5) * 0.8;
      turn = Math.max(turn, 2.8);
      if (d > room + 40) { c.x *= 1 - Math.min(1, dt * 2) * (1 - (room + 40) / d); c.y *= 1 - Math.min(1, dt * 2) * (1 - (room + 40) / d); }
    }
    c.a += Math.max(-turn * dt, Math.min(turn * dt, near(c.a, c.aim)));
    c.x += Math.cos(c.a) * c.v * dt;
    c.y += Math.sin(c.a) * c.v * dt;
  }
}

export const pond = new Pond();

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { pond: Pond }).pond = pond;
