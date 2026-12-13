import { useRef } from 'react'
import '../fonts'
import { FONTS, fontFamily } from '../fonts'
import { CopySettings, ExportButtons, Group, L, ResetButton, Seg, TemplatePicker, ToolLayout, useBusy, useToolState } from '../kit'
import { useToolTemplates } from '../templates'
import { exportNodePdf, exportNodePng } from '@/lib/download'

type Style = 'classic' | 'modern' | 'elegant'
interface Cfg { style: Style; heading: string; sub: string; presented: string; name: string; body: string; date: string; sig1: string; sig1Title: string; sig2: string; sig2Title: string; org: string; ink: string; accent: string; paper: string; font: string; seal: boolean }
const DEFAULTS: Cfg = { style: 'classic', heading: 'Certificate', sub: 'of Achievement', presented: 'This certificate is proudly presented to', name: 'Yaakov Friedman', body: 'In recognition of outstanding dedication and excellence in learning throughout the year.', date: new Date().toISOString().slice(0, 10), sig1: 'Rabbi M. Klein', sig1Title: 'Principal', sig2: 'Mrs. R. Stern', sig2Title: 'Teacher', org: 'Yeshiva Ketana', ink: '#1d1d1f', accent: '#a88445', paper: '#fffdf8', font: 'playfair', seal: true }

function Cert({ c }: { c: Cfg }) {
  const ff = fontFamily(c.font)
  return (
    <div className="relative aspect-[11/8.5] w-full overflow-hidden [container-type:inline-size]" style={{ background: c.paper, color: c.ink }}>
      {c.style === 'classic' && <><div className="absolute inset-[2.4cqw] border-[0.5cqw]" style={{ borderColor: c.accent }} /><div className="absolute inset-[3.4cqw] border-[0.12cqw]" style={{ borderColor: c.accent }} /></>}
      {c.style === 'modern' && <><div className="absolute inset-y-0 left-0 w-[3cqw]" style={{ background: c.accent }} /><div className="absolute bottom-0 right-0 h-[14cqw] w-[14cqw]" style={{ background: `linear-gradient(135deg, transparent 50%, ${c.accent} 50%)`, opacity: 0.25 }} /></>}
      {c.style === 'elegant' && <div className="absolute inset-[2.5cqw] rounded-[2cqw] border-[0.15cqw]" style={{ borderColor: c.accent }}>{['left-0 top-0', 'right-0 top-0', 'left-0 bottom-0', 'right-0 bottom-0'].map((p) => <div key={p} className={`absolute ${p} h-[6cqw] w-[6cqw] -translate-x-[0.5px] rounded-full border-[0.15cqw]`} style={{ borderColor: c.accent, margin: '-3cqw' }} />)}</div>}
      <div className={`relative flex h-full flex-col justify-center px-[10cqw] ${c.style === 'modern' ? 'items-start text-left' : 'items-center text-center'}`}>
        {c.org && <div className="text-[1.5cqw] tracking-[0.3em]" style={{ color: c.accent }}>{c.org.toUpperCase()}</div>}
        <div className="mt-[1.5cqw] text-[6.5cqw] leading-none" style={{ fontFamily: ff }}>{c.heading}</div>
        {c.sub && <div className="mt-[0.8cqw] text-[2.4cqw] italic" style={{ fontFamily: fontFamily('cormorant'), color: c.accent }}>{c.sub}</div>}
        <div className="mt-[3.2cqw] text-[1.7cqw] opacity-75">{c.presented}</div>
        <div dir="auto" className="mt-[1cqw] border-b-[0.12cqw] px-[3cqw] pb-[0.6cqw] text-[5cqw] leading-tight" style={{ fontFamily: c.font === 'script' ? ff : fontFamily('script'), borderColor: c.accent }}>{c.name}</div>
        <div dir="auto" className="mt-[2cqw] max-w-[70cqw] text-[1.75cqw] leading-relaxed opacity-85" style={{ fontFamily: fontFamily('cormorant') }}>{c.body}</div>
        <div className="mt-[4.5cqw] grid w-full max-w-[72cqw] grid-cols-3 items-end gap-[4cqw] text-[1.4cqw]">
          {[[c.sig1, c.sig1Title], [new Date(c.date + 'T12:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), 'Date'], [c.sig2, c.sig2Title]].map(([a, b], i) => (
            <div key={i} className="text-center">{i === 1 && c.seal ? <div className="mx-auto mb-[1cqw] grid h-[8cqw] w-[8cqw] place-items-center rounded-full text-[1.1cqw] font-bold tracking-widest text-white" style={{ background: `radial-gradient(circle at 35% 30%, ${c.accent}, ${c.accent}cc 60%, ${c.ink}55)` }}>★</div> : null}<div className="border-t-[0.1cqw] pt-[0.6cqw]" style={{ borderColor: c.ink + '66', fontFamily: i === 1 ? undefined : fontFamily('script'), fontSize: i === 1 ? undefined : '2.2cqw' }}>{a}</div><div className="mt-[0.3cqw] opacity-60">{b}</div></div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Certificate() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('certificate', DEFAULTS)
  const ref = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const templates = useToolTemplates<Cfg>('certificate')
  const T = (k: keyof Cfg, label: string, area = false) => <L label={label}>{area ? <textarea className="input" rows={3} dir="auto" value={String(c[k])} onChange={(e) => set(k, e.target.value as never)} /> : <input className="input" dir="auto" value={String(c[k])} onChange={(e) => set(k, e.target.value as never)} />}</L>
  return (
    <ToolLayout
      actions={<><ExportButtons busy={busy} onPng={() => run(() => exportNodePng(ref.current!, 'certificate.png', 3))} onPdf={() => run(() => exportNodePdf(ref.current!, 'certificate.pdf', 3, [792, 612]))} /><ResetButton onReset={reset} /></>}
      controls={<>
        <TemplatePicker templates={templates} onPick={(t) => patch(t)} />
        <Group title="Design">
          <Seg label="Style" value={c.style} onChange={(v) => set('style', v)} options={[['classic', 'Classic'], ['elegant', 'Elegant'], ['modern', 'Modern']]} />
          <div className="grid grid-cols-3 gap-2"><L label="Paper"><input type="color" className="input" value={c.paper} onChange={(e) => set('paper', e.target.value)} /></L><L label="Ink"><input type="color" className="input" value={c.ink} onChange={(e) => set('ink', e.target.value)} /></L><L label="Accent"><input type="color" className="input" value={c.accent} onChange={(e) => set('accent', e.target.value)} /></L></div>
          <L label="Heading font"><select className="input" value={c.font} onChange={(e) => set('font', e.target.value)}>{FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></L>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.seal} onChange={(e) => set('seal', e.target.checked)} />Gold seal</label>
        </Group>
        <Group title="Wording">{T('org', 'Organization')}{T('heading', 'Heading')}{T('sub', 'Subheading')}{T('presented', 'Presentation line')}{T('name', 'Recipient')}{T('body', 'Description', true)}<L label="Date"><input type="date" className="input" value={c.date} onChange={(e) => set('date', e.target.value)} /></L></Group>
        <Group title="Signatures"><div className="grid grid-cols-2 gap-2">{T('sig1', 'Left name')}{T('sig1Title', 'Left title')}{T('sig2', 'Right name')}{T('sig2Title', 'Right title')}</div></Group>
        <CopySettings data={c} />
      </>}
    >
      <div ref={ref} className="shadow-[0_30px_80px_-30px_rgb(0_0_0/0.5)]"><Cert c={c} /></div>
      <p className="mt-3 text-sm muted">Letter size, landscape. PDF prints edge to edge at 11 × 8.5 in.</p>
    </ToolLayout>
  )
}
