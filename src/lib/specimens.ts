import { tx, type Text } from "./text";

export type SpecimenId = "onion" | "blood" | "sputum" | "diatom" | "micrometer" | "pond";

export interface Specimen {
  id: SpecimenId;
  /** Index used by the shader. */
  index: number;
  name: Text;
  about: Text;
  /** Colour of the smear on the slide in the 3D model. */
  swatch: string;
  /** Depth of the second layer relative to the first, µm. */
  layerDepth: number;
  /** Period of the finest regular structure, µm, if any. */
  finePeriod?: number;
  /** Things in it move. */
  live?: boolean;
}

export const SPECIMENS: Record<SpecimenId, Specimen> = {
  onion: {
    id: "onion", index: 0, swatch: "#c9a24a", layerDepth: -16,
    name: tx("Onion skin", "Zwiebelhaut"),
    about: tx("One layer of cells, stained with iodine. Easy to make yourself.", "Eine Zellschicht, mit Jod gefärbt. Leicht selbst gemacht."),
  },
  blood: {
    id: "blood", index: 1, swatch: "#b5485f", layerDepth: 0.6,
    name: tx("Blood smear", "Blutausstrich"),
    about: tx("Red cells are 7 to 8 µm wide. The few purple ones are white cells.", "Rote Zellen sind 7 bis 8 µm groß. Die wenigen violetten sind weiße Blutkörperchen."),
  },
  sputum: {
    id: "sputum", index: 2, swatch: "#6f8fb0", layerDepth: 0.8,
    name: tx("Tubercle bacilli", "Tuberkelbakterien"),
    about: tx("Red rods, 2 to 4 µm long, on blue. A main reason to own an oil lens in 1919.", "Rote Stäbchen, 2 bis 4 µm lang, auf Blau. 1919 ein Hauptgrund für ein Ölobjektiv."),
  },
  diatom: {
    id: "diatom", index: 3, swatch: "#d9d4bd", layerDepth: 0.9, finePeriod: 0.54,
    name: tx("Diatom", "Kieselalge"),
    about: tx("Pleurosigma angulatum, the classic test of a microscope. Its dot rows are about 0.54 µm apart.", "Pleurosigma angulatum, der klassische Mikroskoptest. Die Punktreihen liegen etwa 0,54 µm auseinander."),
  },
  micrometer: {
    id: "micrometer", index: 4, swatch: "#8d9691", layerDepth: 0,
    name: tx("Stage micrometer", "Objektmikrometer"),
    about: tx("1 mm in 100 parts. Each gap is 10 µm.", "1 mm in 100 Teilen. Jeder Abstand ist 10 µm."),
  },
  pond: {
    id: "pond", index: 5, swatch: "#86a85c", layerDepth: 0, live: true,
    name: tx("Pond water", "Teichwasser"),
    about: tx("Alive. Drag along with whatever swims past.", "Lebendig. Zieh mit, was vorbeischwimmt."),
  },
};

export const SPECIMEN_ORDER: SpecimenId[] = ["onion", "blood", "sputum", "diatom", "pond", "micrometer"];
