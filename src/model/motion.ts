/** How long shapes and the view take to get to a new place. */
export const GLIDE_MS = 240

/** Whether things may move on screen. Not in tests without a page, and not for people who asked for less motion. */
export const canAnimate = () =>
  typeof requestAnimationFrame === 'function' && typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fast at first, then slowing down into place. */
export const ease = (t: number) => 1 - (1 - t) ** 3
