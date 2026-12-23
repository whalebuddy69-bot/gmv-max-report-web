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

## Shop Insights and Creator identity update (staging)

- Apply `shop-insights-creator-identity-api.patch` **after** the Performance/Customers staging baseline and `performance-live-organic-preview-api.patch`. This incremental patch is not directly applicable to API main. Run `git apply --check --unidiff-zero` first; zero context avoids transferring unrelated private IDs. The patch was applied against the reconstructed previous baseline and all four resulting API files match the tested local preview byte-for-byte.
- Run `sql/018_creator_identity_directory.sql` against the authorized staging database before testing Creator reports. The migration creates an advertiser + identity keyed directory; it contains no real account mappings. Any previously verified identity mapping must be verified on the authorized system and stored privately in its database, not in Git.
- Shop Insights combines authorized account BASIC Spend and TT_SHOP Spend; Total GMV combines Ads Manager purchase value and campaign-deduplicated GMV Max Gross Revenue. These are different attribution scopes and Total GMV is not Seller Center revenue or order-level deduplicated sales. Incomplete rows remain labeled; no missing value is silently treated as zero.
- Current-month spend, Q1–Q4, GMV, and MoM are sortable, with monthly spend descending by default. Month-to-date compares equivalent day ranges. The all-accounts refresh bypasses API report caches; stable account identifiers and bounded retry prevent interrupted revenue queries being marked complete.
- Local checkout dependency cache is isolated and export libraries are prebundled. The actual ZIP export and Shop Insights account reporting were verified locally. No account permissions, campaign settings, customer mappings, credentials, or live data snapshots are part of this update. Review API access configuration, database migration, production build and deploy coordination separately.

## Ad Active daily monitoring (staging)
- Apply `ad-active-monitor-api.patch` after `shop-insights-creator-identity-api.patch`; verify with `git apply --check --unidiff-zero`. The patch adds per-account Spend result reasons and returns BC accounts lacking API access without making unauthorized report requests. No new account is granted access.
- The former Customers menu now opens Ad Active: daily spend > 0 = Active, verified zero or both report sources returning no rows = Inactive, unsuccessful requests/insufficient access = unknown. Uses today's Bangkok calendar date; the API's account/BC timezone semantics remain applicable. Existing Client Portfolio is accessible separately.
- Focus selection persists per signed-in user in that browser. The watchlist and red navigation badge count only selected Inactive accounts, the date resets at Bangkok midnight, and a shared query refreshes every five minutes while the website is open. The badge does not claim delivery has stopped after earlier spend today, and is not a notification outside the website.
- Verified status counts, watchlist selection, and notification badge on the local preview against actual authorized reports. No account IDs, names, focus selections, or real report snapshots are included in this patch.
