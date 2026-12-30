# Build progress

Status of every requirement in the brief. ✅ built and tested · ☐ needs your accounts (deployment).

## Phase 1 — Foundation, homepage, navigation, design system
- ✅ Design system: black, white and silver tokens, Inter + Fraunces + Frank Ruhl (Hebrew), dark and light modes, glass surfaces, bento grids
- ✅ Signature hero: name in liquid chrome that follows the pointer, over an interactive silver flow-field background
- ✅ Smooth scrolling (Lenis), parallax hero, scroll-triggered text reveals, scroll-linked intro, pinned horizontal project gallery (GSAP)
- ✅ 3D tilt cards, magnetic buttons, animated nav with sliding pill, mobile menu, page transitions, first-visit intro
- ✅ Reduced-motion support everywhere, keyboard focus states, skip link, responsive down to 360px (no horizontal overflow on any route)
- ✅ Homepage sections: hero, intro, featured projects, free tools, creative work, current activities, interactive timeline, articles, contact
- ✅ Pages: About, Projects (+detail with gallery, video, story), Studio (masonry, filters, full-screen viewer), Ideas (+reading time, progress bar, related), Lab, Timeline, Now, Contact, 404
- ✅ Command menu (⌘K / Ctrl+K), Discovery mode, share bar with WhatsApp and QR

## Phase 2 — Database, auth, admin, CMS
- ✅ Supabase schema with 14 tables, indexes, triggers, activity log, media quota, Row Level Security
- ✅ Security tests (anon, non-admin, admin, service role) pass in CI
- ✅ Admin: login, dashboard (stats, quotas, warnings, usage, activity), articles, creative work, lab, now, projects, timeline, media library, homepage layout, site settings, toolbox, inbox
- ✅ Drafts, scheduling, preview, rich text (Tiptap), categories and tags, featured, SEO fields, slugs, visibility, drag-and-drop ordering
- ✅ Media: client-side optimization to WebP, 10 MB cap, quota enforcement, alt text, folders, unused detection, delete
- ✅ Cloudflare functions: cached content API, contact form (honeypot, timing, origin check, optional Turnstile, DB rate limit), anonymous usage counter

## Phase 3 — Event tools
- ✅ Event Countdown (themes, time zones, Hebrew labels, full screen, share link, QR, PNG)
- ✅ Digital Invitation (4 layouts, bilingual RTL, automatic Hebrew date, local photo, PNG/PDF, share link)
- ✅ Party Game (editor, JSON save/load, full-screen show, timer, vote tallies, reveal, scoring, winner celebration)
- ✅ Spinning Wheel (crypto-random, elimination, full screen, history)
- ✅ QR Code Studio (link, text, Wi-Fi, contact, email, phone, SMS; colors, logo, PNG/SVG) — verified the output scans

## Phase 4 — Remaining tools
- ✅ Seating Planner, Event Budget, Gift Exchange, Greeting Card, Certificate Maker, Photo Collage, Image Studio, PDF Studio, Memory Timeline, Digital Business Card, Decision Maker, Teleprompter, Presentation Timer, Shabbos Times, Hebrew Date Converter
- ✅ Every tool: own URL, reset, export where relevant, saved on this device; recently used tools; admin-managed templates

## Phase 5 — Universe, SEO, optimization
- ✅ Explore My Universe (Three.js constellation, auto-updates from published content, filters, zoom, select) + 2D fallback for phones and reduced motion
- ✅ Sitemap, robots.txt, canonical URLs, Open Graph image, server-injected link-preview tags for every detail page
- ✅ Code-splitting per page and per tool; supabase-js only loads in the admin

## Phase 6 — Testing and deployment
- ✅ Unit + endpoint tests (`npm test`), database security tests, CI workflow, secret-leak check
- ✅ Browser checks run during development: every route on desktop and mobile, all tool exports, admin against a mocked backend
- ✅ README with setup, deployment, domain, backup and restore; keep-alive workflow for the free Supabase plan
- ☐ Create Supabase project and run migrations
- ☐ Push to GitHub
- ☐ Connect Cloudflare Pages and set environment variables
- ☐ Connect shloimyeisenbach.com
- ☐ Live smoke test: sign in, publish a post, send a contact message

## V2 — Cinematic homepage (branch `claude/serene-brahmagupta-yvfvt5`, backup of the old site: `backup/pre-v2` = previous `main`)
- ✅ Hero: letters arrive one by one, metallic highlight sweeps the name, particles react to the pointer; pinned on scroll, the name shrinks into the nav logo, particles rush toward you, tagline appears one sentence at a time. The forced first-visit loading screen was removed.
- ✅ About: statement lights up word by word (reverses on the way up), optional monochrome portrait with parallax, lighting that follows the scroll, real counters (projects, tools, creative pieces, years on the timeline)
- ✅ Selected projects: stacking cards (pin, rise, previous card scales to 90%, dims and blurs), browser-frame mockup with screenshot or muted demo video, tags, status, 01 / 03 counter, lighting per project
- ✅ 3D laptop (Three.js, original geometry, lazy-loaded): arrives closed, opens, screen turns on with a real screenshot (or the real toolbox), camera moves into the screen; CSS 3D fallback for phones and low-powered devices
- ✅ Toolbox: glowing toolbox, tools emerge, orbit and settle into a grid; search, categories, featured, recently added, most used (real usage, needs migration 0010), live tool count
- ✅ Creative studio: two rows moving in opposite directions with scroll, hover zoom, “View” cursor, full-screen viewer
- ✅ Shloimy’s Universe: 3D solar system (7 planets → destinations set in admin), logo at the centre, Kepler-like orbits, atmospheres, star field, pointer drift, drag to turn, scroll zoom, labels, fly-to-planet then open, “Return to the universe” pill, full screen; flat fallback without WebGL / with reduced motion; /universe keeps the “everything I’ve made” map as a second view
- ✅ Timeline: glowing line draws itself, oversized years, milestones alternate sides, past ones dim, active ones light up, optional image/video per milestone
- ✅ Navigation: Projects · Studio · Free Tools · Explore ▾ · Contact; hides on scroll down, returns on scroll up, sliding active pill, thin scroll progress bar; search, discovery, sign-in and theme kept. Each menu item can be put on the main bar or in Explore (Site settings → Navigation)
- ✅ Footer: curtain reveal, “LET’S BUILD SOMETHING.” in moving metal, magnetic button, click-to-copy email, socials, live New York time, back to top, particles
- ✅ Global: cursor-following light, scroll-shifting ambient gradient, animated link underlines, counters, magnetic buttons, tilt, page transitions
- ✅ Admin → Appearance & Motion: section order/visibility, intensity, phones setting, background effects, particle density, accent + glow colours, headlines, laptop screen, project screenshots/videos, featured projects and tools, Universe destinations, live preview (desktop/phone), restore defaults
- ✅ Performance: Three.js and below-the-fold sections load on demand, canvases and 3D pause off screen and in background tabs, reduced-motion visitors get a still layout, low-powered devices get lighter effects, no horizontal overflow on any route at 390px
- ☐ Run `supabase/migrations/0010_v2_motion.sql` in Supabase (new homepage sections, timeline media, most-used tools). The site works without it; those three features switch on once it’s run.

## V3: Simpler homepage and navigation

- ✅ Homepage: hero, three destinations, featured tools, selected work, about, contact. The V2 scroll scenes are kept and switched off (Admin → Homepage & menu)
- ✅ Homepage story “Clear my mind” (src/components/mind): a 3D head full of sticky notes that sorts itself with every scroll and turns into tools, invitations, film and one clear idea. Holds the hero, the three destinations and About. Switch: Admin → Homepage & menu → Sticky-note story. Reduced motion, data saver or no WebGL: the silver S and calm sections. Models: gzip in src/assets/mind/models.bin
- ✅ V4 look: more space, larger and lighter type, a sculpted silver S (src/assets/art) and one silver object per tool (public/art, rendered in Blender)
- ✅ Main menu of five; everything else in the footer. On phones, search and a full-screen menu sit at the top
- ✅ Site search on every page (Ctrl/⌘ K): `src/lib/search.ts` ranks, `src/lib/searchWords.ts` holds the English, Hebrew and Yiddish words. Runs in the browser
- ✅ Homepage, menus and search words are stored in `site_settings.data.home` (`src/lib/home.ts`), so there's no database change
- ✅ Every tool count comes from `src/tools/count.ts`. Write `{tools}` in a text to show it
- Built-in Simcha designs show ready pictures from `public/simcha/thumb/<slug>.webp`. A new or changed built-in design needs a new picture; without one it's drawn on the spot

## New free tools (December 30, 2026)
- ✅ Guest Replies (RSVP): envelope that opens, replies in English, Hebrew and Yiddish, host's list with totals, spreadsheet and place cards
- ✅ Bencher Maker, Shabbos Sheet, Place Cards & Table Signs, sharing eight designs drawn in `src/tools/print/art.ts`
- ☐ Run `supabase/migrations/0029_rsvp.sql` in Supabase (RSVP only)
