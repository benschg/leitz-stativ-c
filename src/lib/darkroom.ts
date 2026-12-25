/** Lets the game take a picture through the eyepiece. Filled in by the eyepiece while it is on screen. */
export const darkroom = {
  /** Middle and half size in units of the field radius, y up. Returns a data URL. */
  take: null as null | ((x: number, y: number, half: number) => string),
};
