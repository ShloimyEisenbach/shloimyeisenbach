/**
 * Upload files from the admin straight into the owner's Google Drive (free Drive API, no server).
 * Uses Google's browser sign-in with the narrow `drive.file` permission: the site can only see
 * files it created itself, never the rest of the Drive.
 */
declare global {
  interface Window { google?: { accounts: { oauth2: { initTokenClient: (o: Record<string, unknown>) => { requestAccessToken: (o?: Record<string, unknown>) => void } } } } }
}

let clientId: string | null | undefined
let token: { value: string; exp: number } | null = null
const FOLDER_NAME = 'ShloimyEisenbach.com'
const API = 'https://www.googleapis.com'

export async function googleClientId(): Promise<string | null> {
  if (clientId !== undefined) return clientId ?? null
  try { const r = await fetch('/api/config'); clientId = r.ok ? ((await r.json()).googleClientId ?? null) : null } catch { clientId = null }
  return clientId ?? null
}

function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true
    s.onload = () => res(); s.onerror = () => rej(new Error('Could not load Google sign-in. Check your internet connection or filter.'))
    document.head.appendChild(s)
  })
}

/** Gets a short-lived Drive token. The first time, Google shows its own sign-in and permission screen. */
export async function driveToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value
  const id = await googleClientId()
  if (!id) throw new Error('Google Drive isn’t connected yet. Add GOOGLE_CLIENT_ID in Cloudflare (see README → Google Drive uploads).')
  await loadGis()
  return new Promise((res, rej) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: (r: { access_token?: string; expires_in?: number; error?: string }) => {
        if (!r.access_token) return rej(new Error(r.error === 'access_denied' ? 'Google Drive permission was declined.' : 'Google sign-in didn’t finish.'))
        token = { value: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }
        res(token.value)
      },
      error_callback: () => rej(new Error('Google sign-in was closed before it finished.')),
    })
    client.requestAccessToken({ prompt: token ? '' : undefined })
  })
}

async function api(path: string, t: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { authorization: `Bearer ${t}`, ...(init.headers || {}) } })
  if (!r.ok) throw new Error(`Google Drive: ${(await r.json().catch(() => ({})))?.error?.message || r.statusText}`)
  return r
}

async function folderId(t: string): Promise<string> {
  const cached = localStorage.getItem('se:drive-folder')
  if (cached) {
    const r = await fetch(`${API}/drive/v3/files/${cached}?fields=id,trashed`, { headers: { authorization: `Bearer ${t}` } })
    if (r.ok && !(await r.json()).trashed) return cached
  }
  const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`)
  const found = await (await api(`/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`, t)).json()
  let id: string = found.files?.[0]?.id
  if (!id) {
    id = (await (await api('/drive/v3/files?fields=id', t, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }) })).json()).id
  }
  localStorage.setItem('se:drive-folder', id)
  return id
}

/** Uploads a file into the site's Drive folder, makes it viewable by link, and returns its share link. */
export async function uploadToDrive(file: File, onProgress?: (pct: number) => void): Promise<{ id: string; url: string }> {
  const t = await driveToken()
  const parent = await folderId(t)
  const start = await api('/upload/drive/v3/files?uploadType=resumable&fields=id', t, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': file.type || 'application/octet-stream', 'x-upload-content-length': String(file.size) },
    body: JSON.stringify({ name: file.name, parents: [parent] }),
  })
  const session = start.headers.get('location')
  if (!session) throw new Error('Google Drive didn’t accept the upload. Try again.')
  const id: string = await new Promise((res, rej) => {
    const x = new XMLHttpRequest()
    x.open('PUT', session)
    x.setRequestHeader('content-type', file.type || 'application/octet-stream')
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    x.onload = () => (x.status < 300 ? res(JSON.parse(x.responseText).id) : rej(new Error(`Google Drive upload failed (${x.status}).`)))
    x.onerror = () => rej(new Error('Upload to Google Drive was interrupted.'))
    x.send(file)
  })
  await api(`/drive/v3/files/${id}/permissions`, t, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }) })
  return { id, url: `https://drive.google.com/file/d/${id}/view` }
}

export const goesToDrive = (f: File) => /^application\/(pdf|msword|vnd\.openxmlformats|vnd\.ms-|vnd\.oasis)/.test(f.type) || /\.(pdf|docx?|xlsx?|pptx?)$/i.test(f.name)
