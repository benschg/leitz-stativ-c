/**
 * The part catalogue: labels, info panel, picking and exploded view.
 * Texts are bilingual and deliberately short.
 */
import { tx, type Text } from "./text";

export type PartId =
  | "eyepiece" | "drawTube" | "bodyTube" | "nosepiece" | "obj3" | "objMid" | "objOil"
  | "coarse" | "carriage" | "fineDrive" | "fineKnobs" | "limb" | "hinge" | "foot"
  | "slide" | "mechStage" | "stage" | "cylIris" | "condenser" | "irisCarrier" | "substage" | "mirror";

export type Source = "card" | "leitz10" | "cat07" | "cat10" | "cat23" | "photo" | "est";
export type PartGroup = "optics" | "focus" | "stage" | "light" | "stand";

export interface PartInfo {
  id: PartId;
  name: Text;
  what: Text;
  /** How to handle it. */
  use: Text;
  /** Observation about this particular instrument. */
  yours?: Text;
  sources: Source[];
  /** Displacement at full explosion, mm. */
  explode: [number, number, number];
  /** Label anchor in the assembled model, mm. */
  anchor: [number, number, number];
  /** Where to point when the left half is cut away, if elsewhere. Null: the part is gone. */
  cut?: [number, number, number] | null;
  /** Present on both sides, so the label may point at either. */
  paired?: boolean;
  /** Sits inside other parts and is only seen when those fade. */
  inside?: boolean;
  group: PartGroup;
}

export const GROUPS: { id: PartGroup; name: Text }[] = [
  { id: "optics", name: tx("Optics", "Optik") },
  { id: "focus", name: tx("Focusing", "Scharfstellen") },
  { id: "stage", name: tx("Stage", "Tisch") },
  { id: "light", name: tx("Light", "Licht") },
  { id: "stand", name: tx("Stand", "Stativ") },
];

export const PARTS: PartInfo[] = [
  {
    id: "eyepiece", group: "optics",
    name: tx("Eyepiece", "Okular"),
    what: tx("Magnifies the image formed inside the tube.", "Vergrößert das Bild, das im Tubus entsteht."),
    use: tx("Lifts straight out. Start with III (8×).", "Nach oben herausziehen. Mit III (8×) anfangen."),
    yours: tx("The card lists I, III and IV: 5×, 8× and 10×.", "Auf der Karte stehen I, III und IV: 5×, 8× und 10×."),
    sources: ["card", "leitz10", "cat23"], explode: [0, 188, 0], anchor: [0, 194, 0],
  },
  {
    id: "drawTube", group: "optics",
    name: tx("Drawtube", "Auszugsrohr"),
    what: tx("Sets the distance between objective and eyepiece. The lenses need 170 mm.", "Stellt den Abstand zwischen Objektiv und Okular ein. Die Linsen brauchen 170 mm."),
    use: tx("Pull it out until the scale reads 152. The nosepiece adds the other 18 mm.", "Herausziehen, bis die Skala 152 zeigt. Der Revolver liefert die übrigen 18 mm."),
    yours: tx("Pushed right in on your photos, about 16 mm short.", "Auf deinen Fotos ganz eingeschoben, es fehlen etwa 16 mm."),
    sources: ["card", "cat07", "leitz10", "photo"], explode: [0, 142, 0], anchor: [0, 176, 0],
  },
  {
    id: "bodyTube", group: "optics",
    name: tx("Body tube", "Tubus"),
    what: tx("Lacquered brass. The rack for the coarse focus is on its back.", "Lackiertes Messing. Hinten sitzt die Zahnstange für den Grobtrieb."),
    use: tx("Never lift by the tube. No alcohol: it dissolves the lacquer.", "Nie am Tubus anheben. Kein Alkohol: Er löst den Lack."),
    yours: tx("Engraved No 181824, the same number as on the card.", "Graviert mit No 181824, wie auf der Karte."),
    sources: ["leitz10", "photo"], explode: [0, 88, 0], anchor: [0, 124, -14.6],
  },
  {
    id: "nosepiece", group: "optics",
    name: tx("Revolving nosepiece", "Objektivrevolver"),
    what: tx("Swings one of three objectives into place.", "Schwenkt eines von drei Objektiven ein."),
    use: tx("Turn the disc until it clicks. Don't push on the objectives.", "An der Scheibe drehen, bis sie einrastet. Nicht an den Objektiven drücken."),
    sources: ["leitz10", "cat07", "photo"], explode: [0, 50, 0], anchor: [0, 65, -37], cut: [0, 67, -36],
  },
  {
    id: "obj3", group: "optics",
    name: tx("Objective No. 3", "Objektiv Nr. 3"),
    what: tx("The finder lens: 10×, with 5.5 mm of room above the slide.", "Das Suchobjektiv: 10×, mit 5,5 mm Abstand zum Präparat."),
    use: tx("Always start with this one.", "Immer hiermit anfangen."),
    yours: tx("In position on your photos.", "Auf deinen Fotos eingeschwenkt."),
    sources: ["card", "leitz10", "photo"], explode: [0, 24, 0], anchor: [0, 22, -8.5],
  },
  {
    id: "objMid", group: "optics",
    name: tx("High dry objective", "Starkes Trockenobjektiv"),
    what: tx("For detail without oil. No. 5 is 33×, No. 7 is 62×.", "Für Details ohne Öl. Nr. 5 hat 33×, Nr. 7 hat 62×."),
    use: tx("Focus with No. 3 first. Then swing this in and use only the fine knob.", "Erst mit Nr. 3 scharfstellen. Dann einschwenken und nur noch den Feintrieb nutzen."),
    yours: tx("I can't read its number on your photos. Look for 5 or 7. The card lists both, so one is off the stand.", "Die Nummer ist auf deinen Fotos nicht lesbar. Such nach 5 oder 7. Die Karte nennt beide, eines fehlt also am Gerät."),
    sources: ["card", "leitz10", "photo"], explode: [0, 50, 0], anchor: [23, 24, -43],
  },
  {
    id: "objOil", group: "optics",
    name: tx("1/12″ oil immersion", "Ölimmersion 1/12″"),
    what: tx("The strongest lens, 100×. It needs a drop of oil on the cover glass.", "Das stärkste Objektiv, 100×. Es braucht einen Tropfen Öl auf dem Deckglas."),
    use: tx("Only 0.17 mm of room. Wipe the lens after use.", "Nur 0,17 mm Abstand. Linse danach abwischen."),
    yours: tx("Probably added after 1919: it is chrome, and on the card in a different hand. There is residue on its ring.", "Wohl nach 1919 ergänzt: verchromt und auf der Karte in anderer Handschrift. Am Ring klebt ein Rest."),
    sources: ["card", "leitz10", "photo"], explode: [0, 50, 0], anchor: [-24, 24, -44], cut: null,
  },
  {
    id: "coarse", group: "focus", paired: true,
    name: tx("Coarse focus", "Grobtrieb"),
    what: tx("Rack and pinion for large movements.", "Zahnstange und Ritzel für große Wege."),
    use: tx("When lowering, watch the lens from the side.", "Beim Senken von der Seite auf die Linse schauen."),
    sources: ["cat07", "leitz10"], explode: [0, 30, 14], anchor: [-32, 117, 25], cut: [0, 117, 25.5],
  },
  {
    id: "carriage", group: "focus", paired: true,
    name: tx("Tube carriage", "Schlitten"),
    what: tx("The fine focus lifts this whole block with the tube.", "Der Feintrieb hebt diesen ganzen Block samt Tubus."),
    use: tx("The marks on its side show the fine travel left.", "Die Striche an der Seite zeigen den restlichen Feinweg."),
    sources: ["leitz10", "photo"], explode: [0, 30, 14], anchor: [-11, 82, 24], cut: [0, 96, 19],
  },
  {
    id: "fineDrive", group: "focus", inside: true,
    name: tx("Fine-focus drive", "Feintrieb"),
    what: tx("A worm turns a wheel with a heart-shaped cam, which moves the tube by up to 3 mm.", "Eine Schnecke dreht ein Rad mit Herzkurve. Sie bewegt den Tubus um bis zu 3 mm."),
    use: tx("It has no end stop: after 3 mm the direction reverses.", "Es gibt keinen Anschlag: Nach 3 mm kehrt sich die Richtung um."),
    yours: tx("If it is stiff, old grease is the usual cause. Don't force it.", "Geht er schwer, ist meist altes Fett schuld. Keine Gewalt."),
    sources: ["leitz10", "cat23"], explode: [0, 0, 44], anchor: [0, 82, 45],
  },
  {
    id: "fineKnobs", group: "focus", paired: true,
    name: tx("Fine-focus knobs", "Feintriebknöpfe"),
    what: tx("One turn moves the tube 0.2 mm, one drum division 0.002 mm.", "Eine Umdrehung bewegt den Tubus um 0,2 mm, ein Teilstrich um 0,002 mm."),
    use: tx("With strong lenses, focus only with these.", "Bei starken Objektiven nur hiermit scharfstellen."),
    sources: ["cat10", "cat23", "photo"], explode: [0, 0, 44], anchor: [37, 67, 45], cut: [0, 67, 45],
  },
  {
    id: "limb", group: "stand",
    name: tx("Limb", "Tubusträger"),
    what: tx("The curved arm that carries everything.", "Der gebogene Arm, der alles trägt."),
    use: tx("Carry it here, with your other hand under the foot.", "Hier tragen, die andere Hand unter dem Fuß."),
    sources: ["cat07", "leitz10"], explode: [0, 0, 78], anchor: [0, 20, 105],
  },
  {
    id: "hinge", group: "stand",
    name: tx("Tilt joint", "Gelenk"),
    what: tx("Tilts the upper part towards you. The lever locks it.", "Neigt das Oberteil zu dir. Der Hebel klemmt es fest."),
    use: tx("Keep it upright with oil or wet slides.", "Bei Öl oder nassen Präparaten senkrecht lassen."),
    sources: ["cat07", "leitz10", "photo"], explode: [0, -36, 78], anchor: [28, -24, 100], cut: [28, -24, 100],
  },
  {
    id: "foot", group: "stand", paired: true,
    name: tx("Foot and pillar", "Fuß und Säule"),
    what: tx("One iron casting on three points, so it never rocks.", "Ein Eisenguss auf drei Punkten, er wackelt nie."),
    use: tx("Open side to the light, limb to you.", "Offene Seite zum Licht, Tubusträger zu dir."),
    sources: ["cat07", "photo"], explode: [0, -88, 60], anchor: [48, -118, -30],
  },
  {
    id: "slide", group: "stage",
    name: tx("Slide and cover glass", "Präparat mit Deckglas"),
    what: tx("The specimen lies under a cover glass 0.17 mm thick.", "Das Objekt liegt unter einem 0,17 mm dicken Deckglas."),
    use: tx("Cover glass up, or strong lenses can't get close enough.", "Deckglas nach oben, sonst kommen starke Objektive nicht nah genug heran."),
    sources: ["leitz10"], explode: [0, 13, 0], anchor: [-22, 1.2, -6], cut: [0, 1, -20],
  },
  {
    id: "mechStage", group: "stage",
    name: tx("Mechanical stage", "Kreuztisch"),
    what: tx("Moves the slide in two directions.", "Verschiebt das Präparat in zwei Richtungen."),
    use: tx("The image moves the opposite way.", "Das Bild wandert in die Gegenrichtung."),
    yours: tx("Made by Reichert in Vienna, not Leitz. It is clamped on and comes off.", "Von Reichert in Wien, nicht von Leitz. Er ist angeklemmt und abnehmbar."),
    sources: ["photo", "cat07"], explode: [84, 8, 14], anchor: [55, 30, 38],
  },
  {
    id: "stage", group: "stage",
    name: tx("Revolving stage", "Drehtisch"),
    what: tx("Turns on its axis. Two screws centre it.", "Dreht sich um die eigene Achse. Zwei Schrauben zentrieren ihn."),
    use: tx("Turn it by the brass rim.", "Am Messingrand drehen."),
    sources: ["cat07", "leitz10", "photo"], explode: [0, 0, 0], anchor: [-52, -4, 4], cut: [0, -4, -50],
  },
  {
    id: "cylIris", group: "light",
    name: tx("Upper iris", "Obere Blende"),
    what: tx("Sits right under the slide, for low power without the condenser.", "Sitzt direkt unter dem Präparat, für schwache Objektive ohne Kondensor."),
    use: tx("Leave it open while the condenser is in.", "Mit Kondensor ganz offen lassen."),
    yours: tx("A second iris was part of the better outfit.", "Eine zweite Blende gehörte zur besseren Ausstattung."),
    sources: ["cat07", "leitz10", "photo"], explode: [0, -24, 0], anchor: [-20, -30, -38], cut: [0, -27, -19],
  },
  {
    id: "condenser", group: "light", inside: true,
    name: tx("Abbe condenser", "Abbe-Kondensor"),
    what: tx("Two lenses that focus the mirror's light on the specimen.", "Zwei Linsen, die das Spiegellicht im Präparat bündeln."),
    use: tx("Right up to the slide for strong lenses. It swings out for weak ones.", "Bei starken Objektiven bis knapp unter das Präparat. Für schwache ausschwenkbar."),
    sources: ["cat07", "leitz10", "cat23"], explode: [0, -50, 0], anchor: [14, -14, -12], cut: [0, -12, 0],
  },
  {
    id: "irisCarrier", group: "light",
    name: tx("Lower iris", "Untere Blende"),
    what: tx("Sets the contrast. The brass head shifts it sideways for slanting light.", "Regelt den Kontrast. Der Messingknopf verschiebt sie seitlich für schräges Licht."),
    use: tx("Use it for contrast, not brightness.", "Für Kontrast, nicht für Helligkeit."),
    sources: ["cat07", "leitz10", "photo"], explode: [0, -84, 0], anchor: [66, -46, -3], cut: [0, -47, -21],
  },
  {
    id: "substage", group: "light",
    name: tx("Condenser focus", "Kondensortrieb"),
    what: tx("Raises and lowers condenser, iris and mirror together.", "Hebt und senkt Kondensor, Blende und Spiegel gemeinsam."),
    use: tx("Up for strong lenses, a little lower for weak ones.", "Hoch bei starken, etwas tiefer bei schwachen Objektiven."),
    sources: ["cat07", "photo"], explode: [0, -44, 40], anchor: [-31, -70, 48], cut: [0, -70, 48],
  },
  {
    id: "mirror", group: "light",
    name: tx("Mirror", "Spiegel"),
    what: tx("Sends daylight or lamplight up into the condenser.", "Lenkt Tages- oder Lampenlicht nach oben in den Kondensor."),
    use: tx("Flat side with the condenser, hollow side without. Never aim it at the sun.", "Flache Seite mit Kondensor, hohle ohne. Nie auf die Sonne richten."),
    sources: ["leitz10"], explode: [0, -114, 0], anchor: [-14, -96, -20],
  },
];

/** What one touches or needs to know first. */
export const KEY_PARTS = new Set<PartId>(["eyepiece", "coarse", "fineKnobs", "nosepiece", "obj3", "limb", "mechStage", "irisCarrier", "mirror"]);

export const PART: Record<PartId, PartInfo> = Object.fromEntries(PARTS.map((p) => [p.id, p])) as Record<PartId, PartInfo>;

export const SOURCE_LABEL: Record<Source, Text> = {
  card: tx("your card, 1919", "deine Karte, 1919"),
  leitz10: tx("Leitz manual, 1910", "Leitz-Anleitung, 1910"),
  cat07: tx("Leitz catalogue, 1907", "Leitz-Katalog, 1907"),
  cat10: tx("Leitz catalogue, 1910", "Leitz-Katalog, 1910"),
  cat23: tx("Leitz catalogue, 1923", "Leitz-Katalog, 1923"),
  photo: tx("your photos", "deine Fotos"),
  est: tx("estimate", "Schätzung"),
};
