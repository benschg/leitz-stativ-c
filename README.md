# Leitz Stativ C, No. 181824

A 3D model, an explainer and a simulator for one particular microscope: Ernst Leitz, Wetzlar, with a card dated 24 September 1919. English and German, in the look of 1919 or of today.

**Live:** https://leitz-stativ-c.vercel.app

## Run

```sh
npm install
npm run dev        # http://localhost:3000, and http://<this computer>:3000 for the network
npm run dev:local  # this computer only
npm test           # optics, light path, lessons, pond, game rules, joystick
npm run typecheck
npm run build && npm start
```

Node 20.9 or newer. No server, database or keys: everything runs in the browser.

## Pages

| Route | What | Starts in |
| --- | --- | --- |
| `/` | 3D model: whole, apart, cutaway, light, photos; `?view=light` or `?part=mirror` opens one | `src/components/ModelView.tsx` |
| `/how-it-works` | How lenses, light and focus work | `src/components/how/` |
| `/simulator` | Seven lessons and free practice; `?lesson=oil` opens one | `src/components/sim/Simulator.tsx` |
| `/simulator?play=1` | The game: hunt in a water drop | `src/components/sim/Play.tsx` |
| `/use-it` | Guide for the real instrument | `src/components/text/UseIt.tsx` |
| `/maker` | Ernst Leitz | `src/components/text/Maker.tsx` |
| `/sources` | What is known, worked out or guessed | `src/components/text/Sources.tsx` |

## Where to change things

| To change | Go to |
| --- | --- |
| Measurements and lens data | `src/lib/specs.ts`; every number says where it comes from |
| What you see at the eyepiece | `src/lib/optics.ts` works it out, `src/components/sim/shaders.ts` draws it |
| Lessons | `src/lib/lessons.ts`; a step is a text, a control and a condition |
| Slides | `src/lib/specimens.ts`, drawn in `shaders.ts` |
| Pond creatures | behaviour in `src/lib/pond.ts`, drawing in `src/components/sim/pondShaders.ts` |
| Game rules (time, ring, points) | `RULES` in `src/lib/hunt.ts`, points in `pond.ts` |
| Mouse, joystick, keys, touch | `src/lib/hands.ts` |
| Hints and "Show me" during a lesson | `src/components/sim/Coach.tsx`, `src/lib/assist.ts` |
| Parts of the model | `src/components/model/`; names and texts in `src/lib/parts.ts` |
| Brass, nickel, enamel, wear | `src/components/model/materials.ts` |
| Light path | worked out in `src/lib/lightpath.ts`, drawn in `src/components/studio/beam.ts`; its eight stops in `src/lib/stations.ts` |
| Colours and type | variables in `src/app/globals.css`, the 1919 set under `[data-era="1919"]` |
| Colour, photograph, engraving | `src/components/studio/develop.ts` |

**Texts** stand where they are used, always as a pair: `tx("Focus", "Schärfe")`.

**Model units** are millimetres. The origin is where the optical axis meets the stage; x points to the observer's right, y up, z towards the observer.

**How the model is lit.** `src/components/studio/film.ts` takes the picture; its header lists the steps. The daylight comes through the window in `room.ts`, which is also what the metal mirrors. At rest it averages 64 shots into one smooth picture.

**The 3D view draws only when something changes.** It wakes for every change in the store. If you animate something outside the store, call `invalidate()`.

**The graphics driver builds its programs in the background**, before the first picture and in the first pause after it. If a new material or look stutters the first time it is shown, add it to `lookAhead` in `film.ts`.

## In the browser console (development only)

```js
scope.setState({ explode: 1 })   // any state of the instrument
scope.getState().goTo({ position: [640, 210, -400], target: [0, 27, 20] })
hunt().left = 5                  // seconds left in the game
pond.creatures
```

## Good to know

- **Every push to `main` goes live** on Vercel.
- **Phone photos hold GPS coordinates.** Those in `public/photos/` have been stripped of them. Do the same with new ones. Zip files stay out of the repository.
- Some browsers allow joysticks only on `localhost` or over https. The game says so when that is the case.
- What the numbers rest on: [docs/RESEARCH.md](docs/RESEARCH.md).
