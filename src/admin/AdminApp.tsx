import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import { initSupabase, sb } from '@/lib/supabase'
import { useTheme } from '@/lib/theme'
import { useMeta } from '@/lib/meta'
import { cn } from '@/lib/utils'
import { IconMenu, IconMoon, IconSun, IconExternal } from '@/components/Icons'
import { useLocation } from 'react-router-dom'
import { ToastProvider } from './ui'
import { Dashboard } from './Dashboard'
import { ContentList, ContentEditor } from './Content'
import { ProjectList, ProjectEditor } from './Projects'
import { MediaLibrary } from './Media'
import { TimelineAdmin } from './Structure'
import { HomepageAdmin } from './Homepage'
import { SettingsAdmin } from './Settings'
import { AppearanceAdmin } from './Appearance'
import { ToolsAdmin } from './ToolsAdmin'
import { Inbox } from './Inbox'
import { ImportVideos } from './ImportVideos'
import { Visitors } from './Visitors'
import { EtsyAdmin } from './Etsy'
import { TargetAdmin } from './Target'
import { Users } from './Users'
import { CommentsAdmin } from './CommentsAdmin'
import { Security } from './Security'
import { CodeStep, Login } from './SignIn'
import { setNoTrack } from '@/lib/analytics'
import { LinksCard } from './LinksCard'
import { SimchaAdmin, SimchaDesigner } from './SimchaAdmin'

const NAV: [string, string][] = [
  ['Dashboard', '/admin'], ['Etsy', '/admin/etsy'], ['Target', '/admin/target'], ['Visitors', '/admin/visitors'], ['Users', '/admin/users'], ['Comments', '/admin/comments'], ['Security', '/admin/security'], ['Articles', '/admin/content/article'], ['Creative work', '/admin/content/creative'], ['Lab', '/admin/content/lab'], ['Currently', '/admin/content/now'],
  ['Import videos', '/admin/import'], ['Projects', '/admin/projects'], ['Timeline', '/admin/timeline'], ['Media', '/admin/media'], ['Homepage & menu', '/admin/homepage'], ['Appearance & Motion', '/admin/appearance'], ['Links & card', '/admin/links'], ['Site settings', '/admin/settings'], ['Toolbox', '/admin/tools'], ['Simcha Studio', '/admin/simcha'], ['Inbox', '/admin/inbox'],
]

export default function AdminApp() {
  useMeta('Admin')
  useEffect(() => {
    const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m)
    return () => m.remove()
  }, [])
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => { initSupabase().then((c) => setOk(!!c)) }, [])
  if (ok === null) return <div className="grid min-h-screen place-items-center muted">Connecting…</div>
  if (!ok) return <SetupNeeded />
  return <ToastProvider><Gate /></ToastProvider>
}

function SetupNeeded() {
  return (
    <div className="wrap grid min-h-screen place-items-center">
      <div className="max-w-xl">
        <h1 className="h2">Connect Supabase to use the admin</h1>
        <p className="mt-4 muted">The site is running on its built-in starter content. To manage content, add <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> to the Cloudflare variables (see README → “Supabase setup”).</p>
        <Link to="/" className="btn btn-primary mt-8">Back to the site</Link>
      </div>
    </div>
  )
}

/** Marks this browser as the owner's, so the site's automatic blocking never blocks it (and unblocks it if needed). */
function trustThisBrowser() {
  sb().auth.getSession().then(({ data }) => {
    const t = data.session?.access_token
    if (t) fetch('/api/admin/trust', { method: 'POST', headers: { authorization: `Bearer ${t}` } }).catch(() => {})
  })
}

function Gate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [needCode, setNeedCode] = useState<boolean | null>(null)
  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb().auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setAdmin(null); setNeedCode(null); return }
    // Login code turned on: ask for it before anything else
    sb().auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      const need = data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
      setNeedCode(need)
      if (!need) sb().rpc('is_admin').then(({ data: a, error }) => {
        // An error here means the sign-in is no longer valid (for example after a password change): start over
        if (error) { try { sessionStorage.setItem('se:admin-expired', '1') } catch { /* */ } sb().auth.signOut({ scope: 'local' }); return }
        setAdmin(Boolean(a)); if (a) { setNoTrack(true); trustThisBrowser() }
      })
    })
  }, [session])
  if (session && needCode) return <CodeStep />
  if (session === undefined || (session && (needCode === null || admin === null))) return <div className="grid min-h-screen place-items-center muted">Checking access…</div>
  if (!session) return <Login title="Admin" lede="Sign in to manage ShloimyEisenbach.com." />
  if (!admin) return (
    <div className="wrap grid min-h-screen place-items-center text-center">
      <div><h1 className="h3">This account isn’t an administrator</h1><p className="mt-2 muted">Signed in as {session.user.email}.</p><button className="btn btn-ghost mt-6" onClick={() => sb().auth.signOut()}>Sign out</button></div>
    </div>
  )
  return <Layout email={session.user.email || ''} />
}

function Layout({ email }: { email: string }) {
  const { theme, toggle } = useTheme()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const section = [...NAV].reverse().find(([, p]) => loc.pathname === p || (p !== '/admin' && loc.pathname.startsWith(p)))?.[0] ?? 'Admin'
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className={cn('fixed inset-y-0 left-0 z-40 flex w-[270px] flex-col overflow-y-auto border-r hairline bg-[var(--bg)] p-4 pb-0 transition-transform md:w-[240px] md:sticky md:top-0 md:h-screen md:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <Link to="/admin" className="block px-3 py-2 text-lg font-[650] tracking-[-0.03em]">Shloimy <span className="muted font-[450]">Admin</span></Link>
        <nav className="mt-4 grid gap-0.5" onClick={() => setOpen(false)}>
          {NAV.map(([l, p]) => <NavLink key={p} to={p} end={p === '/admin'} className={({ isActive }) => cn('rounded-xl px-3 py-2 text-[15px] transition-colors', isActive ? 'bg-[var(--surface-2)] font-medium' : 'muted hover:text-[var(--fg)]')}>{l}</NavLink>)}
        </nav>
        <div className="sticky bottom-0 -mx-4 mt-auto grid gap-2 border-t hairline bg-[var(--bg)] px-4 pb-4 pt-3 text-sm">
          <div className="truncate px-3 muted">{email}</div>
          <div className="flex gap-2">
            <a href="/" target="_blank" className="btn btn-ghost btn-sm flex-1">View site</a>
            <button className="btn-icon" onClick={toggle} aria-label="Toggle theme">{theme === 'dark' ? <IconSun /> : <IconMoon />}</button>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={async () => { await sb().auth.signOut(); nav('/admin') }}>Sign out</button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0">
        <div className="sticky top-0 z-20 flex items-center gap-2 border-b hairline bg-[var(--bg)]/85 px-3 py-2.5 backdrop-blur md:hidden">
          <button className="btn-icon" onClick={() => setOpen(true)} aria-label="Open menu"><IconMenu /></button>
          <span className="min-w-0 flex-1 truncate text-center text-[15px] font-[620]">{section}</span>
          <a href="/" target="_blank" className="btn-icon" aria-label="View site"><IconExternal /></a>
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-5 md:px-10 md:py-10 md:pb-10">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="content/:type" element={<ContentList />} />
            <Route path="content/:type/:id" element={<ContentEditor />} />
            <Route path="projects" element={<ProjectList />} />
            <Route path="projects/:id" element={<ProjectEditor />} />
            <Route path="timeline" element={<TimelineAdmin />} />
            <Route path="media" element={<MediaLibrary />} />
            <Route path="homepage" element={<HomepageAdmin />} />
            <Route path="appearance" element={<AppearanceAdmin />} />
            <Route path="settings" element={<SettingsAdmin />} />
            <Route path="tools" element={<ToolsAdmin />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="import" element={<ImportVideos />} />
            <Route path="visitors" element={<Visitors />} />
            <Route path="etsy" element={<EtsyAdmin />} />
            <Route path="target" element={<TargetAdmin />} />
            <Route path="users" element={<Users />} />
            <Route path="comments" element={<CommentsAdmin />} />
            <Route path="security" element={<Security />} />
            <Route path="links" element={<LinksCard />} />
            <Route path="simcha" element={<SimchaAdmin />} />
            <Route path="simcha/t/:slug" element={<SimchaDesigner />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
