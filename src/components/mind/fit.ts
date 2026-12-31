/** Where the whole head stands on a phone: between the top menu and the words, touching neither. Shared by the 3D scene and its still picture. */
const TOP = 60, GAP = 26
export const phoneFit = (width: number, words: number) => {
  const free = Math.max(220, words - GAP), unit = Math.min(width / 5.1, (free - TOP) / 5.95)
  /** unit: pixels per unit of the scene. middle: how far down the scene's middle is, in pixels. */
  return { unit, middle: (TOP + free) / 2 - 0.24 * unit }
}
