/**
 * Keeps looping decorations (silver shimmer, sweeping highlights, pulsing dots) from running while they
 * are off screen. A running CSS gradient animation makes the browser repaint every frame, even unseen.
 */
const SEL = '.liquid-metal, .chrome-sweep.loop, .scroll-cue, .animate-ping, .animate-pulse'

export function pauseOffscreenAnimations() {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined') return
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) (e.target as HTMLElement).toggleAttribute('data-anim-off', !e.isIntersecting)
  }, { rootMargin: '120px 0px' })
  const watch = (root: ParentNode) => {
    if (root instanceof Element && root.matches(SEL)) io.observe(root)
    root.querySelectorAll?.(SEL).forEach((el) => io.observe(el))
  }
  watch(document)
  new MutationObserver((list) => {
    for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1) watch(n as Element) })
  }).observe(document.body, { childList: true, subtree: true })
}
