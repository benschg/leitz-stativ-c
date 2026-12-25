import { irisFor, remedy, sharpAt } from "./assist";
import { fineOffset, periodVisibility, type View } from "./optics";
import { CONDENSER, TUBE } from "./specs";
import { AS_FOUND, type ScopeState } from "./store";
import { tx, type Text } from "./text";

/** Controls a step can point at. */
export type ControlId =
  | "image" | "closer" | "coarse" | "fine" | "objective" | "eyepiece" | "drawTube"
  | "mirror" | "iris" | "condenser" | "oblique" | "oil" | "slide" | "scale";
export type Look = "whole" | "side" | "below";

export interface Step {
  text: Text;
  at?: ControlId;
  look?: Look;
  /** `from` is the state when the step began. */
  done?: (s: ScopeState, v: View, from: ScopeState) => boolean;
  /** Where the controls go when one asks to be shown. */
  show?: (s: ScopeState) => Partial<ScopeState>;
  ask?: { options: Text[]; right: number };
  /** Shown once the step is done. */
  note?: Text;
}

export interface Lesson {
  id: string;
  name: Text;
  start: Partial<ScopeState>;
  steps: Step[];
}

/** Tube height that leaves the lens `mm` above its sharp position. */
const above = (mm: number) => (s: ScopeState) => ({ coarse: sharpAt(s.objective, s.drawTube) - fineOffset(s.fineTurns) + mm });
const focus = (s: ScopeState) => remedy("defocus", s);
const sharp = (v: View) => Math.abs(v.dz) < v.depthOfField * 0.9;
const lit = { mirrorX: 0, mirrorY: 0 };
const high = (s: ScopeState) => s.objective === "7" || s.objective === "5";
const no3: Partial<ScopeState> = { ...lit, slot: 0, objective: "3", coarse: sharpAt("3", TUBE.collapsed), condenserDrop: 3, iris: irisFor("3") };
const no7: Partial<ScopeState> = { ...lit, slot: 1, objective: "7", coarse: sharpAt("7"), drawTube: TUBE.mark, iris: irisFor("7") };

/** Free practice starts with a good picture. */
export const FREE: Partial<ScopeState> = { ...no3, drawTube: TUBE.mark, coarse: sharpAt("3"), specimen: "onion" };

export const LESSONS: Lesson[] = [
  {
    id: "light",
    name: tx("First light", "Erstes Licht"),
    // Already in focus, so that the cells appear with the light.
    start: { ...AS_FOUND, rays: true, coarse: sharpAt("3", TUBE.collapsed) },
    steps: [
      { at: "objective", look: "whole", text: tx("Turn the weakest lens into place: No. 3.", "Drehe das schwächste Objektiv ein: Nr. 3."), done: (s) => s.objective === "3", show: () => ({ slot: 0, objective: "3" }) },
      { at: "mirror", look: "below", text: tx("Tilt the mirror until the field is bright and even.", "Neige den Spiegel, bis das Feld hell und gleichmäßig ist."), done: (s) => Math.hypot(s.mirrorX, s.mirrorY) < 3, show: () => lit },
      { at: "condenser", look: "below", text: tx("Raise the condenser to about 3 mm below the slide.", "Hebe den Kondensor bis etwa 3 mm unter das Präparat."), done: (s) => s.condenserDrop > 1.9 && s.condenserDrop < 4, show: () => ({ condenserDrop: 3 }) },
    ],
  },
  {
    id: "focus",
    name: tx("Find the picture", "Das Bild finden"),
    start: { ...AS_FOUND, ...no3, coarse: 24 },
    steps: [
      { at: "coarse", look: "side", text: tx("Look from the side. Lower the tube to a gap of 5 mm.", "Schau von der Seite. Senke den Tubus auf 5 mm Abstand."), done: (_, v) => v.gap < 5.25, show: above(-0.5) },
      { at: "coarse", text: tx("Eye to the eyepiece. Raise slowly until cells appear.", "Auge ans Okular. Langsam heben, bis Zellen auftauchen."), done: (_, v) => Math.abs(v.dz) < 70, show: above(0.05), note: tx("Always search upwards. Then the lens cannot hit the slide.", "Immer nach oben suchen. So stößt die Linse nie ans Glas.") },
      { at: "fine", text: tx("Sharpen with the fine knob.", "Mit dem Feintrieb scharfstellen."), done: (_, v) => sharp(v), show: focus },
      { at: "image", text: tx("Drag the picture. The slide itself runs the other way.", "Zieh am Bild. Das Präparat selbst läuft andersherum."), done: (s, _, f) => Math.hypot(s.stageX - f.stageX, s.stageY - f.stageY) > 120, show: (s) => ({ stageX: s.stageX + 260, stageY: s.stageY - 90 }) },
    ],
  },
  {
    id: "contrast",
    name: tx("Set the contrast", "Kontrast einstellen"),
    start: { ...no3, specimen: "onion", iris: 1 },
    steps: [
      { at: "iris", look: "below", text: tx("Close the lower iris almost fully. Edges turn thick and dark.", "Schließe die untere Blende fast ganz. Kanten werden dick und dunkel."), done: (_, v) => v.fill < 0.34, show: () => ({ iris: 0.06 }) },
      { at: "iris", text: tx("Open it until the walls are thin but still clear.", "Öffne sie, bis die Wände fein, aber noch deutlich sind."), done: (_, v) => v.fill > 0.5 && v.fill < 0.95, show: (s) => ({ iris: irisFor(s.objective) }), note: tx("Rule for dry lenses: about two thirds open.", "Faustregel ohne Öl: etwa zwei Drittel offen.") },
    ],
  },
  {
    id: "power",
    name: tx("Go stronger", "Stärker vergrößern"),
    start: { ...no3, specimen: "blood" },
    steps: [
      { at: "drawTube", look: "whole", text: tx("Pull the drawtube out to 152.", "Zieh das Auszugsrohr auf 152."), done: (s) => Math.abs(s.drawTube - TUBE.mark) < 1.6, show: () => ({ drawTube: TUBE.mark }) },
      { at: "objective", look: "side", text: tx("Turn to the middle lens. The focus stays almost right.", "Drehe das mittlere Objektiv ein. Die Schärfe stimmt fast."), done: high, show: (s) => ({ slot: 1, objective: s.slots[1] }) },
      { at: "fine", text: tx("Only the fine knob now. The gap is 0.3 mm.", "Jetzt nur noch Feintrieb. Es bleiben 0,3 mm Abstand."), done: (s, v) => high(s) && sharp(v), show: focus },
      { at: "condenser", look: "below", text: tx("Raise the condenser right up to the slide.", "Hebe den Kondensor ganz ans Präparat."), done: (s) => s.condenserDrop < 1.9, show: () => ({ condenserDrop: CONDENSER.best }) },
      { at: "iris", text: tx("Open the iris to about two thirds of the lens.", "Öffne die Blende auf etwa zwei Drittel."), done: (_, v) => v.fill > 0.55 && v.fill < 1.05, show: (s) => ({ iris: irisFor(s.objective) }) },
    ],
  },
  {
    id: "oil",
    name: tx("Use the oil lens", "Mit Öl arbeiten"),
    start: { ...no7, specimen: "sputum" },
    steps: [
      { at: "coarse", look: "side", text: tx("Raise the tube a few millimetres.", "Hebe den Tubus ein paar Millimeter."), done: (s) => s.coarse > 3, show: () => ({ coarse: 6 }) },
      { at: "oil", text: tx("Put a drop of oil on the cover glass.", "Gib einen Tropfen Öl auf das Deckglas."), done: (s) => s.oil, show: () => ({ oil: true }) },
      { at: "objective", text: tx("Turn to the 1/12 lens.", "Drehe das 1/12 ein."), done: (s) => s.objective === "1/12", show: () => ({ slot: 2, objective: "1/12" }) },
      { at: "coarse", look: "side", text: tx("From the side: lower the lens into the drop.", "Von der Seite: Linse in den Tropfen senken."), done: (s, v) => s.oil && v.gap < 0.9, show: above(0.35) },
      { at: "fine", text: tx("Find the red rods with the fine knob.", "Suche die roten Stäbchen mit dem Feintrieb."), done: (_, v) => sharp(v), show: focus, note: tx("Tubercle bacilli. In 1919 this was how doctors confirmed them.", "Tuberkelbakterien. So wiesen Ärzte sie 1919 nach.") },
      { at: "iris", look: "below", text: tx("Open the iris wide. This lens needs a full cone of light.", "Blende weit auf. Dieses Objektiv braucht den vollen Lichtkegel."), done: (_, v) => v.fill > 0.72, show: () => ({ iris: 0.9 }) },
      { at: "oil", look: "side", text: tx("Finished: raise the tube and wipe off the oil.", "Fertig: Tubus heben und Öl abwischen."), done: (s) => !s.oil && s.coarse > 2.5, show: () => ({ oil: false, coarse: 6 }) },
    ],
  },
  {
    id: "measure",
    name: tx("Measure a blood cell", "Eine Blutzelle messen"),
    start: { ...no7, specimen: "blood", eyepiece: "III" },
    steps: [
      { at: "scale", text: tx("Switch on the scale in the eyepiece.", "Schalte die Skala im Okular ein."), done: (s) => s.micrometer, show: () => ({ micrometer: true }) },
      { at: "image", text: tx("Drag a red cell under the scale. How many divisions wide?", "Zieh eine rote Zelle unter die Skala. Wie viele Teile breit?"), ask: { options: [tx("about 1", "etwa 1"), tx("about 3", "etwa 3"), tx("about 6", "etwa 6")], right: 1 } },
      { text: tx("The red pencil on your card says 2.65 µm per division. So the cell is…", "Der Rotstift auf deiner Karte sagt: 2,65 µm je Teil. Die Zelle misst also…"), ask: { options: [tx("0.9 µm", "0,9 µm"), tx("7 to 8 µm", "7 bis 8 µm"), tx("27 µm", "27 µm")], right: 1 }, note: tx("Correct for a human red cell.", "Richtig für ein menschliches rotes Blutkörperchen.") },
    ],
  },
  {
    id: "test",
    name: tx("Test the lens", "Das Objektiv prüfen"),
    start: { ...no7, specimen: "diatom", stageX: -142, stageY: -118, iris: 0.12 },
    steps: [
      { at: "closer", text: tx("Look closer. The shell seems smooth.", "Sieh näher hin. Die Schale wirkt glatt."), done: (s) => s.closer === 3, show: () => ({ closer: 3 }) },
      { at: "iris", look: "below", text: tx("Open the lower iris. Rows of dots appear.", "Öffne die untere Blende. Punktreihen erscheinen."), done: (_, v) => sharp(v) && periodVisibility(0.54, v.resolution) > 0.5, show: (s) => ({ ...focus(s), iris: irisFor("7") }) },
      { at: "oblique", text: tx("Shift the iris sideways. Slanting light shows them best.", "Verschiebe die Blende zur Seite. Schräges Licht zeigt sie am besten."), done: (s, v) => s.irisOffset > 0.3 && v.darkGround < 0.5, show: () => ({ irisOffset: 0.42 }), note: tx("The rows are 0.54 µm apart: the classic test of a good lens.", "0,54 µm Abstand: der klassische Test für ein gutes Objektiv.") },
    ],
  },
];
