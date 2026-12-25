# Research notes

What is known about Leitz Stativ C No. 181824, how the model was measured, and what is still a guess. The tags in `src/lib/specs.ts` (`card`, `leitz10`, `cat07`, `cat23`, `photo`, `est`) refer to the sources at the end.

## The instrument

- **Maker and model:** Ernst Leitz, Wetzlar. Stativ C, introduced in 1905 and widely used for routine clinical work [museum 1909]. The 1923 catalogue calls Model C a "medium-sized research microscope for advanced laboratory investigations".
- **Date:** the card in the case is dated 24 September 1919 and was issued by the Berlin branch, Luisenstraße 45. The number fits: 150563 is dated 1912, 179569 is dated 1917 and 238321 about 1925. The Leica archive in Wetzlar can confirm the date of manufacture.
- **Price of the model in 1910:** 210 to 225 marks.
- **Not from Leitz:** the mechanical stage is by Reichert, Vienna.
- **Probably later:** the oil lens. Its marking "A=1,30 100:1" is of a newer style than the card.

## The card

"Vergrößerungen bei 170 mm Tubuslänge und 250 mm Bildweite. (Wenn das Mikroskop mit Revolver versehen ist, wird der Tubusauszug auf Strichmarke 152 gestellt.)"

| Objective | Eyepiece I | III | IV | Red pencil, under III |
| --- | --- | --- | --- | --- |
| 3 | 51 | 82 | 103 | 15.41 µ |
| 5 | 167 | 267 | 333 | 4.82 µ |
| 7 | 312 | 500 | 625 | 2.65 µ |
| 1/12 oil | about 500 | 800 | 1000 | 1.6 µ |

The red figures are an earlier owner's calibration: micrometres per division of an eyepiece micrometer.

Why 152: the nosepiece adds 18 mm, and 152 + 18 = 170 mm, the tube length the lenses are made for. In the photos the drawtube is pushed fully in, at about 136 (± 4).

## Lenses

From the Leitz manual of 1910:

| | Focal length | Aperture | Working distance | Field, eyepiece 0 |
| --- | --- | --- | --- | --- |
| 3 | 16.2 mm | 0.30 | 5.5 mm | 2.1 mm |
| 5 | 5.4 mm | 0.77 | 0.76 mm | 0.70 mm |
| 7 | 3.2 mm | 0.85 | 0.29 mm | 0.35 mm |
| 1/12 oil | 1.8 mm | 1.30 | 0.17 mm | 0.24 mm |

- Eyepiece III shows 78.5 % of the field of eyepiece 0. The values for I and IV are interpolated.
- Condenser: aperture 1.20 [1923]. The light meets about 2 mm above its top lens [1907].
- Mirror: plane with the condenser, concave (aperture 0.34) without it [1910].
- Iris: at most half open with dry lenses, fully open with oil [1910].

The simulator works out magnification, field, resolution, depth and brightness from these. `src/lib/optics.test.ts` checks that every magnification on the card comes out within 1.5 %.

## Mechanics

- Fine focus: an endless heart-shaped cam that raises and lowers the tube by 3 mm, driven through a worm wheel with 60 teeth [1910, Fig. 17]. One division of the drum is 0.002 mm, one turn 0.2 mm.
- Coarse travel per turn, 22 mm: estimated from the size of the pinion in a drawing.

## How the shape was measured

1. The positions of three cameras were worked out from edges visible in the photos. Remaining error: 4.9 pixels (RMS) at 1200 × 1600.
2. Size was fixed with parts of known dimension.
3. The foot was fitted to 304 edge points: 0.72 mm RMS, 95 % within 1.3 mm.
4. The model can be laid over the photos on the start page ("Your photos").

The inner parts follow Leitz's published sections. This instrument was not opened for the model.

## Still a guess

- The middle lens: No. 5 or No. 7. Its engraving cannot be read in the photos. The simulator offers both.
- Underside of the foot, field of eyepieces I and IV, coarse travel per turn.
- Pond life: sizes are typical for each kind. Fast swimmers are slowed to a quarter or less, so that a hand can follow.

## Ernst Leitz (1843 to 1920)

Born 26 April 1843 in Sulzburg, Baden, a teacher's son. Trained as a mechanic with Oechsle in Pforzheim, then worked for Hipp in Neuchâtel, where he saw series production. Joined Kellner's Optical Institute in Wetzlar in 1864, became a partner in 1865 and owner in 1869. Support fund 1885, pension fund 1899, eight-hour day 1906, honorary doctorate from Marburg 1910. Microscope No. 100,000 went to Robert Koch in 1907. Died 10 July 1920; his son Ernst Leitz II took over. The portrait dates from about 1910 and is in the public domain. It is only cropped and toned.

## Sources

- [museum 1909] Museum optischer Instrumente, No. 117298: https://musoptin.com/item/labormikroskop-ernst-leitz-117298-1909/
- Museum optischer Instrumente, No. 179569 (1917): https://musoptin.com/item/mikroskop-fuer-gehirnschnitte-ernst-leitz-179569-1917/
- Museum optischer Instrumente, No. 150563 (1912): https://www.museum-optischer-instrumente.de/leitz_150563.html
- `leitz10` E. Leitz, The Microscope and some hints on how to use it, 1910: https://archive.org/details/b28058896. From it: [Fig. 1, the stand](leitz-1910-fig1.jpg), [Fig. 2, its section](leitz-1910-fig2.jpg), [Fig. 17, the fine focus](leitz-1910-fig17.jpg)
- `cat07` E. Leitz, Microscopes, 1907: https://archive.org/details/b28058690
- `cat23` E. Leitz, Microscopes, 1923: https://archive.org/details/leitz-microscopes-1923
- Science History Institute, Type C No. 255384: https://digital.sciencehistory.org/works/39deev7
- Micscape, The Leitz Stativ A: http://www.microscopy-uk.org.uk/mag/artapr08/iw-leitzstativa.html
- Neue Deutsche Biographie, Ernst Leitz: https://www.deutsche-biographie.de/sfz50112.html
- Wikipedia, Ernst Leitz I: https://de.wikipedia.org/wiki/Ernst_Leitz_I
- Wikipedia, Ernst Leitz GmbH: https://en.wikipedia.org/wiki/Ernst_Leitz_GmbH
- Wikimedia Commons, portrait: https://commons.wikimedia.org/wiki/File:Ernst_Leitz_circa_1910.jpg
