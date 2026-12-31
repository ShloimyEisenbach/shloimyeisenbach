import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useVisitor } from '@/lib/account'
import { cn } from '@/lib/utils'
import { useMeta } from '@/lib/meta'
import NotFound from '@/pages/NotFound'
import { useEdgeTone, withBrand } from './brand'
import { useSimcha } from './data'
import { Design } from './Design'
import { Editor } from './Editor'
import { exportDesign, type Format } from './export'
import { loadShare, ShareDesign, type Shared } from './share'
import { Steps, TemplateThumb } from './Thumb'
import { LANG_LABELS, type FontDef, type Template } from './types'

/** Editing and shared designs. Loaded only when someone opens one, so browsing the gallery stays light. */
export function SimchaEditor({ slug }: { slug: string }) {
  const { templates, fonts, categories, ready } = useSimcha()
  const { ready: authReady, user } = useVisitor()
  const [params, setParams] = useSearchParams()
  const from = params.get('from')
  const [copying, setCopying] = useState(!!from)
  const t = templates.find((x) => x.slug === slug)
  const draftKey = `simcha:draft:${slug}`
  useMeta(t ? `${t.title} · Simcha Studio` : 'Simcha Studio', 'Edit this invitation for free and download it as PNG, JPG or PDF, or share it with a link. Free account, no watermark.')

  // "Make my own copy" of a shared design: it becomes this person's starting point for the template
  useEffect(() => {
    if (!from || !user) return
    let on = true
    loadShare(from).then((s) => {
      if (!on) return
      if (s && s.template_slug === slug) { try { localStorage.setItem(draftKey, JSON.stringify({ layers: s.data.layers, background: s.data.background, at: Date.now() })) } catch { /* */ } }
      const p = new URLSearchParams(params); p.delete('from'); setParams(p, { replace: true })
      setCopying(false)
    })
    return () => { on = false }
  }, [from, user]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!t) return ready ? <NotFound /> : <div className="min-h-screen" />
  if (!authReady || (user && copying)) return <div className="grid min-h-screen place-items-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" /></div>
  if (!user) return <SignInToEdit t={t} fonts={fonts} all={templates} />
  const cat = categories.find((c) => c.id === t.category)
  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-10 pt-24 sm:px-5" data-clarity-mask="true">
      <Editor key={draftKey + String(copying)} template={t} fonts={fonts} categories={categories} draftKey={draftKey}
        share={(cur, renderPreview) => <ShareDesign t={cur} renderPreview={renderPreview} shareKey={`simcha:share:${slug}`} />}
        header={<>
          <Link to={`/simcha${cat ? `?c=${cat.id}` : ''}`} className="btn btn-ghost btn-sm" aria-label="Back to the designs">← <span className="hidden sm:inline">Designs</span></Link>
          <span dir="auto" className="min-w-0 truncate text-[14px] font-[600]">{t.title}</span>
          <Languages t={t} all={templates} />
        </>} />
    </div>
  )
}

/** The same design in the other languages. Each language keeps its own draft, so switching never loses what was typed. */
function Languages({ t, all }: { t: Template; all: Template[] }) {
  const same = t.design ? all.filter((x) => x.design === t.design) : []
  if (same.length < 2) return null
  return (
    <nav aria-label="Language of the design" className="flex shrink-0 rounded-full bg-[var(--surface-2)] p-1">
      {same.map((x) => <Link key={x.id} to={`/simcha/${x.slug}`} replace aria-current={x.id === t.id ? 'page' : undefined} lang={x.lang} className={cn('grid min-h-9 place-items-center rounded-full px-3 text-[14px]', x.id === t.id ? 'bg-[var(--fg)] font-[560] text-[var(--bg)]' : 'muted')}>{LANG_LABELS[x.lang]}</Link>)}
    </nav>
  )
}

/** Visitors who aren't signed in see the design and a free sign-in to start editing. */
function SignInToEdit({ t, fonts, all }: { t: Template; fonts: FontDef[]; all: Template[] }) {
  const back = location.pathname + location.search
  return (
    <div className="wrap grid items-center gap-10 pb-20 pt-24 md:grid-cols-[minmax(0,420px)_1fr] md:pt-36">
      <div className="mx-auto w-full max-w-[min(420px,62vw)] md:max-w-[420px] overflow-hidden rounded-[16px] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.5)] ring-1 ring-[var(--line)]"><TemplateThumb t={t} fonts={fonts} /></div>
      <div>
        <Steps at={2} back={`/simcha?c=${t.category}`} />
        <h1 className="h2 mt-3"><bdi>{t.title}</bdi></h1>
        <div className="mt-4 flex"><Languages t={t} all={all} /></div>
        <p className="lede mt-4 max-w-xl">To put in your own words, sign in with a free account. Then change the wording, fonts and colors, download it with no watermark, or share a link.</p>
        <p className="mt-3 max-w-xl muted">Your changes are kept on this device as you work, so you can close the page and come back.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="btn btn-primary" to={`/account?next=${encodeURIComponent(back)}`}>Sign in and personalize</Link>
          <Link className="btn btn-ghost" to={`/simcha?c=${t.category}`}>Other designs</Link>
        </div>
      </div>
    </div>
  )
}

/** A shared design: anyone with the link can view and download it, and make their own copy. */
export function SharedView({ id }: { id: string }) {
  const { templates, fonts, ready } = useSimcha()
  const [s, setS] = useState<Shared | null | undefined>(undefined)
  const nav = useNavigate()
  useEdgeTone(s?.data.background ?? '')
  useEffect(() => { let on = true; loadShare(id).then((x) => on && setS(x)); return () => { on = false } }, [id])
  const base = s ? templates.find((x) => x.slug === s.template_slug) : undefined
  const t: Template | null = s ? withBrand({ ...(base ?? { id: s.id, slug: s.template_slug, category: '', lang: 'en', published: true, sort: 0, source: 'db', preview: null }), title: s.title || base?.title || 'Simcha Studio', width: s.data.width, height: s.data.height, background: s.data.background, layers: s.data.layers } as Template) : null
  useMeta(t ? `${t.title} · Simcha Studio` : 'Simcha Studio', 'A design made with Simcha Studio on shloimyeisenbach.com.')

  // Fit the design on screen
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect() }, [t !== null])
  const full = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState<Format | null>(null)
  const download = async (f: Format) => {
    if (!t) return
    setBusy(f)
    try { await new Promise((r) => setTimeout(r, 60)); await exportDesign(full.current!, t, f, 2, t.slug || 'simcha') }
    catch (e) { alert(`Sorry, the download didn’t work: ${(e as Error).message}`) } finally { setBusy(null) }
  }

  if (s === null) return <NotFound />
  if (!t || !ready) return <div className="grid min-h-screen place-items-center"><span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent opacity-50" /></div>
  const maxH = typeof window === 'undefined' ? 800 : window.innerHeight * 0.78
  const scale = w ? Math.min(w / t.width, maxH / t.height) : 0
  return (
    <div className="wrap grid gap-10 pb-20 pt-28 md:grid-cols-[minmax(0,1fr)_340px] md:items-start md:pt-32" data-clarity-mask="true">
      <div ref={box} className="flex justify-center">
        {scale > 0 && <div className="overflow-hidden rounded-[10px] shadow-[0_30px_70px_-25px_rgb(0_0_0/0.55)] ring-1 ring-[var(--line)]"><Design t={t} fonts={fonts} scale={scale} /></div>}
      </div>
      <aside className="md:sticky md:top-28">
        <p className="text-[13px] muted">Shared from Simcha Studio</p>
        <h1 dir="auto" className="mt-2 text-[clamp(1.6rem,3vw,2.2rem)] font-[640] leading-tight tracking-[-0.02em]">{t.title}</h1>
        <div className="mt-6 grid gap-2">
          {([['png', 'Download PNG'], ['jpg', 'Download JPG'], ['pdf', 'Download PDF for printing']] as const).map(([f, l], i) => (
            <button key={f} className={i === 0 ? 'btn btn-primary' : 'btn btn-ghost'} disabled={!!busy} onClick={() => download(f)}>{busy === f ? 'Preparing…' : l}</button>
          ))}
        </div>
        {base && <button className="btn btn-ghost mt-6 w-full" onClick={() => nav(`/simcha/${base.slug}?from=${s!.id}`)}>Make my own copy</button>}
        <Link to="/simcha" className="mt-3 block text-center text-[14px] underline muted">Design your own invitation, free</Link>
      </aside>
      {busy && createPortal(<div aria-hidden style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }}><Design ref={full} t={t} fonts={fonts} /></div>, document.body)}
    </div>
  )
}
