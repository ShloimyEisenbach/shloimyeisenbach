# Sanders Collection – Review Manager

Chrome (Manifest V3) extension that helps you use Amazon's **official Request a Review** feature for chosen ASINs, with timing rules, duplicate protection, per-account local history and CSV export. No servers, no paid services, no Amazon password. Data stays in `chrome.storage.local`.

## Two ways to work (both official)

| Mode | How it works | Needs |
|---|---|---|
| **Assisted** (default) | On Seller Central's *Request a Review* page the extension only **reads and labels** rows (green = ready, amber = waiting, grey = handled). **You** click Amazon's own button. It records your click. It never clicks for you. | Nothing |
| **API manual / automatic** | Uses Amazon's **Solicitations API** (the sanctioned automation route): checks Amazon's own eligibility, sends the request, records the result. | Free self-authorized SP-API private app (see below) |

Browser auto-clicking was deliberately **not** built: its permissibility is unverified (see `docs/COMPLIANCE.md`).

## Install
1. `scripts/build.sh` (or use the folder directly).
2. Chrome → `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this `review-manager` folder.
3. Click the extension icon → dashboard opens. Add your ASINs.
4. Open Seller Central → Orders → *Request a Review* (`/messaging/reviews`). A small panel bottom-right confirms it's active.

## Optional: SP-API setup (free)
Seller Central → Apps & Services → Develop Apps → create a private app with the *Buyer Solicitation* and *Orders* roles → self-authorize → copy LWA client ID, secret and refresh token into the dashboard → **Allow Amazon API access** → **Dry run** first.

## Features
Multiple accounts (separate ASINs, settings, history) · ASIN add/remove · timing 5–30 days after delivery · FBA + FBM · duplicate prevention by order ID · pending/sent/failed/skipped history · pause/resume · CSV export (formula-injection safe) · light/dark UI.

## Known limits (be aware)
- Seller Central's page markup is not public and changes; the page reader is heuristic and **unverified against a live account**. Use the Testing guide.
- Orders API gives *estimated* delivery dates; Amazon's eligibility check is the final gate.
- Amazon allows one request per order, so duplicate protection is keyed by order ID.
