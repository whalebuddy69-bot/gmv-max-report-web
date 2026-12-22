# WhaleBuddy Performance update — review only

This is a code-only review update for Bom's web branch. It is not a deployment, does not update any campaign, and does not contain secrets or customer snapshots.

## Frontend
- Real static Creative Performance covers: verified exact TikTok post IDs, official Ads-only identity lookup, bounded caching and no embedded players.
- Ads Manager and account-level Overview trend: choose up to three metrics; daily aggregate from authorized rows, unknowns are not zero.
- Multi-account / multi-shop bulk PowerPoint export: separate PPTX per chosen scope in one local ZIP, status manifest, sequential processing.
- LIVE GMV Max Shop versus Continuous Ads / Creator: account-only Creator All Shops data and separate reports. Ten chart metrics; Net Cost is table-only. Campaign settings and ROI protection status are shown only as returned by the API.
- Shop Insights active-account and spend summary.
- Organic Content read-only preview. Account authorization and live feed are **not yet verified**. Do not enable this route in production.

## Backend review patch
`performance-live-organic-preview-api.patch` is an incremental patch against the existing WhaleBuddy local Performance/Customers-enabled API staging baseline (not the API repository's main branch). Review against that baseline, resolve differences deliberately and verify all dependencies. Two route hunks use zero context to avoid copying existing private identifiers; use `git apply --check --unidiff-zero` before applying, never blindly apply to main. It supplements, not replaces, the earlier Creator LIVE staging patch.

Mount the reviewed organic router at the existing API prefix consistent with the other routes only in a protected preview. Use explicit server-only settings: `WB_ORGANIC_PREVIEW_ENABLED=1`, `WB_ORGANIC_HANDLE`, `WB_ORGANIC_REDIRECT_URI`, `WB_ORGANIC_UI_URL`, `WB_ORGANIC_TOKEN_FILE` (absolute path outside checkout, restricted owner-only local preview directory). OAuth read-only scopes, exact profile match, short-lived state/PKCE. Production needs encrypted token storage, HTTPS redirect, authorization and security review, and a completed account connection test. Never include OAuth grants, keys, private paths or account-specific data in Git. Without preview configuration the new organic API is disabled.

Tested local preview: exact covers 13/13 sample account; 3 chart series in both views, whole-account daily Ads totals reconcile; test bulk ZIP with two separate complete PPTX files; Creator LIVE account had real 238 campaigns and 7-day trend; TypeScript and regression checks. No production deployment, no main change.
