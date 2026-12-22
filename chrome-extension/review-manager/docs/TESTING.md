# Testing

## Automated
```bash
node --test tests/core.test.mjs
```
Covers timing (5–30 days), duplicates, CSV safety, per-ASIN stats, row parsing, and the SP-API runner against a mocked Amazon (dry run, ineligible, 429 stop).

## Manual (Assisted mode) – do with one real ASIN
1. Load unpacked; add one ASIN; set days to 7.
2. Open *Request a Review*. Expect the bottom-right panel and coloured outlines. If it says "0 orders read", the page markup differs: report it (nothing else is affected).
3. Click Amazon's own button on a green row. Expect a **pending** history row, then **sent** after ~4 s. Press **Mark sent/Failed** if it stays pending.
4. Reload: that order is outlined grey ("Handled"). Pause → panel says paused, no recording.
5. Dashboard → Export CSV; open in a spreadsheet.
6. Second account: **+ Account**, switch; histories are separate.

## Manual (API) – start safe
Allow API access → **Dry run** (sends nothing; lists would-send count and shows rows as pending "dry run") → check against Seller Central → **Run now** with *Max per run* = 1.
