import { lazy, Suspense, useState } from 'react'
import { Destinations } from '@/components/home/Destinations'
import { AboutShort, ClosingContact, FeaturedTools, SelectedWork } from '@/components/home/HomeSections'
import { Hero } from '@/components/Hero'
import { useHome, type LayoutSection } from '@/lib/home'
import { MindStory } from '@/components/mind/MindStory'
import { useMotionLevel, webglAvailable } from '@/lib/appearance'
import { useMeta } from '@/lib/meta'

const ExtraSection = lazy(() => import('@/components/home/ExtraSections'))

export default function Home() {
  const home = useHome(), sections = home.sections.filter((s) => s.enabled), at = (k: string) => sections.findIndex((s) => s.key === k)
  const { still } = useMotionLevel(), [able, setAble] = useState(canShow3D)
  useMeta()
  // The story holds the opening, the three destinations and About. Visitors who turn motion off, and browsers
  // without 3D, get the same content as calm sections.
  const mind = home.hero.scene === 'mind' && able && !still && at('hero') >= 0 && at('destinations') === at('hero') + 1 && home.destinations.every((d) => d.enabled)
  return <>{sections.filter((s) => !mind || (s.key !== 'destinations' && s.key !== 'about')).map((s) => mind && s.key === 'hero' ? <MindStory key="mind" about={sections[at('about')]} onFail={() => setAble(false)} /> : <Block key={s.key} s={s} />)}</>
}

const canShow3D = () => typeof DecompressionStream !== 'undefined' && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData && webglAvailable()

function Block({ s }: { s: LayoutSection }) {
  switch (s.key) {
    case 'hero': return <Hero />
    case 'destinations': return <Destinations />
    case 'tools': return <FeaturedTools s={s} />
    case 'work': return <SelectedWork s={s} />
    case 'about': return <AboutShort s={s} />
    case 'contact': return <ClosingContact s={s} />
    default: return <Suspense fallback={<div className="min-h-[60vh]" />}><ExtraSection s={s} /></Suspense>
  }
}
