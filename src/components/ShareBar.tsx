import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { whatsappUrl } from '@/lib/share'
import { IconQr, IconShare, IconWhatsApp } from './Icons'
import { QrImage } from './Qr'
import { logEvent } from '@/lib/analytics'

/** Copy / native share, WhatsApp and QR for any URL (defaults to the current page). */
export function ShareBar({ title, url, compact }: { title: string; url?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(false)
  const link = url || (typeof location !== 'undefined' ? location.href.split('#')[0] : '')
  const share = async () => {
    logEvent('share', title)
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, url: link }); return } catch { /* */ } }
    await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800)
  }
  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <button className={compact ? 'btn-icon' : 'btn btn-ghost'} onClick={share} aria-label="Share link"><IconShare />{!compact && (copied ? 'Link copied' : 'Share')}</button>
      <a className="btn-icon" onClick={() => logEvent('share', `${title} (WhatsApp)`)} href={whatsappUrl(`${title} ${link}`)} target="_blank" rel="noopener noreferrer" aria-label="Share on WhatsApp"><IconWhatsApp /></a>
      <button className="btn-icon" onClick={() => setQr((q) => !q)} aria-expanded={qr} aria-label="Show QR code"><IconQr /></button>
      <AnimatePresence>
        {qr && (
          <motion.div className="glass absolute left-0 top-14 z-20 rounded-2xl p-4 shadow-2xl" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <QrImage text={link} size={180} className="rounded-lg" />
            <p className="mt-2 text-center text-xs muted">Scan to open</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
