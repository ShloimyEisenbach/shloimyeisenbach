# Amazon compliance notes

> **Status: policy text NOT yet verified by the author.** An attempt to read Amazon's help and SP-API pages on 2026-12-22 returned only a JavaScript shell (Seller Central help) or was blocked (SP-API docs), so no policy text was actually read. The design below follows rules Amazon is widely known to apply; confirm each point against the current pages before relying on it.

## Design decisions
| Requirement | Implementation |
|---|---|
| Use only the official mechanism | Assisted: you press Amazon's own *Request a Review* button. API: the Solicitations API `productReviewAndSellerFeedback` action. Nothing else (no custom emails/messages, no incentives). |
| Not disguising automation | No simulated clicks, typing, mouse movement, random delays, spoofed user-agent. Panel is visible. API calls use Amazon's rate limits and identify as an authorized app. |
| No CAPTCHA / restriction bypass | Extension disables itself on verification pages; on API 401/403/429 the run **stops** (no retry loops). |
| No filtering by satisfaction | Only ASIN, order ID, delivery date and local history are read. No ratings, feedback, messages or buyer identity. |
| Browser automation | **Not implemented**: unclear whether it is permitted; replaced by Assisted mode + API. |
| Privacy | No passwords, buyer names or addresses collected. Everything local; no external servers. API credentials stay in local storage and are sent only to Amazon hosts, with host access requested at runtime. |
| One request per order | Duplicates blocked by order ID; clearing history removes that protection. |

## To verify before production (owner action)
1. Seller Central → *Request a Review* help page: eligibility window (5–30 days), one request per order.
2. Selling Partner API Acceptable Use / Data Protection Policy and Solicitations API docs.
3. Seller Code of Conduct and Customer Reviews policies (no review manipulation, incentives, or selective solicitation).
4. Amazon's current Agent/automation policy: whether any browser automation is allowed. If not stated, keep Assisted + API only.
