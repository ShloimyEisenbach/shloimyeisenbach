import { useState } from 'react'
import { favoriteTools } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { IconStar } from './Icons'

/** The starred tools, and a way to star or unstar one. */
export function useFavorites() {
  const [favs, set] = useState(favoriteTools.get)
  return [favs, (slug: string) => set(favoriteTools.toggle(slug))] as const
}

export function StarButton({ t, on, toggle, className }: { t: { slug: string; title: string }; on: boolean; toggle: (slug: string) => void; className?: string }) {
  return <button type="button" aria-pressed={on} aria-label={`Favorite ${t.title}`} title={on ? 'Remove from favorites' : 'Add to favorites'} onClick={() => toggle(t.slug)} className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-[var(--surface-2)]', on ? 'text-[var(--fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]', className)}><IconStar filled={on} /></button>
}
