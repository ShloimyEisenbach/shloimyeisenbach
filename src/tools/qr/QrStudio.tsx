import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Group, L, ResetButton, Seg, ToolLayout, useToolState } from '../kit'
import { dataUrlToBlob, downloadBlob, downloadText, loadImage, readFileAsDataUrl } from '@/lib/download'
import { IconDownload } from '@/components/Icons'

type Kind = 'url' | 'text' | 'wifi' | 'contact' | 'email' | 'phone' | 'sms'
interface Cfg { kind: Kind; url: string; text: string; ssid: string; pass: string; enc: 'WPA' | 'WEP' | 'nopass'; hidden: boolean; first: string; last: string; org: string; tel: string; email: string; site: string; subject: string; body: string; dark: string; light: string; ecl: 'L' | 'M' | 'Q' | 'H'; margin: number; size: number; logo: string | null }
const DEFAULTS: Cfg = { kind: 'url', url: 'https://shloimyeisenbach.com', text: '', ssid: '', pass: '', enc: 'WPA', hidden: false, first: '', last: '', org: '', tel: '', email: '', site: '', subject: '', body: '', dark: '#000000', light: '#ffffff', ecl: 'M', margin: 2, size: 1024, logo: null }

const esc = (s: string) => s.replace(/([\;,:"])/g, '\\$1')
export function qrPayload(c: Cfg): string {
  switch (c.kind) {
    case 'url': return c.url.trim()
    case 'text': return c.text
    case 'wifi': return c.ssid ? `WIFI:T:${c.enc};S:${esc(c.ssid)};${c.enc !== 'nopass' ? `P:${esc(c.pass)};` : ''}${c.hidden ? 'H:true;' : ''};` : ''
    case 'contact': return c.first || c.last ? ['BEGIN:VCARD', 'VERSION:3.0', `N:${c.last};${c.first};;;`, `FN:${`${c.first} ${c.last}`.trim()}`, c.org && `ORG:${c.org}`, c.tel && `TEL;TYPE=CELL:${c.tel}`, c.email && `EMAIL:${c.email}`, c.site && `URL:${c.site}`, 'END:VCARD'].filter(Boolean).join('\n') : ''
    case 'email': return c.email ? `mailto:${c.email}?subject=${encodeURIComponent(c.subject)}&body=${encodeURIComponent(c.body)}` : ''
    case 'phone': return c.tel ? `tel:${c.tel.replace(/[^\d+]/g, '')}` : ''
    case 'sms': return c.tel ? `SMSTO:${c.tel.replace(/[^\d+]/g, '')}:${c.body}` : ''
  }
}

export default function QrStudio() {
  const { state: c, set, patch, reset } = useToolState<Cfg>('qr', DEFAULTS)
  const [png, setPng] = useState('')
  const [err, setErr] = useState('')
  const data = qrPayload(c)
  useEffect(() => {
    if (!data) { setPng(''); return }
    let live = true
    ;(async () => {
      try {
        const cv = document.createElement('canvas')
        await QRCode.toCanvas(cv, data, { errorCorrectionLevel: c.logo ? 'H' : c.ecl, margin: c.margin, width: c.size, color: { dark: c.dark, light: c.light } })
        if (c.logo) {
          const img = await loadImage(c.logo), ctx = cv.getContext('2d')!, s = cv.width * 0.22, x = (cv.width - s) / 2
          ctx.fillStyle = c.light; ctx.beginPath(); ctx.roundRect(x - s * 0.08, x - s * 0.08, s * 1.16, s * 1.16, s * 0.18); ctx.fill()
          ctx.drawImage(img, x, x, s, s)
        }
        if (live) { setPng(cv.toDataURL('image/png')); setErr('') }
      } catch (e) { if (live) setErr((e as Error).message.includes('too big') ? 'Too much data for one QR code. Shorten the text.' : (e as Error).message) }
    })()
    return () => { live = false }
  }, [data, c.dark, c.light, c.ecl, c.margin, c.size, c.logo])
  const svg = async () => downloadText(await QRCode.toString(data, { type: 'svg', errorCorrectionLevel: c.ecl, margin: c.margin, color: { dark: c.dark, light: c.light } }), 'qr-code.svg', 'image/svg+xml')
  const contrastLow = (() => { const l = (h: string) => { const n = parseInt(h.slice(1), 16); return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 }; return Math.abs(l(c.dark) - l(c.light)) < 110 })()
  return (
    <ToolLayout
      actions={<>
        <button className="btn btn-primary btn-sm" disabled={!png} onClick={async () => downloadBlob(await dataUrlToBlob(png), 'qr-code.png')}><IconDownload width={16} />PNG</button>
        <button className="btn btn-ghost btn-sm" disabled={!data || !!c.logo} onClick={svg} title={c.logo ? 'SVG export is available without a logo' : undefined}><IconDownload width={16} />SVG</button>
        <ResetButton onReset={reset} />
      </>}
      controls={<>
        <Group title="What should it open?">
          <select className="input" value={c.kind} onChange={(e) => set('kind', e.target.value as Kind)} aria-label="QR type">
            <option value="url">Website link</option><option value="text">Plain text</option><option value="wifi">Wi-Fi network</option><option value="contact">Contact card</option><option value="email">Email</option><option value="phone">Phone call</option><option value="sms">Text message</option>
          </select>
          {c.kind === 'url' && <L label="Link"><input className="input" value={c.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" /></L>}
          {c.kind === 'text' && <L label="Text"><textarea className="input" rows={4} value={c.text} onChange={(e) => set('text', e.target.value)} /></L>}
          {c.kind === 'wifi' && <>
            <L label="Network name"><input className="input" value={c.ssid} onChange={(e) => set('ssid', e.target.value)} /></L>
            <L label="Security"><Seg label="Security" value={c.enc} onChange={(v) => set('enc', v)} options={[['WPA', 'WPA/WPA2'], ['WEP', 'WEP'], ['nopass', 'None']]} /></L>
            {c.enc !== 'nopass' && <L label="Password"><input className="input" value={c.pass} onChange={(e) => set('pass', e.target.value)} /></L>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.hidden} onChange={(e) => set('hidden', e.target.checked)} />Hidden network</label>
          </>}
          {c.kind === 'contact' && <div className="grid grid-cols-2 gap-3">
            <L label="First name"><input className="input" value={c.first} onChange={(e) => set('first', e.target.value)} /></L>
            <L label="Last name"><input className="input" value={c.last} onChange={(e) => set('last', e.target.value)} /></L>
            <L label="Company" className="col-span-2"><input className="input" value={c.org} onChange={(e) => set('org', e.target.value)} /></L>
            <L label="Phone"><input className="input" value={c.tel} onChange={(e) => set('tel', e.target.value)} /></L>
            <L label="Email"><input className="input" value={c.email} onChange={(e) => set('email', e.target.value)} /></L>
            <L label="Website" className="col-span-2"><input className="input" value={c.site} onChange={(e) => set('site', e.target.value)} /></L>
          </div>}
          {c.kind === 'email' && <><L label="To"><input className="input" value={c.email} onChange={(e) => set('email', e.target.value)} /></L><L label="Subject"><input className="input" value={c.subject} onChange={(e) => set('subject', e.target.value)} /></L><L label="Message"><textarea className="input" rows={3} value={c.body} onChange={(e) => set('body', e.target.value)} /></L></>}
          {(c.kind === 'phone' || c.kind === 'sms') && <L label="Phone number"><input className="input" value={c.tel} onChange={(e) => set('tel', e.target.value)} /></L>}
          {c.kind === 'sms' && <L label="Message"><textarea className="input" rows={3} value={c.body} onChange={(e) => set('body', e.target.value)} /></L>}
        </Group>
        <Group title="Style">
          <div className="grid grid-cols-2 gap-3">
            <L label="Code color"><input type="color" className="input" value={c.dark} onChange={(e) => set('dark', e.target.value)} /></L>
            <L label="Background"><input type="color" className="input" value={c.light} onChange={(e) => set('light', e.target.value)} /></L>
          </div>
          {contrastLow && <p className="text-xs text-amber-500">Low contrast — some phones may not scan this. Make the code darker than the background.</p>}
          <L label="Center logo (optional, stays on your device)"><input type="file" accept="image/*" className="input !py-2" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set('logo', await readFileAsDataUrl(f)) }} /></L>
          {c.logo && <button className="btn btn-ghost btn-sm" onClick={() => set('logo', null)}>Remove logo</button>}
          <L label="Error correction"><Seg label="Error correction" value={c.logo ? 'H' : c.ecl} onChange={(v) => set('ecl', v)} options={[['L', 'Low'], ['M', 'Medium'], ['Q', 'High'], ['H', 'Max']]} /></L>
          <L label={`Quiet border: ${c.margin}`}><input type="range" min={0} max={8} value={c.margin} onChange={(e) => set('margin', Number(e.target.value))} /></L>
          <L label="Image size"><select className="input" value={c.size} onChange={(e) => patch({ size: Number(e.target.value) })}><option value={512}>512 px</option><option value={1024}>1024 px</option><option value={2048}>2048 px (print)</option></select></L>
        </Group>
      </>}
    >
      <div className="tile grid min-h-[420px] place-items-center rounded-[28px] p-8">
        {err ? <p role="alert" className="text-center text-red-500">{err}</p> : png ? <img src={png} alt="Your QR code" className="w-full max-w-[420px] rounded-xl shadow-xl" /> : <p className="muted">Fill in the details to create your QR code.</p>}
      </div>
      {data && !err && <p className="mt-3 break-all text-center text-xs muted">{c.kind === 'wifi' ? `Wi-Fi: ${c.ssid}` : data.slice(0, 200)}</p>}
    </ToolLayout>
  )
}
