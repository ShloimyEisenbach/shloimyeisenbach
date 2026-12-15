import { BotCheck, type BotCheckHandle } from '@/components/BotCheck'
import type { Session } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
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
import { TimelineAdmin, HomepageAdmin } from './Structure'
import { SettingsAdmin } from './Settings'
import { ToolsAdmin } from './ToolsAdmin'
import { Inbox } from './Inbox'
import { ImportVideos } from './ImportVideos'
import { Visitors } from './Visitors'
import { Users } from './Users'
import { setNoTrack } from '@/lib/analytics'
import { LinksCard } from './LinksCard'

const NAV: [string, string][] = [
  ['Dashboard', '/admin'], ['Visitors', '/admin/visitors'], ['Users', '/admin/users'], ['Articles', '/admin/content/article'], ['Creative work', '/admin/content/creative'], ['Lab', '/admin/content/lab'], ['Currently', '/admin/content/now'],
  ['Import videos', '/admin/import'], ['Projects', '/admin/projects'], ['Timeline', '/admin/timeline'], ['Media', '/admin/media'], ['Homepage', '/admin/homepage'], ['Links & card', '/admin/links'], ['Site settings', '/admin/settings'], ['Toolbox', '/admin/tools'], ['Inbox', '/admin/inbox'],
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

function Gate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [admin, setAdmin] = useState<boolean | null>(null)
  useEffect(() => {
    sb().auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb().auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setAdmin(null); return }
    sb().rpc('is_admin').then(({ data }) => { setAdmin(Boolean(data)); if (data) setNoTrack(true) })
  }, [session])
  if (session === undefined || (session && admin === null)) return <div className="grid min-h-screen place-items-center muted">Checking access…</div>
  if (!session) return <Login />
  if (!admin) return (
    <div className="wrap grid min-h-screen place-items-center text-center">
      <div><h1 className="h3">This account isn’t an administrator</h1><p className="mt-2 muted">Signed in as {session.user.email}.</p><button className="btn btn-ghost mt-6" onClick={() => sb().auth.signOut()}>Sign out</button></div>
    </div>
  )
  return <Layout email={session.user.email || ''} />
}

function Login() {
  const [captcha, setCaptcha] = useState('')
  const [needCheck, setNeedCheck] = useState(false)
  const check = useRef<BotCheckHandle>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (attempts >= 5) { setErr('Too many attempts. Wait a minute and try again.'); setTimeout(() => setAttempts(0), 60000); return }
    if (needCheck && !captcha) { setErr('Complete the “are you human” check first.'); return }
    setBusy(true); setErr('')
    const { error } = await sb().auth.signInWithPassword({ email, password, options: captcha ? { captchaToken: captcha } : undefined })
    setBusy(false)
    if (error) { setAttempts((a) => a + 1); setErr(/captcha/i.test(error.message) ? 'The “are you human” check failed. Try again.' : 'Email or password is incorrect.'); check.current?.reset() }
  }
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm">
        <div className="display chrome-text text-5xl">Admin</div>
        <p className="mt-2 muted">Sign in to manage ShloimyEisenbach.com.</p>
        <div className="mt-8 grid gap-4">
          <label className="field">Email<input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="field">Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <BotCheck ref={check} action="admin-login" onState={(req, t) => { setNeedCheck(req); setCaptcha(t) }} />
          {err && <p role="alert" className="text-sm text-red-500">{err}</p>}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </div>
  )
}

function Layout({ email }: { email: string }) {
  const { theme, toggle } = useTheme()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const section = [...NAV].reverse().find(([, p]) => loc.pathname === p || (p !== '/admin' && loc.pathname.startsWith(p)))?.[0] ?? 'Admin'
  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className={cn('fixed inset-y-0 left-0 z-40 w-[270px] overflow-y-auto border-r hairline bg-[var(--bg)] p-4 pb-40 transition-transform md:w-[240px] md:sticky md:top-0 md:h-screen md:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <Link to="/admin" className="block px-3 py-2 text-lg font-[650] tracking-[-0.03em]">Shloimy <span className="muted font-[450]">Admin</span></Link>
        <nav className="mt-4 grid gap-0.5" onClick={() => setOpen(false)}>
          {NAV.map(([l, p]) => <NavLink key={p} to={p} end={p === '/admin'} className={({ isActive }) => cn('rounded-xl px-3 py-2 text-[15px] transition-colors', isActive ? 'bg-[var(--surface-2)] font-medium' : 'muted hover:text-[var(--fg)]')}>{l}</NavLink>)}
        </nav>
        <div className="absolute inset-x-4 bottom-4 grid gap-2 text-sm">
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
            <Route path="settings" element={<SettingsAdmin />} />
            <Route path="tools" element={<ToolsAdmin />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="import" element={<ImportVideos />} />
            <Route path="visitors" element={<Visitors />} />
            <Route path="users" element={<Users />} />
            <Route path="links" element={<LinksCard />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}
