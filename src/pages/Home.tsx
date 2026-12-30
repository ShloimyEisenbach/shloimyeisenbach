import { lazy, Suspense } from 'react'
import { Destinations } from '@/components/home/Destinations'
import { AboutShort, ClosingContact, FeaturedTools, SelectedWork } from '@/components/home/HomeSections'
import { Hero } from '@/components/Hero'
import { useHome, type LayoutSection } from '@/lib/home'
import { useMeta } from '@/lib/meta'

const ExtraSection = lazy(() => import('@/components/home/ExtraSections'))

export default function Home() {
  const { sections } = useHome()
  useMeta()
  return <>{sections.filter((s) => s.enabled).map((s) => <Block key={s.key} s={s} />)}</>
}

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
