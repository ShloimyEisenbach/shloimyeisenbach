import { useEffect, useState } from 'react'
import { TOOLS, CATEGORY_LABELS, type ToolCategory } from '@/tools/registry'
import type { ToolConfig, ToolTemplate } from '@/lib/types'
import { IconTrash } from '@/components/Icons'
import { TEMPLATE_TOOLS } from '@/tools/templates'
import { db, must } from './api'
import { Field, Modal, SortableList, Toggle, confirmDelete, useToast } from './ui'

type Row = ToolConfig & { id: string }

export function ToolsAdmin() {
  const toast = useToast()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [edit, setEdit] = useState<Row | null>(null)
  const [templates, setTemplates] = useState<ToolTemplate[]>([])
  const [tpl, setTpl] = useState<(ToolTemplate & { json: string }) | null>(null)
  useEffect(() => {
    Promise.all([must(db().from('tool_configs').select('*')), must(db().from('tool_templates').select('*').order('sort_order'))]).then(([cfg, t]) => {
      const map = new Map((cfg as ToolConfig[]).map((c) => [c.slug, c]))
      setRows(TOOLS.map((t, i) => ({ id: t.slug, slug: t.slug, enabled: true, featured: false, title: null, description: null, instructions: null, category: null, daily_limit: null, sort_order: i, ...map.get(t.slug) })).sort((a, b) => a.sort_order - b.sort_order))
      setTemplates(t as ToolTemplate[])
    }).catch((e) => toast(e.message, 'error'))
  }, [])
  const upsert = async (r: Row[]) => { await must(db().from('tool_configs').upsert(r.map(({ id: _i, ...x }) => ({ ...x, updated_at: new Date().toISOString() })))) }
  const patch = async (slug: string, p: Partial<Row>) => {
    const next = rows!.map((r) => (r.slug === slug ? { ...r, ...p } : r)); setRows(next)
    try { await upsert(next.filter((r) => r.slug === slug)); toast('Saved') } catch (e) { toast((e as Error).message, 'error') }
  }
  const reorder = async (next: Row[]) => { const n = next.map((r, i) => ({ ...r, sort_order: i })); setRows(n); try { await upsert(n); toast('Order saved') } catch (e) { toast((e as Error).message, 'error') } }
  const saveTpl = async () => {
    if (!tpl) return
    let config: Record<string, unknown>
    try { config = JSON.parse(tpl.json) } catch { return toast('The template settings aren’t valid JSON.', 'error') }
    const row = { tool_slug: tpl.tool_slug, name: tpl.name, config, enabled: tpl.enabled, sort_order: tpl.sort_order }
    try {
      const res = tpl.id ? await must(db().from('tool_templates').update(row).eq('id', tpl.id).select().single()) : await must(db().from('tool_templates').insert(row).select().single())
      setTemplates((x) => [...x.filter((y) => y.id !== (res as ToolTemplate).id), res as ToolTemplate]); setTpl(null); toast('Template saved')
    } catch (e) { toast((e as Error).message, 'error') }
  }
  if (!rows) return <p className="muted">Loading…</p>
  const name = (slug: string) => TOOLS.find((t) => t.slug === slug)!.title
  return (
    <div className="grid gap-12">
      <div><h1 className="text-3xl font-[640] tracking-[-0.04em]">Toolbox</h1><p className="muted">Turn tools on or off, feature them, rename them and set daily limits. Drag to reorder.</p></div>
      <SortableList items={rows} onReorder={reorder} render={(r) => (
        <div className="tile flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-3 sm:px-4">
          <button className="min-w-0 basis-full text-left sm:basis-auto sm:flex-1" onClick={() => setEdit(r)}>
            <div className="font-medium">{r.title || name(r.slug)}</div>
            <div className="text-sm muted">{CATEGORY_LABELS[(r.category as ToolCategory) || TOOLS.find((t) => t.slug === r.slug)!.category]}{r.daily_limit ? ` · ${r.daily_limit}/day per device` : ''}</div>
          </button>
          <Toggle checked={r.featured} onChange={(v) => patch(r.slug, { featured: v })} label="Featured" />
          <Toggle checked={r.enabled} onChange={(v) => patch(r.slug, { enabled: v })} label="On" />
        </div>
      )} />
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-xl font-[620]">Themes & templates</h2><p className="text-sm muted">Templates appear as ready-made starting points inside a tool. Create one in the tool, choose “Copy settings”, and paste it here.</p></div>
          <button className="btn btn-ghost btn-sm" onClick={() => setTpl({ id: '', tool_slug: TEMPLATE_TOOLS[0], name: '', config: {}, enabled: true, sort_order: templates.length, json: '{\n  \n}' })}>New template</button>
        </div>
        <div className="grid gap-1">
          {!templates.length && <p className="tile rounded-xl p-6 text-sm muted">No custom templates yet. The built-in themes are always available.</p>}
          {templates.map((t) => (
            <div key={t.id} className="tile flex items-center gap-4 rounded-xl px-4 py-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => setTpl({ ...t, json: JSON.stringify(t.config, null, 2) })}><div className="font-medium">{t.name}</div><div className="text-sm muted">{name(t.tool_slug)}{!t.enabled ? ' · hidden' : ''}</div></button>
              <button className="btn-icon" aria-label="Delete template" onClick={async () => { if (!confirmDelete(t.name)) return; await must(db().from('tool_templates').delete().eq('id', t.id)); setTemplates((x) => x.filter((y) => y.id !== t.id)) }}><IconTrash /></button>
            </div>
          ))}
        </div>
      </section>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `Edit ${name(edit.slug)}` : ''}>
        {edit && (
          <div className="grid gap-4">
            <Field label="Title" hint="Leave empty to use the default."><input className="input" value={edit.title || ''} placeholder={name(edit.slug)} onChange={(e) => setEdit({ ...edit, title: e.target.value || null })} /></Field>
            <Field label="Description"><textarea className="input" rows={2} value={edit.description || ''} placeholder={TOOLS.find((t) => t.slug === edit.slug)!.description} onChange={(e) => setEdit({ ...edit, description: e.target.value || null })} /></Field>
            <Field label="Instructions" hint="Shown above the tool."><textarea className="input" rows={3} value={edit.instructions || ''} onChange={(e) => setEdit({ ...edit, instructions: e.target.value || null })} /></Field>
            <Field label="Category"><select className="input" value={edit.category || ''} onChange={(e) => setEdit({ ...edit, category: e.target.value || null })}><option value="">Default</option>{Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Daily limit per device" hint="Empty means unlimited. Tools run in the browser, so they cost nothing either way."><input type="number" min={1} className="input" value={edit.daily_limit ?? ''} onChange={(e) => setEdit({ ...edit, daily_limit: e.target.value ? Number(e.target.value) : null })} /></Field>
            <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-primary" onClick={async () => { await patch(edit.slug, edit); setEdit(null) }}>Save tool</button></div>
          </div>
        )}
      </Modal>
      <Modal open={!!tpl} onClose={() => setTpl(null)} title={tpl?.id ? 'Edit template' : 'New template'}>
        {tpl && (
          <div className="grid gap-4">
            <Field label="Tool"><select className="input" value={tpl.tool_slug} onChange={(e) => setTpl({ ...tpl, tool_slug: e.target.value })}>{TEMPLATE_TOOLS.map((s) => <option key={s} value={s}>{name(s)}</option>)}</select></Field>
            <Field label="Template name"><input className="input" value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} /></Field>
            <Field label="Settings (JSON)" hint="In the tool, set it up how you like, then use “Copy settings” and paste here."><textarea className="input font-mono !text-xs" rows={10} value={tpl.json} onChange={(e) => setTpl({ ...tpl, json: e.target.value })} /></Field>
            <Toggle checked={tpl.enabled} onChange={(v) => setTpl({ ...tpl, enabled: v })} label="Show in the tool" />
            <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setTpl(null)}>Cancel</button><button className="btn btn-primary" onClick={saveTpl}>Save template</button></div>
          </div>
        )}
      </Modal>
    </div>
  )
}
