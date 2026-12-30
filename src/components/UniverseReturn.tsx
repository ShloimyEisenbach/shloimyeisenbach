import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const KEY = 'se:from-universe'
/** Called by the Universe just before it flies to a destination. */
export const markFromUniverse = (back: string) => { try { sessionStorage.setItem(KEY, back) } catch { /* */ } }

/** After flying to a planet's page, a pill offers the way back to the Universe. */
export function UniverseReturn() {
  const loc = useLocation()
  const nav = useNavigate()
  const [back, setBack] = useState<string | null>(null)
  useEffect(() => {
    let b: string | null = null
    try { b = sessionStorage.getItem(KEY) } catch { /* */ }
    if (b && (loc.pathname === '/' || loc.pathname === '/universe')) { try { sessionStorage.removeItem(KEY) } catch { /* */ } b = null }
    setBack(b)
  }, [loc.pathname])
  const go = () => {
    try { sessionStorage.removeItem(KEY) } catch { /* */ }
    const [path, hash] = back!.split('#')
    nav(path || '/')
    if (hash) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }), 500)
  }
  return (
    <AnimatePresence>
      {back && (
        <div className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-40 lg:bottom-5 flex justify-center">
        <motion.button onClick={go} initial={{ opacity: 0, y: 30, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.6 }}
          className="glass pointer-events-auto flex h-12 items-center gap-2.5 rounded-full pl-3 pr-5 text-[14px] font-medium">
          <span aria-hidden className="relative grid h-7 w-7 place-items-center rounded-full bg-[var(--fg)] text-[var(--bg)]">
            <span className="absolute inset-0 animate-ping rounded-full bg-[var(--fg)] opacity-20" />←
          </span>
          Return to the universe
        </motion.button>
        </div>
      )}
    </AnimatePresence>
  )
}
