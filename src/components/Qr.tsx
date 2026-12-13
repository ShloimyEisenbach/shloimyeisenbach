import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export function useQrDataUrl(text: string, opts: { dark?: string; light?: string; size?: number; ecl?: 'L' | 'M' | 'Q' | 'H'; margin?: number } = {}) {
  const [url, setUrl] = useState('')
  const { dark = '#000000', light = '#ffffff', size = 512, ecl = 'M', margin = 2 } = opts
  useEffect(() => {
    if (!text) { setUrl(''); return }
    let live = true
    QRCode.toDataURL(text, { errorCorrectionLevel: ecl, margin, width: size, color: { dark, light } }).then((u) => live && setUrl(u)).catch(() => live && setUrl(''))
    return () => { live = false }
  }, [text, dark, light, size, ecl, margin])
  return url
}

export function QrImage({ text, size = 200, className }: { text: string; size?: number; className?: string }) {
  const url = useQrDataUrl(text, { size: size * 2 })
  return url ? <img src={url} width={size} height={size} alt="QR code" className={className} /> : <div style={{ width: size, height: size }} className={className} />
}
