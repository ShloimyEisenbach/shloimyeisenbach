# ShloimyEisenbach.com

Personal website, creative portfolio, free online toolbox and private CMS for Shloimy Eisenbach.

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS 4, Motion, Lenis, Three.js (only on `/universe`)
- **Hosting:** Cloudflare Pages (free) with Pages Functions for `/api/*`, the sitemap and link previews
- **Data:** Supabase free plan: Postgres with Row Level Security, admin login, and 1 GB of media storage
- **Tools:** run entirely in the visitor’s browser. Files, photos and guest lists never reach a server.

Expected monthly cost: **$0**. Nothing in the project needs a credit card: no paid APIs, email services, AI, SMS or video processing.

---

## What’s inside

| Area | Path |
|---|---|
| Public pages | `/`, `/about`, `/projects`, `/studio`, `/ideas`, `/lab`, `/timeline`, `/now`, `/contact`, `/universe` |
| Toolbox (20 tools) | `/tools`, `/tools/<slug>` |
| Admin | `/admin` |
| Server functions | `functions/` (contact form, anonymous usage counts, cached content, sitemap, link-preview tags) |
| Database | `supabase/migrations/0001_init.sql`, `supabase/seed.sql` |
| Tests | `tests/` (unit + endpoint), `supabase/tests/rls_test.sql` (security) |

Tools: Event Countdown, Digital Invitation, Party Game, Seating Planner, Event Budget, Spinning Wheel, Gift Exchange, Greeting Card, Certificate Maker, Photo Collage, Image Studio, PDF Studio, Memory Timeline, QR Code Studio, Digital Business Card, Decision Maker, Teleprompter, Presentation Timer, Shabbos Times, Hebrew Date Converter.

The site works before Supabase is connected. It shows built-in starter content (`src/lib/seed.ts`), and every tool works fully.

---

## 1. Run it on your computer

Requirements: [Node.js 20 or newer](https://nodejs.org).

```bash
npm install
cp .env.example .env      # fill in later, after step 2
npm run dev               # http://localhost:5173
```

Useful commands:

```bash
npm run check       # typecheck + tests + production build (what CI runs)
npm test            # unit and endpoint tests
npm run build       # production build into dist/
npm run pages:dev   # run the built site with the Cloudflare functions locally (needs .dev.vars)
```

---

## 2. Supabase setup (database, login, media)

1. Go to [supabase.com](https://supabase.com) → **New project**. Pick the **Free** plan, a strong database password (save it in your password manager) and the region closest to you.
2. When it’s ready, open **SQL Editor → New query**. Paste the whole of `supabase/migrations/0001_init.sql` and click **Run**.
3. New query again: paste `supabase/seed.sql` and **Run**. This loads the starter content, which you can edit later.
4. **Authentication → Sign In / Providers → Email**: keep Email enabled. Then go to **Authentication → Settings** and turn **off “Allow new users to sign up”**. This means nobody can create an account on your project.
5. **Authentication → Users → Add user → Create new user**: enter your email and a strong password. Tick **Auto Confirm User**.
6. Back in **SQL Editor**, run this with your email:
   ```sql
   select public.make_admin('you@example.com');
   ```
   Only accounts listed in `admin_profiles` can change anything. The database enforces this, not just the website.
7. **Project Settings → API** (or **API Keys**): copy
   - the **Project URL**
   - the **anon / publishable** key, which is public and safe in the browser
   - the **service_role / secret** key, which is **private**. It goes only into Cloudflare as a secret. Never put it in a `VITE_` variable or commit it.

Put the first two in `.env` for local development:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ... (or sb_publishable_...)
```

Restart `npm run dev`, open `http://localhost:5173/admin` and sign in.

---

## 3. GitHub

```bash
git init            # already done if you received this repository as a git folder
git add -A
git commit -m "Initial commit"
```

On github.com, create a new **private** repository (no README). Then:

```bash
git remote add origin https://github.com/<you>/shloimyeisenbach.git
git branch -M main
git push -u origin main
```

`.env`, `.dev.vars` and `node_modules` are git-ignored. GitHub Actions runs `CI` on every push: typecheck, tests, build, a check that no secret ended up in the bundle, and the database security tests.

---

## 4. Cloudflare (hosting)

The project deploys as a Cloudflare **Worker with static assets** (`wrangler.toml`). The same code also works as a Pages project (`functions/`).

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Import a repository** → choose the repository.
2. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. The Worker name must be `shloimyeisenbach` (or change `name` in `wrangler.toml` to match).
3. Worker → **Settings → Variables and Secrets** (runtime):

   | Name | Value | Type |
   |---|---|---|
   | `SUPABASE_URL` | your Project URL | Text |
   | `SUPABASE_ANON_KEY` | anon / publishable key | Text |
   | `SITE_URL` | `https://shloimyeisenbach.com` | Text |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key | **Secret** |
   | `TURNSTILE_SECRET_KEY` | optional | **Secret** |
   | `ETSY_KEYSTRING` | optional, from your Etsy app (see 4b) | **Secret** |
   | `ETSY_SHARED_SECRET` | optional, from your Etsy app (see 4b) | **Secret** |

   The browser gets the Supabase URL and anon key from `/api/config`, so no build-time variables are needed. Setting `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` / `VITE_TURNSTILE_SITE_KEY` as **build** variables also works.
4. Deploy. The site is live at `https://shloimyeisenbach.<your-subdomain>.workers.dev`.

Every push to `main` redeploys automatically. The free plan allows 100,000 Worker requests a day. Static files are served without running the Worker; only `/api/*`, the sitemap and detail pages use it.

### Optional: spam protection with Turnstile (free)

The contact form already has a hidden honeypot field, a typing-time check, link limits and rate limits (3 messages per hour per visitor, 200 per day in total). For stronger protection, go to Cloudflare → **Turnstile → Add widget**, add your domain, choose **Managed** mode, and put the site key and secret key into the two variables above.

### 4b. Etsy shop connection (optional)

1. Run `supabase/migrations/0017_etsy_connection.sql` in the Supabase SQL Editor.
2. In your Etsy app's settings, add the callback URL `https://shloimyeisenbach.com/api/etsy/callback`. It must match exactly, with no slash at the end. `SITE_URL` must be `https://shloimyeisenbach.com`.
3. In Cloudflare, add `ETSY_KEYSTRING` and `ETSY_SHARED_SECRET` as **Secrets** and deploy.
4. Open `/admin/settings` on the main domain, find **Etsy shop**, and press **Connect Etsy**.

The site asks Etsy for permission to read orders, listings and shop details, and to edit listings (not delete them). The tokens are kept in a table that only the server can open, and are renewed whenever the site uses the connection or you open Site settings. Etsy ends a connection that hasn't been renewed for about 90 days; then press **Connect again**.

**Database for everything below, in one go.** After 0017 and 0018, paste all of `supabase/setup_etsy.sql` into the Supabase SQL Editor and press Run. It holds the migrations 0019 to 0026, so the steps below that ask for one of those are then done. It changes everything or nothing, and is safe to run again. Don't run 0018 again afterwards: that puts back its 180-day limit on orders.

**Orders and listings sync.** Run `supabase/migrations/0018_etsy_sync.sql` too, after 0017. Once Etsy is connected, a timer (`[triggers]` in `wrangler.toml`) copies orders and listings into Supabase every 2 hours, starting on even hours UTC. Within that hour it tries again every 10 minutes until the copy is complete, so a big first import or a failed try catches up by itself. Run `supabase/migrations/0021_etsy_year.sql` as well: it keeps a year of orders (370 days) instead of 180 days, and the sync then copies the older ones in, newest first. It never stores buyer names, emails, addresses or messages. Etsy's terms don't allow showing listing details older than 6 hours or other data older than 24 hours, so the database hides rows past that until the sync works again; `etsy_sync_status` says when it last ran and what went wrong. The owner can also press **Sync now** on the Etsy dashboard; it skips anything copied in the last 5 minutes and never overlaps another run. Disconnecting Etsy deletes the copied data.

**Ad costs.** Run `supabase/migrations/0022_etsy_ads.sql` after 0019. The sync then also copies what Etsy charged for Etsy Ads and Offsite Ads from the shop's payment account (180 days, nothing else from that account), and the dashboard's **Ads** tab shows it. Etsy's API has no ad views, clicks or sales from Etsy Ads. Until this file has been run, the sync skips ads.

**Emails to the printing company (optional).** On the Etsy dashboard, **Printer** lists every paid order with a personalization. You check the email, add the shipping label (PDF, PNG or JPG) and press Send. Nothing is sent by itself, and it is off until you switch it on; only orders placed after that are listed. The personalization text is read from Etsy when needed and the label is passed straight on, so neither is stored. To set it up:

1. In Cloudflare, open **Compute > Email Service > Email Sending**, choose **Onboard Domain** and pick `shloimyeisenbach.com`.
2. Under **Email Routing > Destination Addresses**, add the printing company's address and your own (for test emails). Each gets an email from Cloudflare with a link that its owner has to press once. Sending to addresses confirmed this way is free; any other address needs Cloudflare's paid plan.
3. Run `supabase/migrations/0023_etsy_printer.sql` in the Supabase SQL Editor.
4. Open **Printer** on the Etsy dashboard, fill in the address, send yourself a test, then switch it on.

### 4c. Etsy dashboard for managers (optional)

The dashboard has its own address, `https://shop.shloimyeisenbach.com` (set in `src/lib/etsyHost.ts`). The same Worker serves it, but there it shows only the dashboard. Managers are not admins: the database lets them read the copied Etsy tables and nothing else, and the server lets them change listings only if you allow it for that person.

1. Run `supabase/migrations/0019_etsy_managers.sql` in the Supabase SQL Editor, after 0017 and 0018.
2. In Cloudflare, open **Workers & Pages → shloimyeisenbach → Domains → + Add Domain**, enter `shop.shloimyeisenbach.com`, and under **Enable for** choose **Production and Preview**. (With only Preview, the address shows “There is nothing here yet”.) Cloudflare creates the DNS record and certificate. Leave `SITE_URL` as it is.
3. In Supabase, open **Authentication → URL Configuration** and add `https://shop.shloimyeisenbach.com/` to **Redirect URLs**, so invite and password emails open the dashboard.
4. Invite people at `/admin/settings` on the main domain, under **Etsy managers**. Connecting Etsy itself also stays there.
5. Run `supabase/migrations/0020_etsy_edit_log.sql`, after 0019. It records every listing edit (who, what and when), which you can read in **Site settings → Listing edits**. Until it has been run, managers can't edit listings.

A price change of 30% or more needs an extra confirmation from you, and is refused for managers, also when it's split into smaller steps within a day. The number is `BIG_PRICE` in `functions/_etsy-listings.ts` and `src/admin/etsy/data.ts`. Everyone can protect their sign-in with an authenticator app through **Login code** at the top of the dashboard, and the manager list shows who has.

---

### 4d. Etsy to-dos and workflows (optional)

Run `supabase/migrations/0024_etsy_todos.sql`, after 0019, then `0025_etsy_private_todos.sql` and `0026_etsy_todo_extras.sql` right after it. (`setup_etsy.sql` holds all three. Never run 0024 alone again later: it opens the lists to the whole team until 0025 and 0026 are run once more.) They add the **To-dos** view to the Etsy dashboard. To-dos and workflows are private: a manager, also one who can only look at listings, sees and changes only their own. You see everyone's, and only you can give a to-do to somebody else. A to-do nobody has been given is visible to you alone. The database enforces all of this.

Workflows create to-dos when a new order or a new personalized order comes in, when an order has to ship soon, when a listing runs low, or on set days of the week. A manager's workflow makes to-dos for that manager only. They run in the database after every sync (`functions/_etsy-after-sync.ts` calls `etsy_run_workflows`), act once per order or listing, and never change the Etsy shop or message anyone. Finished to-dos are removed after 90 days.

**Comments** on a to-do are between you and the person it is for. If you give it to somebody else, that person sees only what is written afterwards. **Who finished what** is a page for you alone. The **calendar** under Orders shows the ship-by dates of all open orders to everyone, and to-dos only to those who may see them.

**Reminder emails.** Under **To-dos → My settings** everyone can switch on an email with their own to-dos, and choose which ones, the time and the days. It is off until they do. An hourly timer sends them (`functions/_etsy-reminders.ts`), at most one per person per day, from `reminders@shloimyeisenbach.com`. They use the same free Cloudflare sending as the emails to the printing company, so do step 1 there once, and add **every manager's address** under **Email Routing > Destination Addresses**. Each manager then presses the link in Cloudflare's email once, and can check it with **Send me a test**.

### 4e. Target ads (optional)

Run `supabase/migrations/0027_target_ads.sql`. It adds **Target** to the admin, for the owner only: sales from ads, ad spend, return on ad spend (ROAS) and campaigns, for full days up to yesterday.

Numbers come in two ways. **Import a report** reads a CSV downloaded from Target, in the browser, and shows what it understood before saving. The **Chrome extension** (kept outside this repository) sends yesterday's total once a day to `/api/target/ingest`, with a key made on the page. Only the key's fingerprint is stored, and it can do nothing but add one day's total. When a day has both, the one read last counts.

### 4f. Nestl on Amazon (optional)

Run `supabase/migrations/0028_amazon.sql`. It adds **Nestl on Amazon** beside the Etsy dashboard on `shop.shloimyeisenbach.com`, for the owner only: today's tasks, sales, Sponsored Products and competitor prices for up to five products.

It works with uploads alone: **Upload a report** takes the sales, ads and competitor price CSVs and says what it understood before saving. The **daily sync** starts at 7:00 a.m. New York time once Seller Central and Amazon Ads are connected in **Setup**. Sales, ads and prices run and retry separately until 1:00 p.m. (`functions/_amazon-sync.ts`). Keys are stored in Supabase, where only the server can read them. Seller Central's client secret must be replaced every 180 days, and Amazon Ads asks for a new approval every year. Amazon has announced the end of the Ads reporting version used here for June 30, 2027.

## Google Drive uploads (free)

PDFs and documents uploaded in the admin go straight to a **ShloimyEisenbach.com** folder in your Google Drive and are shared as “Anyone with the link”. The site only gets permission to see files it created itself (`drive.file`).

1. [console.cloud.google.com](https://console.cloud.google.com) → create a project (no billing needed).
2. **APIs & Services → Library → Google Drive API → Enable.**
3. **OAuth consent screen** (Google Auth Platform → Branding/Audience): External, app name, your email; under **Audience → Test users** add your Gmail.
4. **Clients → Create client → Web application.** Authorized JavaScript origins: `https://shloimyeisenbach.com` and `https://www.shloimyeisenbach.com`. No redirect URI needed.
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into the Worker variable `GOOGLE_CLIENT_ID` (Text, not secret — it is public by design).

The first upload opens Google’s sign-in; later uploads in the same session go straight through.

## 5. Custom domain

1. Cloudflare Pages project → **Custom domains → Set up a custom domain** → `shloimyeisenbach.com`, and also `www.shloimyeisenbach.com`.
2. If the domain is registered elsewhere, Cloudflare shows you either nameservers to switch to (recommended, and free) or a CNAME record to add at your registrar. Follow the on-screen steps. HTTPS certificates are issued automatically.
3. To send `www` to the main domain: **Rules → Redirect Rules → Create** with “Hostname equals `www.shloimyeisenbach.com`” and a dynamic redirect to `concat("https://shloimyeisenbach.com", http.request.uri.path)` (301).
4. In Supabase → **Authentication → URL Configuration**, set **Site URL** to `https://shloimyeisenbach.com`.
5. If your domain is different, update `SITE_URL` in Cloudflare and the `Sitemap:` line in `public/robots.txt`.

---

## 6. Keep Supabase awake (free plan)

Supabase pauses free projects after 7 days without activity. The site keeps working while it’s paused: visitors get the last published content from Cloudflare’s cache, and all tools keep running. To prevent pauses, add two **repository secrets** in GitHub (**Settings → Secrets and variables → Actions**): `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The `Keep Supabase awake` workflow then reads the content once every three days. If the project is ever paused, click **Restore** in the Supabase dashboard.

---

## 7. Using the admin

Open `/admin` and sign in.

- **Dashboard:** content counts, unread messages, storage and database use against the free limits, the most-used tools (anonymous counts), and recent activity.
- **Articles / Creative work / Lab / Currently:** create, edit, preview, publish, schedule or unpublish. Set the URL, cover, tags, SEO text and visibility (public, unlisted or private), and add a “Behind the creation” story. Drag to reorder.
- **Projects:** the same, plus gallery, video, technologies, launch date and status.
- **Homepage & menu** (hero, announcement, the three destinations, section order, featured tools and work, menus, search words; a private draft with a live preview until you press Publish), **Timeline**, **Site settings** (bio, links, accounts, analytics, accent color, storage limit), **Toolbox** (turn tools on or off, feature them, rename them, add instructions, set daily limits, manage templates) and **Inbox**.

Changes appear on the live site within about two minutes, because published content is cached at the edge to save requests.

**Media:** uploads are resized to 2400px and converted to WebP in your browser before upload. Each file can be up to 10 MB. Uploads are refused once you reach the limit set in Site settings (default 800 MB of the free 1 GB). For long videos and music, paste a YouTube, Vimeo, Spotify or SoundCloud link instead of uploading.

**Templates:** in a tool (Countdown, Invitation, Greeting Card, Certificate, Party Game or Business Card), set it up how you want and click **Copy settings**. Then in Admin → Toolbox → **New template**, paste the settings. The template appears for every visitor in that tool’s Templates menu.

**Adding a new custom tool** (code): create `src/tools/<slug>/<Name>.tsx` with a default-exported component built from the helpers in `src/tools/kit.tsx`. Add it to `TOOLS` in `src/tools/registry.ts` and to `TOOL_TITLES` in `src/tools/slugs.ts`. A unit test checks that the two lists match.

---

## 8. Backup and restore

The free plan doesn’t include downloadable backups, so the project includes its own.

**Back up** (requires PostgreSQL client tools and `curl`):

```bash
SUPABASE_DB_URL="postgresql://postgres.<ref>:<db-password>@<pooler-host>:5432/postgres" \
SUPABASE_URL="https://<ref>.supabase.co" \
./scripts/backup.sh
```

Copy the connection string from Supabase → **Connect → Session pooler**. This writes `backups/<date>/schema.sql`, `data.sql` and every media file. The files hold private data, so keep them out of Git (`backups/` is ignored) and out of shared folders. The Etsy sign-in is left out on purpose: after a restore, connect Etsy again.

**Restore** into a new or empty project:

1. Run `supabase/migrations/0001_init.sql` in the SQL editor.
2. `psql "$SUPABASE_DB_URL" -f backups/<date>/data.sql`
3. Upload the `media/` folder into the `media` bucket (Storage → media → Upload folder), keeping the same paths.
4. Create your user and run `select public.make_admin('you@example.com');` again.

Content is also easy to export at any time: every table can be downloaded as CSV from the Supabase Table Editor.

---

## Security model

- Public visitors can **read only published, non-private content**. This is enforced by Postgres Row Level Security and tested in `supabase/tests/rls_test.sql`.
- Only users listed in `admin_profiles` can write. Signups are disabled, and there is no way to promote yourself.
- The service-role key exists only as a Cloudflare secret, used by the contact and usage functions. It never reaches the browser, and CI fails if it shows up in the build.
- Rich text is sanitized with DOMPurify before it is shown. Only trusted embed hosts are allowed as iframes.
- Strict Content Security Policy and security headers are set in `public/_headers` and in function responses.
- Contact form protection: same-origin check, honeypot, timing check, validation, optional Turnstile, and database rate limits using a hashed IP (the raw IP is never stored).
- Uploads are limited to allowed MIME types and 10 MB at the storage bucket, with a database quota trigger on top.
- Usage statistics are anonymous daily counts per tool or page. There are no cookies, IDs or IPs.

## Zero-cost checklist

- No paid API, email, SMS, AI or video service anywhere in the code.
- Tools process everything locally. Small creations are shared inside the link itself, in the `#d=` fragment, which is never sent to a server. Large creations are downloaded as files.
- Share links strip uploaded photos and warn people not to include private details.
- Published content is fetched with one database call, then cached at the edge for 2 minutes, plus a 30-day “last good copy” fallback.
- If Supabase is unreachable, over quota or paused, the site falls back to cached content and then to the built-in starter content, and every tool keeps working.
- Cloudflare and Supabase free plans don’t auto-upgrade. Neither needs a payment method for this setup.
