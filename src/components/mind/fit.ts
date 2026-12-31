/** Where the crowded head stands on a phone: between the top menu and the first words. Shared by the 3D scene and its still picture. */
const TOP = 62
export const phoneFit = (width: number, words: number) => {
  const free = Math.max(200, words - 14), unit = Math.min(width / 5.1, (free - TOP) / 4.2)
  /** unit: pixels per unit of the scene. middle: how far down the scene's middle is, in pixels. */
  return { unit, middle: (TOP + free) / 2 + 0.7 * unit }
}
