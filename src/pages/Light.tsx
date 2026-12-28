import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMeta } from '@/lib/meta'
import { whatsappUrl } from '@/lib/share'
import { dataUrlToBlob, downloadBlob } from '@/lib/download'
import { logEvent } from '@/lib/analytics'
import type { LightWriter } from '@/light/engine'

const IDEAS = ['Shloimy', 'מזל טוב', 'Shalom', 'אהבה', 'Hello', 'שבת שלום']
const clean = (s: string) => s.replace(/[<>]/g, '').trim().slice(0, 18)

/** Write in light: type a word, watch it form out of thousands of particles, touch it, tap to burst it. */
export default function Light() {
  const [params, setParams] = useSearchParams()
  const first = clean(params.get('w') || '') || 'Shloimy'
  const [word, setWord] = useState(first)
  const [draft, setDraft] = useState(first)
  const [msg, setMsg] = useState('')
  const [failed, setFailed] = useState(false)
  const [hint, setHint] = useState(true)
  const canvas = useRef<HTMLCanvasElement>(null)
  const eng = useRef<LightWriter | null>(null)
  useMeta('Write in light', 'Type any word in Hebrew, Yiddish or English and watch it form out of thousands of particles of light. Touch it. Tap it.')

  useEffect(() => {
    let on = true
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const small = matchMedia('(max-width: 640px), (pointer: coarse)').matches
    import('@/light/engine').then(({ LightWriter }) => {
      if (!on || !canvas.current) return
      try {
        eng.current = new LightWriter(canvas.current, { count: small ? 12000 : 26000, reduced })
        eng.current.write(first)
      } catch { setFailed(true) }
    }).catch(() => setFailed(true))
    return () => { on = false; eng.current?.dispose(); eng.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const write = (w: string) => {
    const v = clean(w)
    if (!v) return
    setWord(v); setDraft(v); setHint(true)
    eng.current?.write(v)
    setParams(v === 'Shloimy' ? {} : { w: v }, { replace: true })
    logEvent('play', 'Write in light')
  }
  const link = () => `${location.origin}/light${word === 'Shloimy' ? '' : `?w=${encodeURIComponent(word)}`}`
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 1800) }

  // Pointer: push the light around; a quick tap bursts it
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  const pos = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }

  return (
    <div className="on-dark relative min-h-[100svh] overflow-hidden bg-[#050506] text-[#f5f5f7]">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,#1a1d24_0%,#050506_70%)]" />
      <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label={`The word ${word} written in particles of light`}
        onPointerDown={(e) => { const [x, y] = pos(e); down.current = { x, y, t: performance.now() }; eng.current?.setPointer(x, y); setHint(false) }}
        onPointerMove={(e) => { const [x, y] = pos(e); eng.current?.setPointer(x, y) }}
        onPointerUp={(e) => {
          const [x, y] = pos(e), d = down.current; down.current = null
          if (d && performance.now() - d.t < 260 && Math.hypot(x - d.x, y - d.y) < 12) eng.current?.burst()
          if (e.pointerType !== 'mouse') eng.current?.setPointer(null)
        }}
        onPointerLeave={() => eng.current?.setPointer(null)} />

      {failed && <div className="absolute inset-0 grid place-items-center p-6 text-center"><p className="max-w-sm text-white/70">This browser can’t draw the light. Try it in Chrome or Safari.</p></div>}

      <div className="pointer-events-none relative z-10 flex min-h-[100svh] flex-col justify-between px-5 pb-6 pt-28 sm:px-10 sm:pb-10">
        <div className="text-center">
          <h1 className="text-[13px] uppercase tracking-[0.32em] text-white/55">Write in light</h1>
          <p className={`mt-3 text-[14px] text-white/45 transition-opacity duration-700 ${hint ? 'opacity-100' : 'opacity-0'}`}>Touch the light · tap to burst it</p>
        </div>

        <div className="pointer-events-auto mx-auto w-full max-w-xl">
          <form className="flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] p-1.5 pl-5 backdrop-blur-md" onSubmit={(e) => { e.preventDefault(); write(draft) }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={18} dir="auto" aria-label="Your word" placeholder="Type a name or a word"
              className="min-w-0 flex-1 bg-transparent text-[17px] min-h-10 text-white outline-none placeholder:text-white/35" />
            <button className="h-10 shrink-0 rounded-full bg-white px-5 text-[15px] font-[600] text-black transition-transform active:scale-95">Write</button>
          </form>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {IDEAS.filter((w) => w !== word).slice(0, 5).map((w) => (
              <button key={w} dir="auto" onClick={() => write(w)} className="min-h-10 rounded-full border border-white/10 px-3.5 py-1.5 text-[13.5px] text-white/70 transition-colors hover:border-white/30 hover:text-white">{w}</button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-center gap-x-1 text-[13.5px] text-white/60">
            <button className="min-h-11 rounded-full px-3 hover:text-white" onClick={async () => { try { await navigator.clipboard.writeText(link()); flash('Link copied') } catch { flash(link()) } }}>Copy link</button>
            <a className="inline-flex min-h-11 items-center rounded-full px-3 hover:text-white" href={whatsappUrl(`${word} ✨ ${link()}`)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <button className="min-h-11 rounded-full px-3 hover:text-white" onClick={async () => { const img = eng.current?.snapshot(); if (img) downloadBlob(await dataUrlToBlob(img), `${word.replace(/[^\p{L}\p{N}]+/gu, '-') || 'light'}.png`) }}>Save picture</button>
          </div>
          <p role="status" className="mt-3 h-5 text-center text-[13px] text-white/70">{msg}</p>
        </div>
      </div>
    </div>
  )
}
