import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import type { FontDef, Template } from './types'

const DrawnThumb = lazy(() => import('./DrawnThumb'))

/** A picture of a design: the ready one for the built-in designs, drawn on the spot for the rest. */
export function TemplateThumb({ t, fonts, className, live }: { t: Template; fonts: FontDef[]; className?: string; live?: boolean }) {
  // The built-in designs come with a ready picture, far lighter than drawing dozens of them at once
  const [bad, setBad] = useState(false)
  if (t.source === 'starter' && !live && !bad) return <img src={`/simcha/thumb/${t.slug}.webp`} alt="" width={t.width} height={t.height} loading="lazy" decoding="async" onError={() => setBad(true)} className={cn('block h-auto w-full bg-[var(--surface-2)]', className)} />
  return <Suspense fallback={<div className={cn('bg-[var(--surface-2)]', className)} style={{ aspectRatio: `${t.width} / ${t.height}` }} />}><DrawnThumb t={t} fonts={fonts} className={className} /></Suspense>
}

const STEPS = ['Choose occasion', 'Choose design', 'Personalize', 'Download or share']

/** Where you are on the way to a finished invitation. Earlier steps are links back. */
export function Steps({ at, back }: { at: 0 | 1 | 2; back?: string }) {
  return (
    <ol aria-label="Steps" className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === at ? 'step' : undefined} className={cn('flex items-center gap-2', i === at ? 'font-[590]' : 'muted', i !== at && 'max-sm:hidden')}>
          <span className="tabular-nums">{i + 1}<span className="font-normal sm:hidden"> of 4</span></span>
          {i < at ? <Link to={i === 0 ? '/simcha' : back ?? '/simcha'} className="inline-flex min-h-11 items-center underline decoration-[var(--faint)] underline-offset-4 hover:text-[var(--fg)]">{label}</Link> : <span className="inline-flex min-h-11 items-center">{label}</span>}
        </li>
      ))}
    </ol>
  )
}

