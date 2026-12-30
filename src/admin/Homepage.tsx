import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { enabledTools, PAGES } from '@/lib/catalog'
import { DEFAULT_HOME, EXTRA_SECTIONS, mergeHome, type Destination, type HomeConfig, type LayoutSection, type LinkButton, type MenuItem, type SectionKey } from '@/lib/home'
import { seedBundle } from '@/lib/seed'
import type { SiteSettings, ToolConfig } from '@/lib/types'
import { cn } from '@/lib/utils'
import { IconArrow, IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { MediaField } from './Media'
import { Field, SortableList, TagInput, Toggle, useToast } from './ui'

type Announcement = SiteSettings['announcement']
interface Draft { home: HomeConfig; announcement: Announcement }
interface Option { slug: string; title: string }

const DRAFT = 'se:admin-home-draft'
const SECTION: Record<SectionKey, string> = {
  hero: 'Hero', destinations: 'Three destinations', tools: 'Featured free tools', work: 'Projects & creative work', about: 'About', contact: 'Contact',
  intro: 'About statement (large)', projects: 'Stacking project cards', laptop: '3D laptop', toolbox: 'Animated toolbox', creative: 'Creative gallery', universe: 'Universe flight', timeline: 'Timeline', now: 'Right now', articles: 'Articles',
}
/** Every place a button or menu item can lead to. */
const PLACES = PAGES.map((p) => ({ path: p.path, title: p.title }))
const readDraft = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); return d?.home ? { home: mergeHome(d.home), announcement: d.announcement } : null } catch { return null } }

/** Admin → Homepage & menu. Everything is a private draft with a live preview until "Publish" is pressed. */
export function HomepageAdmin() {
  const toast = useToast()
  const [saved, setSaved] = useState<Draft | null>(null)
  const [d, setD] = useState<Draft | null>(null)
  const [options, setOptions] = useState<{ tools: Option[]; projects: Option[]; work: Option[] }>({ tools: [], projects: [], work: [] })
  const [saving, setSaving] = useState(false)
  const [found, setFound] = useState(false)

  useEffect(() => {
    db().from('site_settings').select('data').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) return toast(error.message, 'error')
      const s = { ...seedBundle.settings, ...((data?.data as object) || {}) } as SiteSettings
      const live = { home: mergeHome(s.home), announcement: s.announcement }, kept = readDraft()
      setSaved(live)
      setD(kept ?? live)
      setFound(!!kept && JSON.stringify(kept) !== JSON.stringify(live))
    })
    Promise.all([
      must(db().from('tool_configs').select('*')), must(db().from('projects').select('slug,title,status').order('sort_order')), must(db().from('content_items').select('slug,title,status').eq('type', 'creative').order('sort_order')),
    ]).then(([t, p, c]) => {
      const live = (x: { status: string }) => x.status !== 'draft'
      setOptions({ tools: enabledTools({ ...seedBundle, tools: t as ToolConfig[] }).map(({ slug, title }) => ({ slug, title })), projects: (p as (Option & { status: string })[]).filter(live), work: (c as (Option & { status: string })[]).filter(live) })
    }).catch((e) => toast(e.message, 'error'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!d && !!saved && JSON.stringify(d) !== JSON.stringify(saved)
  // The unpublished draft is kept on this device, so closing the page loses nothing
  useEffect(() => { if (!d || !saved) return; try { if (dirty) localStorage.setItem(DRAFT, JSON.stringify(d)); else localStorage.removeItem(DRAFT) } catch { /* */ } }, [d, saved, dirty])

  if (!d || !saved) return <p className="muted">Loading…</p>
  const h = d.home
  const set = (patch: Partial<HomeConfig>) => setD((x) => ({ ...x!, home: { ...x!.home, ...patch } }))
  const setHero = (patch: Partial<HomeConfig['hero']>) => set({ hero: { ...h.hero, ...patch } })
  const setDest = (key: string, patch: Partial<Destination>) => set({ destinations: h.destinations.map((x) => (x.key === key ? { ...x, ...patch } : x)) })
  const setSection = (key: string, patch: Partial<LayoutSection>) => set({ sections: h.sections.map((x) => (x.key === key ? { ...x, ...patch } : x)) })
  const setAnn = (patch: Partial<Announcement>) => setD((x) => ({ ...x!, announcement: { ...x!.announcement, ...patch } }))

  const publish = async () => {
    setSaving(true)
    try {
      // Read the latest settings first, so changes made on other admin pages are kept
      const row = await must(db().from('site_settings').select('data').eq('id', 1).maybeSingle())
      const latest = ((row as { data?: object } | null)?.data ?? seedBundle.settings) as object
      await must(db().from('site_settings').upsert({ id: 1, data: { ...latest, home: d.home, announcement: d.announcement } }))
      setSaved(d); setFound(false)
      toast('Published. It’s live within two minutes')
    } catch (e) { toast((e as Error).message, 'error') } finally { setSaving(false) }
  }
  const discard = () => { if (window.confirm('Discard your unpublished changes and go back to what’s live?')) { setD(saved); setFound(false) } }
  const restore = () => { if (window.confirm('Fill in the original homepage and menu? Nothing changes on the live site until you press Publish.')) setD({ ...d, home: DEFAULT_HOME }) }

  const main = h.sections.filter((s) => !(EXTRA_SECTIONS as readonly string[]).includes(s.key) || s.enabled), extra = h.sections.filter((s) => !main.includes(s))
  return (
    <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,.95fr)]">
      <div className="grid min-w-0 content-start gap-10">
        <div>
          <h1 className="text-3xl font-[640] tracking-[-0.04em]">Homepage & menu</h1>
          <p className="muted">Changes show in the preview only. Visitors see them when you press Publish.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className="btn btn-primary" onClick={publish} disabled={!dirty || saving}>{saving ? 'Publishing…' : dirty ? 'Publish' : 'Published'}</button>
            <button className="btn btn-ghost" onClick={discard} disabled={!dirty}>Discard changes</button>
            <button className="btn btn-ghost" onClick={restore}>Restore original</button>
          </div>
          {found && <p className="mt-3 text-sm" role="status">This is the draft you left here earlier. It isn’t published yet.</p>}
        </div>

        <Group title="Hero">
          <Toggle checked={h.hero.scene === 'mind'} onChange={(v) => setHero({ scene: v ? 'mind' : 'sculpture' })} label="Sticky-note story" />
          <p className="-mt-1 text-sm muted">The 3D mind that clears as people scroll. It shows the three destinations and About inside it, in a fixed order, while all three destinations are on. Off shows the silver S and separate sections.</p>
          <Field label="Headline"><input className="input" value={h.hero.headline} onChange={(e) => setHero({ headline: e.target.value })} /></Field>
          <Field label="Subtitle"><input className="input" value={h.hero.subtitle} onChange={(e) => setHero({ subtitle: e.target.value })} /></Field>
          <Field label="Description"><textarea className="input" rows={2} value={h.hero.description} onChange={(e) => setHero({ description: e.target.value })} /></Field>
          <ButtonFields label="Main button" value={h.hero.primary} onChange={(primary) => setHero({ primary })} />
          <ButtonFields label="Second button" value={h.hero.secondary} onChange={(secondary) => setHero({ secondary })} />
        </Group>

        <Group title="Announcement" hint="One line in the hero. Good for something new.">
          <Toggle checked={d.announcement.enabled} onChange={(enabled) => setAnn({ enabled })} label="Show the announcement" />
          <Field label="Text"><input className="input" value={d.announcement.text} onChange={(e) => setAnn({ text: e.target.value })} /></Field>
          <LinkField label="Opens" value={d.announcement.link} onChange={(link) => setAnn({ link })} />
        </Group>

        <Group title="Three destinations" hint="Drag to change the order. The picture shows a live preview of the real thing unless you choose your own.">
          <SortableList items={h.destinations.map((x) => ({ ...x, id: x.key }))} onReorder={(n) => set({ destinations: n.map(({ id: _id, ...x }) => x) })} render={(x) => (
            <Fold title={x.title || x.key} on={x.enabled} onToggle={(enabled) => setDest(x.key, { enabled })}>
              <Field label="Title"><input className="input" value={x.title} onChange={(e) => setDest(x.key, { title: e.target.value })} /></Field>
              <Field label="Text"><textarea className="input" rows={2} value={x.text} onChange={(e) => setDest(x.key, { text: e.target.value })} /></Field>
              <ButtonFields label="Button" value={{ label: x.button, url: x.url }} onChange={(b) => setDest(x.key, { button: b.label, url: b.url })} />
              <MediaField label="Your own picture (optional)" value={x.image} onChange={(image) => setDest(x.key, { image })} />
            </Fold>
          )} />
        </Group>

        <Group title="Homepage sections" hint="Drag to reorder, switch off to hide. Write {tools} anywhere to show the current number of tools.">
          <SortableList items={main.map((s) => ({ ...s, id: s.key }))} onReorder={(n) => set({ sections: [...n.map(({ id: _id, ...s }) => s), ...extra] })} render={(s) => (
            <Fold title={SECTION[s.key]} on={s.enabled} onToggle={(enabled) => setSection(s.key, { enabled })} plain={s.key === 'hero' || s.key === 'destinations'}>
              <Field label="Heading"><input className="input" value={s.title} onChange={(e) => setSection(s.key, { title: e.target.value })} /></Field>
              <Field label={s.key === 'about' ? 'Statement' : 'Text under it'} hint={s.key === 'about' ? 'Leave empty to use the about statement from Appearance & Motion.' : s.key === 'contact' ? 'Leave empty to use the collaboration note from Site settings.' : undefined}><textarea className="input" rows={2} value={s.subtitle} onChange={(e) => setSection(s.key, { subtitle: e.target.value })} /></Field>
            </Fold>
          )} />
          {extra.length > 0 && (
            <details>
              <summary className="cursor-pointer py-2 text-sm font-medium">Scenes from the earlier homepage ({extra.length})</summary>
              <p className="mb-3 text-sm muted">They’re kept and switched off, so the homepage stays short. Turn one on to add it, then drag it where you want.</p>
              <div className="grid gap-3">{extra.map((s) => <Toggle key={s.key} checked={false} onChange={() => { const rest = h.sections.filter((x) => x.key !== s.key), at = rest.findIndex((x) => x.key === 'contact'); set({ sections: [...rest.slice(0, at), { ...s, enabled: true }, ...rest.slice(at)] }) }} label={SECTION[s.key]} />)}</div>
            </details>
          )}
        </Group>

        <Group title="Featured on the homepage" hint="Pick what shows and in which order. With nothing picked, the site uses whatever is marked Featured.">
          <Picker label="Tools" value={h.featured_tools} options={options.tools} onChange={(featured_tools) => set({ featured_tools })} />
          <Picker label="Creative work (first two show large)" value={h.featured_work} options={options.work} onChange={(featured_work) => set({ featured_work })} />
          <Picker label="Projects (first two show)" value={h.featured_projects} options={options.projects} onChange={(featured_projects) => set({ featured_projects })} />
        </Group>

        <Group title="Main menu" hint="Phones show these large, behind the menu button.">
          <MenuEditor items={h.nav} onChange={(nav) => set({ nav })} />
        </Group>
        <Group title="More pages" hint="Shown in the footer and in the phone menu.">
          <MenuEditor items={h.footer} onChange={(footer) => set({ footer })} />
        </Group>

        <Group title="Search">
          <Field label="Question in the search box"><input className="input" value={h.search.placeholder} onChange={(e) => set({ search: { ...h.search, placeholder: e.target.value } })} /></Field>
          <Field label="Suggestions" hint="Shown before someone types. Press Enter after each one."><TagInput value={h.search.popular} onChange={(popular) => set({ search: { ...h.search, popular } })} /></Field>
          <div className="grid gap-3">
            <div><h3 className="text-sm font-medium">Extra search words</h3><p className="text-xs muted">Common words, Hebrew and Yiddish already work. Add your own, separated by commas, and choose where they lead.</p></div>
            {h.search.words.map((w, i) => {
              const change = (patch: Partial<typeof w>) => set({ search: { ...h.search, words: h.search.words.map((x, j) => (j === i ? { ...x, ...patch } : x)) } })
              return (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]">
                  <input className="input max-sm:col-span-2" dir="auto" placeholder="raffle, pick a name" aria-label="Words" value={w.words} onChange={(e) => change({ words: e.target.value })} />
                  <select className="input" aria-label="Leads to" value={w.path} onChange={(e) => change({ path: e.target.value })}>
                    <option value="">Choose…</option>
                    <optgroup label="Tools">{options.tools.map((t) => <option key={t.slug} value={'/tools/' + t.slug}>{t.title}</option>)}</optgroup>
                    <optgroup label="Pages">{PLACES.map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}</optgroup>
                  </select>
                  <button type="button" className="btn-icon self-center" aria-label="Remove words" onClick={() => set({ search: { ...h.search, words: h.search.words.filter((_, j) => j !== i) } })}><IconTrash /></button>
                </div>
              )
            })}
            <button type="button" className="btn btn-ghost btn-sm justify-self-start" onClick={() => set({ search: { ...h.search, words: [...h.search.words, { path: '', words: '' }] } })}>Add words</button>
          </div>
        </Group>
      </div>
      <div className="xl:sticky xl:top-6 xl:self-start"><Preview draft={d} /></div>
    </div>
  )
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="grid gap-4 border-t hairline pt-6"><div><h2 className="text-lg font-[620]">{title}</h2>{hint && <p className="text-sm muted">{hint}</p>}</div>{children}</section>
}

/** A row that opens to show its settings, with its on/off switch always in reach. */
function Fold({ title, on, onToggle, plain, children }: { title: string; on: boolean; onToggle: (v: boolean) => void; plain?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-xl bg-[var(--surface-2)]">
      <div className="flex min-h-12 items-center gap-3 px-4 py-2">
        {plain ? <span className="flex-1 font-medium">{title}</span> : <button type="button" className="flex min-h-10 flex-1 items-center gap-2 text-left font-medium" aria-expanded={open} onClick={() => setOpen((o) => !o)}><IconArrow className={cn('muted transition-transform', open && 'rotate-90')} />{title}</button>}
        <Toggle checked={on} onChange={onToggle} label="Show" />
      </div>
      {open && !plain && <div className="grid gap-4 border-t hairline p-4">{children}</div>}
    </div>
  )
}

const ok = (u: string) => !u || /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i.test(u)
function LinkField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <Field label={label} hint={ok(value) ? 'A page like /tools, or a full address starting with https://' : <b className="text-[var(--bad)]">Start with / for a page here, or https:// for another site.</b>}><input className="input" list="se-places" value={value} onChange={(e) => onChange(e.target.value.trim())} /><datalist id="se-places">{PLACES.map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}</datalist></Field>
}
function ButtonFields({ label, value, onChange }: { label: string; value: LinkButton; onChange: (v: LinkButton) => void }) {
  return <div className="grid items-start gap-3 sm:grid-cols-2"><Field label={label}><input className="input" value={value.label} onChange={(e) => onChange({ ...value, label: e.target.value })} /></Field><LinkField label={`${label} opens`} value={value.url} onChange={(url) => onChange({ ...value, url })} /></div>
}

function Picker({ label, value, options, onChange }: { label: string; value: string[]; options: Option[]; onChange: (v: string[]) => void }) {
  const left = options.filter((o) => !value.includes(o.slug))
  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-medium">{label}</h3>
      {value.length ? <SortableList items={value.map((id) => ({ id }))} onReorder={(n) => onChange(n.map((x) => x.id))} render={({ id }) => (
        <div className="flex min-h-11 items-center justify-between rounded-xl bg-[var(--surface-2)] pl-4 pr-1"><span dir="auto">{options.find((o) => o.slug === id)?.title ?? `${id} (not published)`}</span><button type="button" className="btn-icon" aria-label={`Remove ${id}`} onClick={() => onChange(value.filter((x) => x !== id))}><IconTrash /></button></div>
      )} /> : <p className="text-sm muted">Chosen automatically.</p>}
      <select className="input" value="" aria-label={`Add to ${label}`} onChange={(e) => e.target.value && onChange([...value, e.target.value])}><option value="">Add…</option>{left.map((o) => <option key={o.slug} value={o.slug}>{o.title}</option>)}</select>
    </div>
  )
}

function MenuEditor({ items, onChange }: { items: MenuItem[]; onChange: (v: MenuItem[]) => void }) {
  const rows = items.map((x, i) => ({ ...x, id: x.path || String(i) }))
  const change = (id: string, patch: Partial<MenuItem>) => onChange(rows.map(({ id: k, ...x }) => (k === id ? { ...x, ...patch } : x)))
  const left = PLACES.filter((p) => !items.some((i) => i.path === p.path))
  return (
    <div className="grid gap-2">
      <SortableList items={rows} onReorder={(n) => onChange(n.map(({ id: _id, ...x }) => x))} render={(n) => (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2">
          <input className="input !w-auto min-w-0 flex-[2] !bg-[var(--bg)]" aria-label={`Name of ${n.path}`} value={n.label} onChange={(e) => change(n.id, { label: e.target.value })} />
          <span className="w-20 truncate text-sm muted">{n.path}</span>
          <Toggle checked={n.enabled} onChange={(enabled) => change(n.id, { enabled })} label="Show" />
          <button type="button" className="btn-icon" aria-label={`Remove ${n.label}`} onClick={() => onChange(items.filter((x) => x.path !== n.path))}><IconTrash /></button>
        </div>
      )} />
      <select className="input" value="" aria-label="Add a page" onChange={(e) => { const p = PLACES.find((x) => x.path === e.target.value); if (p) onChange([...items, { label: p.title, path: p.path, enabled: true }]) }}><option value="">Add a page…</option>{left.map((p) => <option key={p.path} value={p.path}>{p.title}</option>)}</select>
    </div>
  )
}

/** The real homepage in a frame, at computer or phone size. The draft is sent to it; nothing is saved. */
function Preview({ draft }: { draft: Draft }) {
  const [phone, setPhone] = useState(false)
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null)
  const [w, setW] = useState(0)
  const size = phone ? { w: 390, h: 780 } : { w: 1280, h: 860 }
  const msg = useMemo(() => ({ type: 'se:preview-home', ...draft }), [draft])
  const last = useRef(msg); last.current = msg
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect() }, [])
  useEffect(() => { const t = setTimeout(() => frame.current?.contentWindow?.postMessage(msg, location.origin), 120); return () => clearTimeout(t) }, [msg])
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data?.type === 'se:preview-ready') frame.current?.contentWindow?.postMessage(last.current, location.origin) }
    addEventListener('message', on); return () => removeEventListener('message', on)
  }, [])
  const scale = w ? Math.min(1, w / size.w) : 0
  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-[620]">Preview</h2><div className="flex gap-2"><button type="button" className="chip" aria-pressed={!phone} onClick={() => setPhone(false)}>Computer</button><button type="button" className="chip" aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button></div></div>
      <div ref={box} className="overflow-hidden rounded-2xl ring-1 ring-[var(--line)]" style={{ height: size.h * scale }}>
        <iframe ref={frame} src="/" title="Homepage preview" className="origin-top-left border-0" style={{ width: size.w, height: size.h, transform: `scale(${scale})`, marginLeft: phone ? Math.max(0, (w - size.w * scale) / 2) : 0 }} />
      </div>
    </div>
  )
}
