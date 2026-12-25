# Ad Active and Billing review patch — 25 Dec 2026

Code-only review update to the existing WhaleBuddy review branch. No production deployment or real account data.

## Frontend
- Header order: TikTok, Meta, Ad Active, Billing, Organic Content, then existing pages; keyboard/hover states and responsive menu.
- Focused Accounts persist per signed-in user and browser. Unloaded reports do not erase selected accounts.
- Inactive work status (red unresolved, green resolved) is a local work marker, not the TikTok delivery state. Filters only apply to Inactive; a later verified event can reopen work.
- Selected Watchlist rows can request explicit read-only delivery diagnoses. Unknown or partial results remain labeled; no automatic scan of all accounts.
- Billing lists accessible accounts with email-alert category filters, distinct account counts, explicit unavailable live billing values. Per-kind counts may overlap; no bulk finance API calls.

## Backend staging apply
Apply after the Performance/Creator/Overview/Data Health staged API patches in the existing review sequence (see PERFORMANCE_CREATIVE_OVERVIEW_REVIEW.md). The new incremental patch changes the performance route and adds four service/test files. Use git apply --check --unidiff-zero against that exact staging API before applying. No database migration. Keep existing admin authentication, server advertiser allowlist and read-only MCP scope.
The route reads an optional private normalized alert snapshot via WB_MAC_EMAIL_ALERTS_FILE; do not commit the file. Shape: {syncedAt: ISO UTC, alerts: [{advertiserId: string, kind: budget_90 | budget_exhausted | balance_low | balance_exhausted | payment_failed, receivedAt: ISO UTC, messageId: string}]}. The ingestion worker must verify sender authentication, explicit event and exact single advertiser ID; reject portfolio-only identifiers, deduplicate, atomically replace only on complete successful checks and retain 24h. Only normalized metadata, never raw mail, credentials or customer mappings. Account status from email is historical, not a live balance. No ingestion credentials or worker deployment included.
Direct Billing is gated by existing WB_MAC_BILLING_PILOT setting and authorized finance access. Keep it disabled unless authorized. Cloud/mobile operation independent of Mac requires a separate deployed server-side ingestion worker/storage; current local preview and browser preferences do not imply cloud synchronization.

## Verification
Frontend TypeScript and 576 tests (63 suites) passed on the release staging tree; backend TypeScript and 7 focused service tests passed on the running preview source. Incremental patch applied cleanly to the previous reconstructed route baseline and matches all five current API files byte-for-byte. No production CI or deployment implied.
