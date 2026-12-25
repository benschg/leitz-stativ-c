import { STATIONS, type Station } from "./lightpath";
import type { CameraView } from "./store";
import { tx, type Text } from "./text";

/** The light path told in eight steps, each with a good place to look from (from the cut side). */
export const STOPS: Record<Station, { name: Text; text: Text; view: CameraView }> = {
  window: {
    name: tx("Window", "Fenster"),
    text: tx("Daylight falls in. Best from the north, never direct sun.", "Tageslicht fällt ein. Am besten von Norden, nie direkte Sonne."),
    view: { position: [-560, 60, -330], target: [0, -46, -104] },
  },
  mirror: {
    name: tx("Mirror", "Spiegel"),
    text: tx("Turns the light upwards into the instrument.", "Lenkt das Licht nach oben ins Gerät."),
    view: { position: [-235, -28, -160], target: [0, -76, -14] },
  },
  iris: {
    name: tx("Lower iris", "Untere Blende"),
    text: tx("Trims the light. Narrow gives contrast, wide gives detail.", "Beschneidet das Licht. Eng gibt Kontrast, weit gibt Details."),
    view: { position: [-195, -62, -96], target: [0, -40, 0] },
  },
  condenser: {
    name: tx("Condenser", "Kondensor"),
    text: tx("Two lenses gather the light to a point.", "Zwei Linsen sammeln das Licht in einem Punkt."),
    view: { position: [-146, 8, -66], target: [0, -12, 0] },
  },
  specimen: {
    name: tx("Slide", "Präparat"),
    text: tx("The light goes through and takes its picture along.", "Das Licht geht hindurch und nimmt sein Bild mit."),
    view: { position: [-108, 24, -46], target: [0, 5, 0] },
  },
  objective: {
    name: tx("Objective", "Objektiv"),
    text: tx("Catches the light again and bends it into an image.", "Fängt das Licht wieder ein und formt ein Bild daraus."),
    view: { position: [-158, 46, -72], target: [0, 21, 0] },
  },
  image: {
    name: tx("Image in the tube", "Bild im Tubus"),
    text: tx("It floats here, about ten times enlarged and upside down.", "Hier schwebt es, etwa zehnfach vergrößert und auf dem Kopf."),
    view: { position: [-172, 196, -80], target: [0, 171, 0] },
  },
  eyepiece: {
    name: tx("Eyepiece", "Okular"),
    text: tx("A magnifier for that image. Your eye goes where the light is narrowest.", "Eine Lupe für dieses Bild. Dein Auge gehört dorthin, wo das Licht am engsten ist."),
    view: { position: [-190, 226, -92], target: [0, 190, 0] },
  },
};

/** The whole way at once. */
export const LIGHT_VIEW: CameraView = { position: [-690, 100, -262], target: [0, 34, -22] };
export const stopAt = (i: number) => STOPS[STATIONS[i]];
