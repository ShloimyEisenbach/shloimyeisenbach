import { useEffect, useState } from 'react'
import type { NavItem, SiteSettings, SocialLink } from '@/lib/types'
import { seedBundle } from '@/lib/seed'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { EtsyConnect } from './EtsyConnect'
import { EtsyEdits } from './EtsyEdits'
import { EtsyManagers } from './EtsyManagers'
import { MediaField } from './Media'
import { RichEditor } from './RichEditor'
import { validClarityId, validGaId } from '@/lib/thirdParty'
import { Field, SortableList, TagInput, Toggle, useToast } from './ui'

type S = SiteSettings & { media_quota_mb?: number }

export function SettingsAdmin() {
  const toast = useToast()
  const [s, setS] = useState<S | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    db().from('site_settings').select('data').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) return toast(error.message, 'error')
      setS({ ...seedBundle.settings, media_quota_mb: 800, ...((data?.data as object) || {}) })
    })
  }, [])
  if (!s) return <p className="muted">Loading…</p>
  const set = <K extends keyof S>(k: K, v: S[K]) => setS((x) => ({ ...x!, [k]: v }))
  const save = async () => {
    setSaving(true)
    try { await must(db().from('site_settings').upsert({ id: 1, data: s })); toast('Settings saved — live within two minutes') } catch (e) { toast((e as Error).message, 'error') } finally { setSaving(false) }
  }
  const socials = s.socials.map((x, i) => ({ ...x, id: String(i) }))
  const nav = s.nav.map((x) => ({ ...x, id: x.path }))
  const a = s.analytics ?? {}
  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="text-3xl font-[640] tracking-[-0.04em]">Site settings</h1><p className="muted">Your name, biography, links, navigation and colors.</p></div>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>
      <section className="grid gap-5 md:grid-cols-2">
        <Field label="Name"><input className="input" value={s.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Tagline"><input className="input" value={s.tagline} onChange={(e) => set('tagline', e.target.value)} /></Field>
        <Field label="Homepage introduction" className="md:col-span-2"><textarea className="input" rows={3} value={s.intro} onChange={(e) => set('intro', e.target.value)} /></Field>
        <Field label="Location"><input className="input" value={s.location} onChange={(e) => set('location', e.target.value)} /></Field>
        <Field label="Public email (optional)" hint="Shown on the contact section. Leave empty to only use the form."><input className="input" type="email" value={s.email_public} onChange={(e) => set('email_public', e.target.value)} /></Field>
        <Field label="Collaboration note" className="md:col-span-2"><input className="input" value={s.collaboration_note} onChange={(e) => set('collaboration_note', e.target.value)} /></Field>
      </section>
      <section><h2 className="mb-3 text-lg font-[620]">Biography</h2><RichEditor value={s.bio_html} onChange={(v) => set('bio_html', v)} /></section>
      <section className="grid gap-5 md:grid-cols-2">
        <MediaField label="Portrait" value={s.portrait_url} onChange={(v) => set('portrait_url', v)} />
        <Field label="Skills"><TagInput value={s.skills} onChange={(v) => set('skills', v)} /></Field>
        <Field label="Interests"><TagInput value={s.interests} onChange={(v) => set('interests', v)} /></Field>
        <Field label="Achievements"><TagInput value={s.achievements} onChange={(v) => set('achievements', v)} /></Field>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-[620]">Social links</h2><button className="btn btn-ghost btn-sm" onClick={() => set('socials', [...s.socials, { label: '', url: 'https://' }])}>Add link</button></div>
        <SortableList items={socials} onReorder={(n) => set('socials', n.map(({ id: _i, ...x }) => x as SocialLink))} render={(l) => (
          <div className="grid grid-cols-[1fr_auto] gap-2 sm:flex">
            <input className="input sm:!w-40" placeholder="Label" value={l.label} onChange={(e) => set('socials', s.socials.map((x, i) => (String(i) === l.id ? { ...x, label: e.target.value } : x)))} />
            <input className="input col-start-1 row-start-2 sm:col-auto sm:row-auto" placeholder="https:// or mailto:" value={l.url} onChange={(e) => set('socials', s.socials.map((x, i) => (String(i) === l.id ? { ...x, url: e.target.value } : x)))} />
            <button className="btn-icon shrink-0 self-center" onClick={() => set('socials', s.socials.filter((_, i) => String(i) !== l.id))} aria-label="Remove link"><IconTrash /></button>
          </div>
        )} />
      </section>
      <section>
        <h2 className="mb-1 text-lg font-[620]">Navigation</h2><p className="mb-3 text-sm muted">Drag to reorder the menu. Choose whether each item sits on the main bar or in the Explore menu (Universe and What’s new are always in Explore). Switch off items to hide them (the pages still work by link).</p>
        <SortableList items={nav} onReorder={(n) => set('nav', n.map(({ id: _i, ...x }) => x as NavItem))} render={(n) => (
          <div className="tile flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2">
            <input className="input !h-9 min-w-0 flex-1 sm:!w-44 sm:flex-none" value={n.label} onChange={(e) => set('nav', s.nav.map((x) => (x.path === n.path ? { ...x, label: e.target.value } : x)))} aria-label="Menu label" />
            <span className="order-3 basis-full text-xs muted sm:order-none sm:basis-auto sm:flex-1 sm:text-sm">{n.path}</span>
            <select className="input !h-9 !w-auto" value={n.group ?? (['/projects', '/studio', '/tools', '/contact'].includes(n.path) ? 'main' : 'explore')} onChange={(e) => set('nav', s.nav.map((x) => (x.path === n.path ? { ...x, group: e.target.value as 'main' | 'explore' } : x)))} aria-label="Where it shows">
              <option value="main">Main bar</option><option value="explore">Explore menu</option>
            </select>
            <Toggle checked={n.enabled} onChange={(v) => set('nav', s.nav.map((x) => (x.path === n.path ? { ...x, enabled: v } : x)))} label="Show" />
          </div>
        )} />
      </section>
      <section className="grid gap-5 md:grid-cols-2">
        <div className="tile grid gap-3 rounded-2xl p-5 md:col-span-2">
          <h2 className="text-lg font-[620]">Visitor accounts</h2>
          <Toggle checked={!!s.accounts_enabled} onChange={(v) => set('accounts_enabled', v)} label="Let visitors “Continue with Google” to save their work in the tools" />
          <p className="text-sm muted">Turn this on only after Google sign-in is set up in Supabase. Each person sees only their own saved items; you can’t see them either.</p>
        </div>
        <div className="tile grid gap-4 rounded-2xl p-5 md:col-span-2">
          <div>
            <h2 className="text-lg font-[620]">Analytics</h2>
            <p className="mt-1 text-sm muted">Both are free. Leave a box empty to switch that service off. They never run on your own devices once you’ve signed in here, on the admin or account pages, or for visitors who turned on Do Not Track. What visitors type or make in the tools, the contact form and their account is hidden from recordings. The Privacy page updates itself to say what’s on.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Microsoft Clarity project ID" hint={<>Session recordings, heatmaps, and where people get stuck (rage and dead clicks). At clarity.microsoft.com: New project → Settings → Setup, copy the project ID (letters and numbers, like “abc123xyz9”). {a.clarity_id && !validClarityId(a.clarity_id) && <b className="text-red-500">That doesn’t look like a Clarity ID.</b>}</>}>
              <input className="input font-mono" value={a.clarity_id ?? ''} placeholder="e.g. abc123xyz9" onChange={(e) => set('analytics', { ...a, clarity_id: e.target.value.trim() })} spellCheck={false} />
            </Field>
            <Field label="Google Analytics measurement ID" hint={<>Visitors, countries, traffic sources and top pages. At analytics.google.com: Admin → Data streams → your web stream, copy the Measurement ID (starts with “G-”). {a.ga_id && !validGaId(a.ga_id) && <b className="text-red-500">Measurement IDs start with “G-”.</b>}</>}>
              <input className="input font-mono" value={a.ga_id ?? ''} placeholder="G-XXXXXXXXXX" onChange={(e) => set('analytics', { ...a, ga_id: e.target.value.trim().toUpperCase() })} spellCheck={false} />
            </Field>
          </div>
          <p className="text-sm muted">Changes reach the live site within about 2 minutes of saving. Downloads, shares, video plays and link taps are sent to both as events, so you can filter recordings by them.</p>
        </div>
        <div className="tile grid gap-3 rounded-2xl p-5 md:col-span-2">
          <h2 className="text-lg font-[620]">Comments & reviews</h2>
          <Toggle checked={s.comments_enabled !== false} onChange={(v) => set('comments_enabled', v)} label="Comments on articles, projects and creative work" />
          <Toggle checked={s.reviews_enabled !== false} onChange={(v) => set('reviews_enabled', v)} label="Star reviews on tools" />
          <Toggle checked={!!s.comments_hold} onChange={(v) => set('comments_hold', v)} label="Hold new comments and reviews until I approve them" />
          <p className="text-sm muted">Only signed-in visitors can post. Manage everything under Comments.</p>
        </div>
        <div className="tile grid gap-4 rounded-2xl p-5 md:col-span-2">
          <h2 className="text-lg font-[620]">Announcement bar</h2>
          <Toggle checked={s.announcement.enabled} onChange={(v) => set('announcement', { ...s.announcement, enabled: v })} label="Show at the top of the homepage" />
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Text"><input className="input" value={s.announcement.text} onChange={(e) => set('announcement', { ...s.announcement, text: e.target.value })} /></Field>
            <Field label="Link"><input className="input" value={s.announcement.link} onChange={(e) => set('announcement', { ...s.announcement, link: e.target.value })} /></Field>
          </div>
        </div>
        <Field label="Accent color" hint="Used for highlights. Silver keeps the original look."><div className="flex gap-2"><input type="color" className="input !w-16 shrink-0" value={s.accent} onChange={(e) => set('accent', e.target.value)} /><input className="input" value={s.accent} onChange={(e) => set('accent', e.target.value)} /></div></Field>
        <Field label="Media storage limit (MB)" hint="Uploads are refused above this. The free plan includes 1024 MB."><input type="number" min={50} max={1000} className="input" value={s.media_quota_mb ?? 800} onChange={(e) => set('media_quota_mb', Math.min(1000, Math.max(50, Number(e.target.value))))} /></Field>
      </section>
      <EtsyConnect />
      <EtsyManagers />
      <EtsyEdits />
      <div><button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div>
    </div>
  )
}
