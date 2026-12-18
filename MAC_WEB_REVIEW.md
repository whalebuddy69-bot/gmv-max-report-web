# WhaleBuddy Mac dashboard review

Frontend-only branch for integration review. It excludes the unused internal Shop Insights sample dataset, the hard-coded Billing pilot account, and credentials. Billing starts with no preselected account.

For local development, set `VITE_PROXY_TARGET` to the authorized backend. To include Shop Insights, build with `VITE_WB_MAC_SHOP_INSIGHTS=1`. The backend must provide the Dashboard, Customers, Billing, and Shop Insights endpoints and enforce account permissions. Do not put credentials or private data in Git or `VITE_*` settings.

This branch does not deploy the site or establish production API compatibility. Meta is a demo.
