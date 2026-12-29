# Working on ShloimyEisenbach.com

## How publishing works
- `main` is the live site. Every push to `main` makes Cloudflare (Workers Builds, Worker name `shloimyeisenbach`) build and deploy automatically in about 1–2 minutes.
- Live URLs: https://shloimyeisenbach.com (once the domain is active) and https://shloimyeisenbach.shloimyeisenbach.workers.dev

## The owner's workflow
1. Shloimy asks for changes. Make them locally, run `npm run check` (typecheck, tests, build), and show him what changed (screenshots for visual changes).
2. **Do not push to `main` until he says "publish"** (or "push it live", "deploy", etc.). Until then, keep the work committed on a local branch, or push it to a `draft` branch if it needs to survive the session.
3. When he says publish: merge into `main`, push, then confirm the deploy by opening the live site, and tell him what went live.
4. If the build or checks fail, don't push. Explain what failed and fix it first.

## Content vs code
- Articles, projects, creative work, timeline, homepage sections, bio, links and tool settings live in Supabase and are edited at `/admin`. They go live within ~2 minutes without a code deploy.
- Design, layout, pages and tools are code in this repository and need a publish.

## Project notes
- React + TypeScript + Vite + Tailwind 4. Server code: `functions/` (handlers) wrapped by `worker/index.ts` for the Worker.
- Runtime variables are set on the Worker in Cloudflare: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SITE_URL`, secret `SUPABASE_SERVICE_ROLE_KEY`. Never commit keys.
- Database schema: `supabase/migrations/`. Schema changes must be run in the Supabase SQL editor as a new migration file; tell Shloimy to run it.
- Cilo and shadcn parts are installed files in `src/components/cilo` and `src/components/ui` (add more with the `cilo` skill). Their glass look is in `src/styles/cilo.css`; change it there, not in the installed files. `shadcn add` with `--overwrite` replaces `src/lib/utils.ts`: restore it with `git checkout`.
- Everything must stay free to run: no paid APIs or services.
