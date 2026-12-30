import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { buildCatalog } from '@/lib/catalog'
import { useSite } from '@/lib/site'
import { randInt } from '@/lib/utils'
import { IconShuffle } from './Icons'

/** Sends the visitor to a random thing I made, then says what it is. */
export function DiscoveryButton({ variant = 'icon' }: { variant?: 'icon' | 'button' }) {
  const { bundle } = useSite()
  const nav = useNavigate()
  const [toast, setToast] = useState<string | null>(null)
  const discover = () => {
    const pool = buildCatalog(bundle).filter((c) => c.group !== 'Pages' && c.path !== location.pathname)
    if (!pool.length) return
    const pick = pool[randInt(pool.length)]
    nav(pick.path)
    setToast(`${pick.group === 'Tools' ? 'A free tool' : pick.group === 'Projects' ? 'A project' : 'From the ' + pick.group.toLowerCase()}: ${pick.title}`)
    setTimeout(() => setToast(null), 3200)
  }
  return (
    <>
      {variant === 'icon'
        ? <button className="btn-icon" onClick={discover} aria-label="Discover something at random" title="Discover something"><IconShuffle /></button>
        : <button className="btn btn-ghost" onClick={discover}><IconShuffle /> Surprise me</button>}
      <AnimatePresence>
        {toast && (
          <motion.div role="status" className="glass fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 z-[90] w-max max-w-[92vw] -translate-x-1/2 rounded-full px-5 py-3 text-sm font-medium shadow-xl"
            initial={{ opacity: 0, y: 20, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: 10, x: '-50%' }}>{toast}</motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
