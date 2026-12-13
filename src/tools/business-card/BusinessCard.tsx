import { useRef } from 'react'
import { CopySettings, ExportButtons, Group, L, ResetButton, Seg, ShareLink, TemplatePicker, ToolLayout, useBusy, useToolState } from '../kit'
import { useToolTemplates } from '../templates'
import { QrImage } from '@/components/Qr'
import { downloadText, exportNodePng, loadImage, readFileAsDataUrl } from '@/lib/download'
import { cn } from '@/lib/utils'

interface Cfg { first: string; last: string; title: string; company: string; phone: string; email: string; website: string; address: string; linkedin: string; instagram: string; note: string; photo: string | null; theme: 'dark' | 'light' | 'silver'; qr: 'vcard' | 'website' }
const DEFAULTS: Cfg = { first: 'Your', last: 'Name', title: 'Founder', company: 'Your Company', phone: '+1 555 010 0100', email: 'you@example.com', website: 'https://example.com', address: 'New York, NY', linkedin: '', instagram: '', note: '', photo: null, theme: 'dark', qr: 'vcard' }
const THEMES = { dark: { bg: '#000', fg: '#f5f5f7', mute: '#8e8e93' }, light: { bg: '#fff', fg: '#111', mute: '#6e6e73' }, silver: { bg: 'linear-gradient(135deg,#f4f5f7,#b9bec6 55%,#eceef1)', fg: '#111', mute: '#4a4c52' } }

const vEsc = (s: string) => s.replace(/([\;,])/g, '\\$1').replace(/\n/g, '\\n')
export function vcard(c: Cfg) {
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(c.last)};${vEsc(c.first)};;;`, `FN:${vEsc(`${c.first} ${c.last}`.trim())}`, c.company && `ORG:${vEsc(c.company)}`, c.title && `TITLE:${vEsc(c.title)}`, c.phone && `TEL;TYPE=CELL:${c.phone}`, c.email && `EMAIL;TYPE=INTERNET:${c.email}`, c.website && `URL:${c.website}`, c.address && `ADR;TYPE=WORK:;;${vEsc(c.address)};;;;`, c.linkedin && `X-SOCIALPROFILE;TYPE=linkedin:${c.linkedin}`, c.instagram && `X-SOCIALPROFILE;TYPE=instagram:${c.instagram}`, c.note && `NOTE:${vEsc(c.note)}`, 'END:VCARD'].filter(Boolean).join('\r\n')
}

export default function BusinessCard() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('business-card', DEFAULTS, { fromHash: true })
  const front = useRef<HTMLDivElement>(null), back = useRef<HTMLDivElement>(null)
  const { busy, run } = useBusy()
  const templates = useToolTemplates<Cfg>('business-card')
  const th = THEMES[c.theme]
  const { photo: _p, ...shareable } = c
  const qrText = c.qr === 'website' && c.website ? c.website : vcard({ ...c, photo: null })
  const upload = async (f?: File) => { if (!f) return; const img = await loadImage(await readFileAsDataUrl(f)); const s = 400 / Math.min(img.width, img.height); const cv = document.createElement('canvas'); cv.width = cv.height = 400; cv.getContext('2d')!.drawImage(img, (400 - img.width * s) / 2, (400 - img.height * s) / 2, img.width * s, img.height * s); set('photo', cv.toDataURL('image/jpeg', 0.85)) }
  const F = (k: keyof Cfg, label: string, type = 'text') => <L label={label}><input type={type} className="input" value={String(c[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} /></L>
  const card = 'relative aspect-[1.75/1] w-full overflow-hidden rounded-[2.4cqw] [container-type:inline-size] shadow-[0_30px_70px_-30px_rgb(0_0_0/0.55)]'
  return (
    <ToolLayout
      actions={<>
        <button className="btn btn-primary btn-sm" onClick={() => downloadText(vcard({ ...c, photo: null }), `${(c.first + '-' + c.last).toLowerCase().replace(/\W+/g, '-')}.vcf`, 'text/vcard')}>Download contact (.vcf)</button>
        <ShareLink path="/tools/business-card" data={shareable} title={`${c.first} ${c.last}`} />
        <ExportButtons busy={busy} onPng={() => run(async () => { await exportNodePng(front.current!, 'business-card-front.png', 3); await exportNodePng(back.current!, 'business-card-back.png', 3) })} />
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <TemplatePicker templates={templates} onPick={(t) => patch(t)} />
        <Group title="You"><div className="grid grid-cols-2 gap-2">{F('first', 'First name')}{F('last', 'Last name')}</div>{F('title', 'Job title')}{F('company', 'Company')}
          <L label="Photo (stays on your device)"><input type="file" accept="image/*" className="input !py-2" onChange={(e) => upload(e.target.files?.[0])} /></L>{c.photo && <button className="btn btn-ghost btn-sm" onClick={() => set('photo', null)}>Remove photo</button>}</Group>
        <Group title="Contact">{F('phone', 'Phone', 'tel')}{F('email', 'Email', 'email')}{F('website', 'Website', 'url')}{F('address', 'Address')}{F('linkedin', 'LinkedIn URL', 'url')}{F('instagram', 'Instagram URL', 'url')}{F('note', 'Note')}</Group>
        <Group title="Design"><Seg label="Theme" value={c.theme} onChange={(v) => set('theme', v)} options={[['dark', 'Black'], ['light', 'White'], ['silver', 'Silver']]} /><L label="QR code opens"><Seg label="QR" value={c.qr} onChange={(v) => set('qr', v)} options={[['vcard', 'Save contact'], ['website', 'Website']]} /></L></Group>
        <p className="text-xs muted">Share links don’t include your photo. Anyone with the link sees the details, so only add what you’d print on a card.</p>
        <CopySettings data={shareable} />
      </>}
    >
      <div className="mx-auto grid max-w-[560px] gap-6">
        <div ref={front} className={card} style={{ background: th.bg, color: th.fg }}>
          <div className="absolute inset-0 flex flex-col justify-between p-[7cqw]">
            <div className="flex items-center gap-[3cqw]">
              {c.photo && <img src={c.photo} alt="" className="h-[14cqw] w-[14cqw] rounded-full object-cover" />}
              <div><div className="text-[6.4cqw] font-[650] leading-none tracking-[-0.04em]">{c.first} {c.last}</div><div className="mt-[1.4cqw] text-[3cqw]" style={{ color: th.mute }}>{[c.title, c.company].filter(Boolean).join(', ')}</div></div>
            </div>
            <div className="grid gap-[0.8cqw] text-[2.7cqw]">{[c.phone, c.email, c.website.replace(/^https?:\/\//, ''), c.address].filter(Boolean).map((x) => <div key={x}>{x}</div>)}</div>
          </div>
        </div>
        <div ref={back} className={card} style={{ background: th.bg, color: th.fg }}>
          <div className="absolute inset-0 flex items-center justify-between p-[7cqw]">
            <div><div className="text-[4.4cqw] font-[640] tracking-[-0.03em]">{c.company || `${c.first} ${c.last}`}</div><div className="mt-[1cqw] text-[2.6cqw]" style={{ color: th.mute }}>{c.qr === 'vcard' ? 'Scan to save my contact' : 'Scan to visit'}</div></div>
            <div className={cn('rounded-[2cqw] bg-white p-[1.4cqw]')}><QrImage text={qrText} size={170} className="h-[30cqw] w-[30cqw]" /></div>
          </div>
        </div>
      </div>
    </ToolLayout>
  )
}
