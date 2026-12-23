import { forwardRef, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react'
import { resolveArt } from './art'
import { brandBacking } from './brand'
import { fontCss } from './fonts'
import type { FontDef, Layer, Template, TextLayer } from './types'

export function textStyle(l: TextLayer, fonts: FontDef[]): CSSProperties {
  return {
    fontFamily: fontCss(fonts, l.font), fontSize: l.size, color: l.color, textAlign: l.align,
    fontWeight: l.bold ? 700 : 400, fontStyle: l.italic ? 'italic' : 'normal', lineHeight: l.lh ?? 1.3,
    letterSpacing: l.ls ? `${l.ls}em` : undefined, textTransform: l.upper ? 'uppercase' : undefined,
    whiteSpace: 'pre-wrap', overflowWrap: 'break-word', textShadow: l.shadow ? '0 2px 6px rgb(0 0 0 / 0.35)' : undefined,
  }
}

export interface Interaction {
  selected: string | null
  /** Admins can move locked layers; visitors can't. */
  canMoveLocked?: boolean
  onSelect: (id: string | null) => void
  /** Called on every move; `start` is true for the first change of a gesture (for undo). */
  onChange: (id: string, patch: Partial<Layer>, start: boolean) => void
  onEdit?: (id: string) => void
}

/** The site credit never moves; other locked items move only for the admin. */
const fixed = (l: Layer, ui: Interaction) => (l.type === 'text' && !!l.brand) || (!!l.locked && !ui.canMoveLocked)

type Drag = { id: string; kind: 'move' | 'w-left' | 'w-right' | 'size'; px: number; py: number; l: Layer; started: boolean }

/**
 * Draws a template at its full design size, scaled down with a CSS transform so the text
 * lays out exactly the same on screen as in the download.
 */
export const Design = forwardRef<HTMLDivElement, { t: Template; fonts: FontDef[]; scale?: number; ui?: Interaction; className?: string }>(function Design({ t, fonts, scale = 1, ui, className }, ref) {
  const drag = useRef<Drag | null>(null)
  const [guides, setGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false })

  const start = (e: RPointerEvent, l: Layer, kind: Drag['kind']) => {
    if (!ui) return
    e.stopPropagation()
    ui.onSelect(l.id)
    if (fixed(l, ui)) return
    drag.current = { id: l.id, kind, px: e.clientX, py: e.clientY, l, started: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const move = (e: RPointerEvent) => {
    const d = drag.current
    if (!d || !ui) return
    const dx = (e.clientX - d.px) / scale, dy = (e.clientY - d.py) / scale
    if (!d.started && Math.hypot(dx * scale, dy * scale) < 3) return
    const first = !d.started
    d.started = true
    const l = d.l
    if (d.kind === 'move') {
      let x = l.x + (dx / t.width) * 100, y = l.y + (dy / t.height) * 100
      const v = Math.abs(x - 50) < 0.9, h = Math.abs(y - 50) < 0.6
      if (v) x = 50
      if (h) y = 50
      setGuides({ v, h })
      ui.onChange(l.id, { x: +x.toFixed(2), y: +y.toFixed(2) }, first)
    } else if (d.kind === 'size' && l.type === 'text') {
      ui.onChange(l.id, { size: Math.round(Math.max(10, Math.min(600, l.size * (1 + (dx + dy) / 600)))) }, first)
    } else if (d.kind === 'size' || d.kind === 'w-right' || d.kind === 'w-left') {
      const delta = ((d.kind === 'w-left' ? -dx : dx) * 2 / t.width) * 100
      ui.onChange(l.id, { w: +Math.max(4, Math.min(100, l.w + (d.kind === 'size' ? (dx + dy) / t.width * 100 : delta))).toFixed(2) }, first)
    }
  }
  const end = () => { drag.current = null; setGuides({ v: false, h: false }) }

  const k = 1 / scale
  return (
    <div className={className} style={{ width: t.width * scale, height: t.height * scale, position: 'relative', overflow: ui ? 'visible' : 'hidden' }}>
      <div ref={ref} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={() => ui?.onSelect(null)}
        style={{ width: t.width, height: t.height, transform: scale === 1 ? undefined : `scale(${scale})`, transformOrigin: '0 0', position: 'relative', overflow: ui ? 'visible' : 'hidden', background: '#fff', touchAction: ui ? 'none' : undefined }}>
        {t.background && <img src={resolveArt(t.background)} alt="" draggable={false} crossOrigin={t.background.startsWith('http') ? 'anonymous' : undefined} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', userSelect: 'none' }} />}
        {t.layers.map((l) => {
          const sel = ui?.selected === l.id
          const box: CSSProperties = { position: 'absolute', left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, transform: `translate(-50%, -50%)${l.rot ? ` rotate(${l.rot}deg)` : ''}`, opacity: l.opacity ?? 1, cursor: ui ? (fixed(l, ui) ? 'pointer' : 'move') : undefined, userSelect: 'none', pointerEvents: ui && !sel ? 'none' : undefined }
          return (
            <div key={l.id} data-layer={l.id} style={box} onPointerDown={(e) => start(e, l, 'move')} onDoubleClick={() => ui?.onEdit?.(l.id)}>
              {l.type === 'text'
                ? <div dir={l.dir ?? 'auto'} style={textStyle(l, fonts)}><span style={{ pointerEvents: ui ? 'auto' : undefined, ...(l.brand ? { background: brandBacking(l.color), padding: '0.18em 0.85em', borderRadius: 999, whiteSpace: 'nowrap', display: 'inline-block' } : {}) }}>{l.text || ' '}</span></div>
                : <img src={resolveArt(l.src)} alt="" draggable={false} crossOrigin={l.src.startsWith('http') ? 'anonymous' : undefined} style={{ width: '100%', display: 'block', pointerEvents: ui ? 'auto' : 'none' }} />}
              {ui && (sel || !ui.selected) && (
                <div data-ui style={{ position: 'absolute', inset: -10 * k, border: `${(sel ? 2 : 1) * k}px ${sel ? 'solid' : 'dashed'} ${sel ? '#3b82f6' : 'rgb(59 130 246 / 0.28)'}`, borderRadius: 6 * k, pointerEvents: 'none', opacity: sel ? 1 : 0 }} className={sel ? undefined : 'simcha-hover'} />
              )}
              {ui && sel && !fixed(l, ui) && (<>
                {(['w-left', 'w-right'] as const).map((kind) => (
                  <span key={kind} data-ui onPointerDown={(e) => start(e, l, kind)} title="Drag to change the width"
                    style={{ position: 'absolute', top: '50%', [kind === 'w-left' ? 'left' : 'right']: -10 * k, width: 12 * k, height: 30 * k, transform: `translate(${kind === 'w-left' ? '-50%' : '50%'}, -50%)`, background: '#fff', border: `${2 * k}px solid #3b82f6`, borderRadius: 6 * k, cursor: 'ew-resize', touchAction: 'none' }} />
                ))}
                <span data-ui onPointerDown={(e) => start(e, l, 'size')} title={l.type === 'text' ? 'Drag to resize the text' : 'Drag to resize'}
                  style={{ position: 'absolute', right: -10 * k, bottom: -10 * k, width: 22 * k, height: 22 * k, transform: 'translate(50%, 50%)', background: '#3b82f6', border: `${2 * k}px solid #fff`, borderRadius: 99, cursor: 'nwse-resize', touchAction: 'none', boxShadow: `0 ${2 * k}px ${6 * k}px rgb(0 0 0 / .3)` }} />
              </>)}
            </div>
          )
        })}
        {guides.v && <div data-ui style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2 * k, background: '#ec4899', pointerEvents: 'none' }} />}
        {guides.h && <div data-ui style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 2 * k, background: '#ec4899', pointerEvents: 'none' }} />}
      </div>
    </div>
  )
})
