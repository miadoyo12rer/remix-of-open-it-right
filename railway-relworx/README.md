# MOVIE MAX — Relworx Railway service

## What to deploy

`server.mjs` is the complete single-file backend. It runs on Node 22+ with no packages. Paste it into a Railway Node/Bun function that supports a long-running HTTP server, or deploy this folder as a Railway service. Start command: `node server.mjs`. Railway supplies `PORT`; the server listens on `0.0.0.0`.

For a repository deployment set Railway's root directory to `railway-relworx`. Railway's function editor/runtime differs between products: a request-handler-only function is not compatible with Node's listening server. Use a Node service if the editor does not expose a server process and persistent volume.

## Required Railway Variables

| Variable | Value / where to obtain it |
|---|---|
| `RELWORX_API_KEY` | Relworx dashboard → API keys; private, never paste into chat or website code |
| `RELWORX_ACCOUNT_NO` | Your Relworx business account number |
| `RELWORX_WEBHOOK_KEY` | Relworx business account settings → webhook authentication key |
| `FIREBASE_PROJECT_ID` | `luo-film-2026` (the existing sign-in project) |
| `ADMIN_UIDS` | Comma-separated Firebase user IDs of approved administrators. Dashboard → Settings → Copy my administrator ID. Only include already assigned admins. This is a separate Railway payout allowlist, not an automatic website role grant. |
| `ALLOWED_ORIGINS` | Comma-separated exact website origins, no trailing slash, including your preview and live domains |
| `PUBLIC_URL` | Your Railway public HTTPS origin, with no trailing slash |
| `DATA_DIR` | `/data` — attach a Railway persistent volume at `/data` |
| `NODE_ENV` | `production` |

Optional `RELWORX_WEBHOOK_URL` and `RELWORX_AUTO_RETURN_URL` override the exact callback URLs when you configure query strings or trailing slashes; match Relworx settings byte-for-byte. Optional `RETURN_URL` is a trusted website URL for the verified Visa auto-return; its origin must appear in `ALLOWED_ORIGINS`.

Preview origin for this project: `https://id-preview--b82e15f6-6483-4e4a-b464-684c673e7e49.lovable.app`. Add every actual origin used for checkout; do not use `*`.

Keep one Railway replica with one persistent volume. Backup `requests.json`; it contains private ownership/reference records. Do not delete it while payments are in flight. Requests that timed out stay reserved: query `/api/request-status` with the customer reference, inspect the Relworx dashboard, and resolve before using a new reference. Never blindly retry a payout under a new reference. Phone rate limits are in-memory in addition to Relworx's authoritative limits; they reset on restart.

## After deployment

1. Open `https://YOUR-RAILWAY-HOST/health`. It should return service `moviemax-relworx`, `country: UG`, and `configured: true` once Variables are supplied. This reports configuration presence, not a successful live payment.
2. In the Relworx business account configure webhook URL `https://YOUR-RAILWAY-HOST/webhook/relworx`.
3. Optional Visa auto-return URL: `https://YOUR-RAILWAY-HOST/auto-return`. The backend verifies and re-reads the payment; the website must show a confirmed receipt and explain email delivery if you enable this feature. No email is sent by this backend. MOVIE MAX customer cards remain on Whop, so Visa auto-return is not needed for its checkout.
4. Send the deployed public URL in chat, or put it in dashboard Settings → Uganda Relworx Railway address. Saving validates the service identity/configuration and updates the setting actually used by checkout.
5. Sign in as an approved admin. Check wallet balance and transaction history, then perform a deliberate UGX 500 payment using your own Uganda number. Confirm the prompt, then read back provider success. Test a withdrawal only when you deliberately authorize spending real money.

Until you supply the deployment URL, the website retains its existing configured Relworx host. No Railway credentials are configured by this delivery.

## Endpoints

All `/api/*` requests need `Authorization: Bearer <current Firebase ID token>`; get a fresh token from the site's existing sign-in, never put a Relworx key in the browser. POST JSON with `Content-Type: application/json`.

| Method | Path | Access / input |
|---|---|---|
| GET | `/health` | Public, no credentials or balances disclosed |
| POST | `/api/deposit` | Signed-in customer; `msisdn`, `amount`, `currency: UGX`, `reference`, optional `description` |
| POST | `/api/withdraw` | Admin; same inputs, sends real wallet funds |
| POST | `/api/validate` | Signed-in customer; Uganda `msisdn` |
| GET | `/api/request-status?internal_reference=…` | Admin or request owner; supports provider or customer reference |
| GET | `/api/wallet/balance?currency=UGX` | Admin, live Relworx balance |
| GET | `/api/transactions` | Admin, Mobile Money + Visa provider history: last 30 days, up to 1,000 |
| GET | `/api/products` | Admin, available airtime, internet, utility and TV products |
| GET | `/api/products/price-list?code=…` | Admin |
| GET | `/api/products/choice-list?code=…` | Admin |
| POST | `/api/products/validate` | Admin; `reference`, `msisdn` (recipient/meter), `amount`, `product_code`, `contact_phone`, and `location_id` for `NATIONAL_WATER` |
| POST | `/api/products/purchase` | Admin; `validation_reference` returned by this service for that admin; deducts UGX wallet funds |
| POST | `/api/visa/request-session` | Admin only; `reference`, `amount`, `currency: UGX`, optional `description`; returns actual `payment_url` |
| POST | `/webhook/relworx` | Relworx signature only; verified update acknowledged with HTTP 200 |
| POST | `/auto-return` | Verified Relworx callback, optional trusted redirect |

Canonical aliases also work: `/api/mobile-money/request-payment`, `/api/mobile-money/send-payment`, `/api/mobile-money/validate`, `/api/mobile-money/check-wallet-balance`, `/api/mobile-money/check-request-status`, `/api/payment-requests/transactions`.

Business account is server-configured and cannot be overridden by callers. Relworx mobile-money initiation is Uganda-only (+256 / UGX), inclusive UGX 500–5,000,000. Other website countries keep pawaPay; Relworx country capabilities in its general documentation do not change this rule. Relworx Visa administrative sessions accept UGX 2,000–5,000,000; USD Visa is disabled. Uganda site cards always use Whop.

## Security / limitations

- Firebase RS256 token signatures, expiry, issuer and audience are checked against Google's published keys. Admin allowlist uses verified UIDs, never a caller-provided role/email. The allowlist must be maintained when admin access changes; tokens remain valid until expiration (no Firebase revocation lookup).
- Wallet, history, payouts and product purchases are admin-only. Customer status is restricted to their own initiation records. Mobile validation is signed-in and rate-limited.
- Persistent idempotency prevents duplicate initiation with the same kind/reference, including restart. Uncertain requests fail closed. Provider POSTs are never retried automatically.
- Webhook HMAC-SHA256 follows the uploaded PHP example: exact URL + timestamp + alphabetical `customer_reference`, `internal_reference`, `status`; hex signature, constant-time comparison, five-minute timestamp tolerance. The supplied documentation's old base64-looking example conflicts with its explicit hex algorithm; this implementation follows the explicit algorithm and sample PHP. Confirm signatures against a real Relworx callback after deployment.
- Callback amount/phone are not covered by that signature. They are not used to grant access; a fresh provider status read is required. Website checkout polls and activates through its existing flow. This backend does not independently write subscriptions or send receipt emails.
- No undocumented Relworx refund endpoint is invented. Refund via an explicitly approved payout after checking the payment.
- HTTPS, secrets, volume backups and Railway billing remain your deployment responsibility.

## Verification

`node --test server.test.mjs` tests real HTTP calls against the service with simulated Relworx responses and signed test identities, including authorization, idempotency, country limits, rate limits, and callbacks. It does not contact Relworx or move real money. Live provider and admin sign-in verification require deployment and your credentials.
