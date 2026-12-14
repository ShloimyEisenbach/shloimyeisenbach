import { useEffect, useState } from 'react'
import type { SiteSettings } from '@/lib/types'
import { seedBundle } from '@/lib/seed'
import { IconTrash } from '@/components/Icons'
import { db, must } from './api'
import { Field, SortableList, Toggle, useToast } from './ui'

type LP = SiteSettings['links_page']
type CardS = SiteSettings['card']

/** Edits the /links (link-in-bio) and /card (digital business card) pages. */
export function LinksCard() {
  const toast = useToast()
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [lp, setLp] = useState<LP>(seedBundle.settings.links_page)
  const [card, setCard] = useState<CardS>(seedBundle.settings.card)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    db().from('site_settings').select('data').eq('id', 1).maybeSingle().then(({ data: d, error }) => {
      if (error) return toast(error.message, 'error')
      const all = (d?.data as Record<string, unknown>) || {}
      setData(all)
      setLp({ ...seedBundle.settings.links_page, ...(all.links_page as LP) })
      setCard({ ...seedBundle.settings.card, ...(all.card as CardS) })
    })
  }, [])
  if (!data) return <p className="muted">Loading…</p>
  const save = async () => {
    setSaving(true)
    try {
      // Merge into the latest settings so nothing edited elsewhere is overwritten
      const { data: fresh } = await db().from('site_settings').select('data').eq('id', 1).maybeSingle()
      await must(db().from('site_settings').upsert({ id: 1, data: { ...seedBundle.settings, ...((fresh?.data as object) || data), links_page: lp, card } }))
      toast('Saved — live within two minutes')
    } catch (e) { toast((e as Error).message, 'error') } finally { setSaving(false) }
  }
  const links = lp.links.map((l, i) => ({ ...l, id: String(i) }))
  const setLink = (i: number, p: Partial<LP['links'][number]>) => setLp({ ...lp, links: lp.links.map((l, k) => (k === i ? { ...l, ...p } : l)) })
  const C = (k: keyof CardS, label: string, type = 'text', hint?: string) => <Field label={label} hint={hint}><input type={type} className="input" value={String(card[k] ?? '')} onChange={(e) => setCard({ ...card, [k]: e.target.value })} /></Field>
  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="text-3xl font-[640] tracking-[-0.04em]">Links & card</h1><p className="muted">Your link-in-bio page and your digital business card.</p></div>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>

      <section className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-[620]">Link-in-bio page</h2>
          <a className="btn btn-ghost btn-sm" href="/links" target="_blank" rel="noreferrer">Open /links</a>
        </div>
        <p className="text-sm muted">Put <b>shloimyeisenbach.com/links</b> in your TikTok, Instagram or WhatsApp profile. Your photo comes from Site settings → Portrait.</p>
        <Toggle checked={lp.enabled} onChange={(v) => setLp({ ...lp, enabled: v })} label="Page is on" />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name shown"><input className="input" value={lp.title} onChange={(e) => setLp({ ...lp, title: e.target.value })} /></Field>
          <Field label="Short bio"><input className="input" value={lp.bio} onChange={(e) => setLp({ ...lp, bio: e.target.value })} maxLength={160} /></Field>
        </div>
        <div className="flex items-center justify-between"><span className="text-sm font-medium">Buttons (drag to reorder)</span><button className="btn btn-ghost btn-sm" onClick={() => setLp({ ...lp, links: [...lp.links, { label: '', url: 'https://' }] })}>Add button</button></div>
        <SortableList items={links} onReorder={(n) => setLp({ ...lp, links: n.map(({ id: _i, ...x }) => x) })} render={(l) => {
          const i = Number(l.id)
          return (
            <div className="tile grid gap-2 rounded-xl p-3 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-center">
              <input className="input !h-10" placeholder="Button text" value={l.label} onChange={(e) => setLink(i, { label: e.target.value })} aria-label="Button text" />
              <input className="input !h-10" placeholder="https://… or /tools" value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} aria-label="Link" />
              <Toggle checked={!!l.highlight} onChange={(v) => setLink(i, { highlight: v })} label="Highlight" />
              <button className="btn-icon justify-self-end" aria-label="Remove button" onClick={() => setLp({ ...lp, links: lp.links.filter((_, k) => k !== i) })}><IconTrash /></button>
            </div>
          )
        }} />
        <p className="text-xs muted">Your social links (Site settings → Social links) also appear as small buttons at the bottom.</p>
      </section>

      <section className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-[620]">Digital business card</h2>
          <a className="btn btn-ghost btn-sm" href="/card" target="_blank" rel="noreferrer">Open /card</a>
        </div>
        <p className="text-sm muted">Anyone with <b>shloimyeisenbach.com/card</b> can see these details, so only add what you’d print on a business card. Empty fields are hidden.</p>
        <Toggle checked={card.enabled} onChange={(v) => setCard({ ...card, enabled: v })} label="Page is on" />
        <div className="grid gap-4 md:grid-cols-2">
          {C('title', 'Job title')}{C('company', 'Company')}
          {C('phone', 'Phone', 'tel')}{C('whatsapp', 'WhatsApp number', 'tel', 'Leave empty to use the phone number. Include the country code, e.g. +1.')}
          {C('email', 'Email', 'email')}{C('website', 'Website', 'url')}
          {C('address', 'City or address')}
        </div>
      </section>
      <div><button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div>
    </div>
  )
}
