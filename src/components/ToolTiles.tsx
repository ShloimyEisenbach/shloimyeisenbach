// Based on @cilo/b-item-27 (Grouped Tile Grid): the same groups of items, with each item a link and its object as the media
import { useId } from 'react'
import { Link } from 'react-router-dom'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from '@/components/ui/item'
import { StarButton } from './Favorite'
import { ToolArt } from './ToolArt'

interface Tile { slug: string; title: string; description: string; glyph: string }

export function ToolTiles({ title, items, favorites, toggle }: { title: string; items: Tile[]; favorites: string[]; toggle: (slug: string) => void }) {
  const label = useId()
  return (
    <div role="group" aria-labelledby={label} className="tool-tiles">
      <h2 id={label} className="h2 arrive-word">{title}</h2>
      <ItemGroup className="arrive-grid mt-7 grid grid-cols-2 items-start gap-x-4 gap-y-12 md:mt-12 md:grid-cols-3 md:gap-x-8 md:gap-y-20">
        {items.map((t) => (
          <Item key={t.slug} role="listitem" className="arrive group relative flex-col flex-nowrap items-stretch p-0">
            <ItemMedia className="tool-plate w-full"><ToolArt slug={t.slug} glyph={t.glyph} className="arrive-pop w-[88%] transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:-translate-y-1.5 group-hover:scale-[1.05]" /></ItemMedia>
            <ItemContent className="min-w-0">
              {/* The link covers the tile; the star sits above it */}
              <ItemTitle><Link to={`/tools/${t.slug}`} className="after:absolute after:inset-0 after:rounded-[26px]">{t.title}</Link></ItemTitle>
              <ItemDescription className="line-clamp-none max-sm:hidden">{t.description}</ItemDescription>
            </ItemContent>
            <StarButton t={t} on={favorites.includes(t.slug)} toggle={toggle} className="!absolute right-1.5 top-1.5 z-10" />
          </Item>
        ))}
      </ItemGroup>
    </div>
  )
}
