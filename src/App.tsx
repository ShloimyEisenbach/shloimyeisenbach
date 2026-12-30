import { lazy, Suspense, useEffect, useRef} from 'react'
import { logEvent } from '@/lib/analytics'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { Footer } from '@/components/Footer'
import { Nav } from '@/components/Nav'
import { preloadStills } from '@/components/mind/Opening'
import { NotesSweep, PageTransition, ScrollToTop, SmoothScroll } from '@/components/Shell'
import { CursorLight, ScrollVars } from '@/components/fx'
import { SiteSearch } from '@/components/SiteSearch'
import { UniverseReturn } from '@/components/UniverseReturn'
import { isEtsyHost } from '@/lib/etsyHost'
import { SiteProvider, useSite } from '@/lib/site'
import { analyticsPage, startAnalytics } from '@/lib/thirdParty'
import Home from '@/pages/Home'
import NotFound from '@/pages/NotFound'

/** Once the first page has settled, the main pages' code is fetched quietly, so opening them feels instant. */
function usePrefetch() {
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
    const t = setTimeout(() => { for (const f of [() => import('@/pages/Tools'), () => import('@/pages/Studio'), () => import('@/pages/About'), () => import('@/pages/Contact'), () => import('@/pages/Simcha'), () => import('@/pages/Projects'), () => import('@/pages/ToolPage')]) f().catch(() => {}); preloadStills() }, 2500)
    return () => clearTimeout(t)
  }, [])
}

const About = lazy(() => import('@/pages/About'))
const Projects = lazy(() => import('@/pages/Projects'))
const ProjectDetail = lazy(() => import('@/pages/ProjectDetail'))
const Studio = lazy(() => import('@/pages/Studio'))
const StudioItem = lazy(() => import('@/pages/Studio').then((m) => ({ default: m.StudioItem })))
const Ideas = lazy(() => import('@/pages/Ideas'))
const Article = lazy(() => import('@/pages/Ideas').then((m) => ({ default: m.Article })))
const Lab = lazy(() => import('@/pages/Lab'))
const Light = lazy(() => import('@/pages/Light'))
const LabItem = lazy(() => import('@/pages/Lab').then((m) => ({ default: m.LabItem })))
const Timeline = lazy(() => import('@/pages/Timeline'))
const Now = lazy(() => import('@/pages/Now'))
const Contact = lazy(() => import('@/pages/Contact'))
const Tools = lazy(() => import('@/pages/Tools'))
const ToolPage = lazy(() => import('@/pages/ToolPage'))
const Universe = lazy(() => import('@/pages/Universe'))
const Privacy = lazy(() => import('@/pages/Privacy'))
const Account = lazy(() => import('@/pages/Account'))
const WhatsNew = lazy(() => import('@/pages/New'))
const RsvpPage = lazy(() => import('@/pages/RsvpPage'))
const Links = lazy(() => import('@/pages/Links'))
const Card = lazy(() => import('@/pages/Card'))
const Simcha = lazy(() => import('@/pages/Simcha'))
const EtsyPortal = lazy(() => import('@/etsy/EtsyPortal'))
const Admin = lazy(() => import('@/admin/AdminApp'))

function PublicSite() {
  const loc = useLocation()
  usePrefetch()
  useEffect(() => { logEvent('page') }, [loc.pathname])
  // Moving to another page puts keyboard and screen-reader focus at the start of its content (not on the old link)
  const firstRoute = useRef(true)
  useEffect(() => {
    if (firstRoute.current) { firstRoute.current = false; return }
    const id = requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [loc.pathname])
  const bare = ['/links', '/card'].includes(loc.pathname) || loc.pathname.startsWith('/rsvp/')
  const immersive = bare || loc.pathname === '/universe' || loc.pathname === '/light' || loc.pathname.startsWith('/simcha/')
  return (
    <div className="grain">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[300] btn btn-primary">Skip to content</a>
      <svg aria-hidden width="0" height="0" className="absolute">
        <filter id="lg-refract" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
          <feDisplacementMap in="SourceGraphic" in2="soft" scale="38" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <NotesSweep />
      <SmoothScroll />
      <ScrollVars />
      <CursorLight />
      <ScrollToTop />
      {!bare && <Nav />}
      {!bare && <SiteSearch />}
      <main id="main" tabIndex={-1} className="min-h-[70vh] outline-none">
        {/* Suspense stays outside: the old page then remains until the new one is complete, and never a blank one in between */}
        <Suspense fallback={<div className="min-h-screen" />}>
          <PageTransition>
            <Routes location={loc}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/projects/:slug" element={<ProjectDetail />} />
              <Route path="/studio" element={<Studio />} />
              <Route path="/studio/:slug" element={<StudioItem />} />
              <Route path="/ideas" element={<Ideas />} />
              <Route path="/ideas/:slug" element={<Article />} />
              <Route path="/light" element={<Light />} />
              <Route path="/lab" element={<Lab />} />
              <Route path="/lab/:slug" element={<LabItem />} />
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/now" element={<Now />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/tools" element={<Tools />} />
              <Route path="/tools/:slug" element={<ToolPage />} />
              <Route path="/universe" element={<Universe />} />
              <Route path="/simcha" element={<Simcha />} />
              <Route path="/simcha/v/:id" element={<Simcha />} />
              <Route path="/simcha/:slug" element={<Simcha />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/account" element={<Account />} />
              <Route path="/new" element={<WhatsNew />} />
              <Route path="/rsvp/:id" element={<RsvpPage />} />
              <Route path="/links" element={<Links />} />
              <Route path="/card" element={<Card />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </main>
      {!immersive && <Footer />}
      {!immersive && <UniverseReturn />}
    </div>
  )
}

/** Microsoft Clarity and Google Analytics, when their IDs are set in Admin → Site settings. */
function OutsideAnalytics() {
  const { bundle, ready } = useSite()
  const loc = useLocation()
  const ids = bundle.settings.analytics
  useEffect(() => { if (ready) { startAnalytics(ids); analyticsPage(location.pathname) } }, [ready, ids?.clarity_id, ids?.ga_id])
  useEffect(() => { if (ready) analyticsPage(loc.pathname) }, [loc.pathname])
  return null
}

export default function App() {
  // The Etsy dashboard's own address shows the dashboard and nothing else of the site
  if (isEtsyHost(location.hostname)) return <BrowserRouter><Suspense fallback={<div className="min-h-screen" />}><EtsyPortal /></Suspense></BrowserRouter>
  return (
    <BrowserRouter>
      <SiteProvider>
        <OutsideAnalytics />
        <Routes>
          <Route path="/admin/*" element={<Suspense fallback={<div className="min-h-screen" />}><Admin /></Suspense>} />
          <Route path="*" element={<PublicSite />} />
        </Routes>
      </SiteProvider>
    </BrowserRouter>
  )
}
