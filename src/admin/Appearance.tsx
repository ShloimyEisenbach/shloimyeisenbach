import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_APPEARANCE, mergeAppearance, type Appearance, type PlanetDestination } from '@/lib/appearance'
import { PAGES } from '@/lib/catalog'
import { seedBundle } from '@/lib/seed'
import type { Project, SiteSettings, ToolConfig } from '@/lib/types'
import { cn } from '@/lib/utils'
import { TOOLS } from '@/tools/registry'
import { db, must } from './api'
import { MediaField } from './Media'
import { HomepageAdmin } from './Structure'
import { Field, Toggle, useToast } from './ui'

const PLANET_NAME: Record<string, string> = { mercury: 'Mercury', venus: 'Venus', earth: 'Earth', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', neptune: 'Neptune' }

/** Admin → Appearance & Motion: homepage layout, motion, colors, headlines, media and the Universe, with a live preview. */
export function AppearanceAdmin() {
  const toast = useToast()
  const [data, setData] = useState<SiteSettings | null>(null)
  const [a, setA] = useState<Appearance>(DEFAULT_APPEARANCE)
  const [accent, setAccent] = useState('#C9CCD1')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    db().from('site_settings').select('data').eq('id', 1).maybeSingle().then(({ data: row, error }) => {
      if (error) return toast(error.message, 'error')
      const s = { ...seedBundle.settings, ...((row?.data as object) || {}) } as SiteSettings
      setData(s); setA(mergeAppearance(s.appearance)); setAccent(s.accent || '#C9CCD1')
    })
  }, [])
  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => { setA((x) => ({ ...x, [k]: v })); setDirty(true) }
  const setPlanet = (planet: string, patch: Partial<PlanetDestination>) => set('universe', a.universe.map((p) => (p.planet === planet ? { ...p, ...patch } : p)))
  const save = async () => {
    if (!data) return
    setSaving(true)
    try {
      // re-read so changes made on other admin pages since this one opened are kept
      const { data: row } = await db().from('site_settings').select('data').eq('id', 1).maybeSingle()
      const latest = { ...((row?.data as object) || data) }
      await must(db().from('site_settings').upsert({ id: 1, data: { ...latest, appearance: a, accent } }))
      setDirty(false); toast('Saved — live within two minutes')
    } catch (e) { toast((e as Error).message, 'error') } finally { setSaving(false) }
  }
  const restore = () => { if (window.confirm('Restore the default appearance and motion settings? (Nothing is saved until you press Save.)')) { setA(DEFAULT_APPEARANCE); setAccent('#C9CCD1'); setDirty(true) } }

  if (!data) return <p className="muted">Loading…</p>
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="grid min-w-0 content-start gap-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">Appearance & Motion</h1><p className="muted">How the site moves and looks. The preview updates as you change things.</p></div>
          <div className="flex gap-2"><button className="btn btn-ghost" onClick={restore}>Restore defaults</button><button className="btn btn-primary" onClick={save} disabled={saving || !dirty}>{saving ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button></div>
        </div>

        <Card title="Motion">
          <Field label={`Animation intensity — ${a.intensity === 0 ? 'off (still)' : a.intensity < 50 ? 'calm' : a.intensity < 90 ? 'balanced' : 'full cinematic'}`} hint="0 turns off scroll scenes and ambient motion for everyone. Visitors who ask their device for reduced motion always get the still version.">
            <input type="range" min={0} max={100} step={5} value={a.intensity} onChange={(e) => set('intensity', Number(e.target.value))} />
          </Field>
          <Field label="Phones and tablets" hint="Full: phones get exactly the same animations as computers, including the 3D laptop and the 3D universe. Reduced: the same animations with gentler movement. Still: no motion on phones.">
            <div className="flex flex-wrap gap-2">{(['full', 'reduced', 'off'] as const).map((v) => <button key={v} className="chip capitalize" aria-pressed={a.mobile === v} onClick={() => set('mobile', v)}>{v === 'off' ? 'Still' : v}</button>)}</div>
          </Field>
        </Card>

        <Card title="Background effects">
          <Toggle checked={a.background_effects} onChange={(v) => set('background_effects', v)} label="Particles and scroll lighting" />
          <Toggle checked={a.cursor_light} onChange={(v) => set('cursor_light', v)} label="Soft light that follows the cursor" />
          <Field label={`Particle density — ${a.particle_density}%`}><input type="range" min={0} max={100} step={5} value={a.particle_density} disabled={!a.background_effects} onChange={(e) => set('particle_density', Number(e.target.value))} /></Field>
        </Card>

        <Card title="Colors">
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField label="Accent" hint="Highlights. Silver keeps the original look." value={accent} onChange={(v) => { setAccent(v); setDirty(true) }} />
            <ColorField label="Glow" hint="Lighting, glows and the cursor light." value={a.accent_2} onChange={(v) => set('accent_2', v)} />
          </div>
        </Card>

        <Card title="Headlines" hint="Your name and the hero tagline are edited in the section list below (the Hero row). The tagline appears one sentence at a time.">
          <Field label="About statement" hint="Lights up word by word. Leave empty to use the homepage introduction from Site settings."><textarea className="input" rows={2} value={a.about_statement} onChange={(e) => set('about_statement', e.target.value)} /></Field>
          <Field label="Footer headline" hint="One line per row."><textarea className="input" rows={2} value={a.footer_headline} onChange={(e) => set('footer_headline', e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Laptop showcase title"><input className="input" value={a.laptop_title} onChange={(e) => set('laptop_title', e.target.value)} /></Field>
            <Field label="Laptop showcase caption"><input className="input" value={a.laptop_caption} onChange={(e) => set('laptop_caption', e.target.value)} /></Field>
            <Field label="Universe title"><input className="input" value={a.universe_title} onChange={(e) => set('universe_title', e.target.value)} /></Field>
            <Field label="Universe subtitle"><input className="input" value={a.universe_subtitle} onChange={(e) => set('universe_subtitle', e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="3D laptop screen" hint="A screenshot of your software (16:10 works best). Without one, the laptop shows the first featured project’s screenshot, or your real toolbox.">
          <MediaField label="Screen image" value={a.laptop_screen} onChange={(v) => set('laptop_screen', v)} />
        </Card>

        <Card title="Universe destinations" hint="Where each planet takes visitors.">
          <div className="grid gap-2">
            {a.universe.map((p) => (
              <div key={p.planet} className="grid items-center gap-2 sm:grid-cols-[90px_1fr_1fr_auto]">
                <span className="font-medium">{PLANET_NAME[p.planet]}</span>
                <input className="input !h-9" value={p.label} onChange={(e) => setPlanet(p.planet, { label: e.target.value })} aria-label={`${PLANET_NAME[p.planet]} label`} />
                <select className="input !h-9" value={PAGES.some((x) => x.path === p.path) ? p.path : '__custom'} onChange={(e) => setPlanet(p.planet, { path: e.target.value === '__custom' ? p.path : e.target.value })} aria-label={`${PLANET_NAME[p.planet]} destination`}>
                  {PAGES.filter((x) => !['/links', '/card', '/universe'].includes(x.path)).map((x) => <option key={x.path} value={x.path}>{x.title} ({x.path})</option>)}
                  <option value="/new">What’s new (/new)</option>
                  {!PAGES.some((x) => x.path === p.path) && <option value="__custom">{p.path}</option>}
                </select>
                <Toggle checked={p.enabled} onChange={(v) => setPlanet(p.planet, { enabled: v })} label="Show" />
              </div>
            ))}
          </div>
        </Card>

        <FeaturedProjects />
        <FeaturedTools />

        <section>
          <h2 className="mb-1 text-lg font-[620]">Homepage sections</h2>
          <p className="mb-4 text-sm muted">Order, visibility and headings. This list saves on its own.</p>
          <div className="tile rounded-2xl p-4"><HomepageAdmin /></div>
        </section>
      </div>
      <Preview appearance={a} accent={accent} />
    </div>
  )
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="tile grid gap-4 rounded-2xl p-5">
      <div><h2 className="text-lg font-[620]">{title}</h2>{hint && <p className="mt-1 text-sm muted">{hint}</p>}</div>
      {children}
    </section>
  )
}

function ColorField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  return <Field label={label} hint={hint}><div className="flex gap-2"><input type="color" className="input !w-16 shrink-0" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#c9ccd1'} onChange={(e) => onChange(e.target.value)} /><input className="input" value={value} onChange={(e) => onChange(e.target.value)} /></div></Field>
}

/** The homepage in a frame; settings are sent to it as you edit (nothing is saved). */
function Preview({ appearance, accent }: { appearance: Appearance; accent: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop')
  const [path, setPath] = useState('/')
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'se:preview-appearance', appearance, accent }, location.origin)
  useEffect(() => { send() }, [appearance, accent])
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === 'se:preview-ready') send() }
    addEventListener('message', on); return () => removeEventListener('message', on)
  })
  return (
    <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-[620]">Live preview</h2>
        <div className="flex flex-wrap gap-2">
          <select className="input !h-9 !w-auto" value={path} onChange={(e) => setPath(e.target.value)} aria-label="Preview page">
            <option value="/">Homepage</option><option value="/universe">Universe</option><option value="/timeline">Timeline</option><option value="/projects">Projects</option>
          </select>
          {(['desktop', 'phone'] as const).map((d) => <button key={d} className="chip capitalize" aria-pressed={device === d} onClick={() => setDevice(d)}>{d}</button>)}
        </div>
      </div>
      <div className={cn('mx-auto overflow-hidden rounded-2xl ring-1 ring-[var(--line)]', device === 'phone' ? 'h-[720px] w-[375px]' : 'h-[72vh] w-full')}>
        <iframe ref={frame} key={path} src={path} title="Preview of the site" className="h-full w-full" onLoad={send} />
      </div>
      <p className="mt-2 text-xs muted">Scroll inside the preview to see the scroll scenes. Visitors keep seeing the saved version until you press Save.</p>
    </aside>
  )
}

function FeaturedProjects() {
  const toast = useToast()
  const [rows, setRows] = useState<Project[] | null>(null)
  useEffect(() => { must(db().from('projects').select('*').order('sort_order')).then((d) => setRows(d as Project[])).catch((e) => toast(e.message, 'error')) }, [])
  const patch = async (id: string, p: Partial<Project>) => {
    setRows((x) => x!.map((r) => (r.id === id ? { ...r, ...p } : r)))
    try { await must(db().from('projects').update(p).eq('id', id)); toast('Saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  return (
    <Card title="Projects on the homepage" hint="Featured projects become the stacking cards. Each card shows the screenshot in a device frame, or plays the demo video (MP4 or WebM, muted, only while on screen). Saved as you change them.">
      {!rows ? <p className="muted">Loading…</p> : !rows.length ? <p className="muted">No projects yet. <Link className="underline" to="/admin/projects/new">Add one</Link>.</p> : (
        <div className="grid gap-3">
          {rows.map((p) => (
            <div key={p.id} className="grid gap-3 rounded-xl border hairline p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link to={`/admin/projects/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.title}</Link>
                <Toggle checked={p.featured} onChange={(v) => patch(p.id, { featured: v })} label="Featured" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <MediaField label="Screenshot" value={p.cover_url} onChange={(v) => patch(p.id, { cover_url: v })} />
                <MediaField label="Demo video" accept="any" value={p.video_url} onChange={(v) => patch(p.id, { video_url: v })} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

function FeaturedTools() {
  const toast = useToast()
  const [cfg, setCfg] = useState<Map<string, ToolConfig> | null>(null)
  useEffect(() => { must(db().from('tool_configs').select('*')).then((d) => setCfg(new Map((d as ToolConfig[]).map((c) => [c.slug, c])))).catch((e) => toast(e.message, 'error')) }, [])
  const toggle = async (slug: string, featured: boolean) => {
    const i = TOOLS.findIndex((t) => t.slug === slug)
    const row: ToolConfig = { slug, enabled: true, title: null, description: null, instructions: null, category: null, daily_limit: null, sort_order: i, ...cfg!.get(slug), ...{ featured } }
    setCfg((m) => new Map(m!).set(slug, row))
    try { await must(db().from('tool_configs').upsert({ ...row, updated_at: new Date().toISOString() })); toast('Saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  const isFeatured = (slug: string) => cfg?.get(slug)?.featured ?? ['countdown', 'invitation', 'pdf-studio', 'shabbos'].includes(slug)
  return (
    <Card title="Featured tools" hint="Shown first in the homepage toolbox. More options under Toolbox. Saved as you change them.">
      {!cfg ? <p className="muted">Loading…</p> : (
        <div className="flex flex-wrap gap-2">
          {TOOLS.map((t) => <button key={t.slug} className="chip" aria-pressed={isFeatured(t.slug)} onClick={() => toggle(t.slug, !isFeatured(t.slug))}>{t.glyph}&nbsp; {cfg.get(t.slug)?.title || t.title}</button>)}
        </div>
      )}
    </Card>
  )
}
