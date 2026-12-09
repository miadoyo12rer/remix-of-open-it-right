# Relworx service
- Keep the Railway service dependency-free and isolated from the website runtime; Node HTTP and filesystem APIs belong only here.
- Railway needs only RELWORX_API_KEY, RELWORX_ACCOUNT_NO and RELWORX_WEBHOOK_KEY; the Firebase project and main-admin emails are constants in code. Verify Firebase token signatures and admin email before wallet access, payouts, products or Visa; browser origins are not authorization. Why: owner configures only the three Relworx values.
- Keep initiation claims in memory (no volume) before provider calls, never automatically retry money-moving requests, and poll Relworx for authoritative status.
- Verify callback signatures using the request's own https host + path, timestamp and sorted documented fields; never trust unsigned amount fields.
- function.ts is the standalone Railway Bun-editor delivery; keep its service logic synchronized with server.mjs and launch unconditionally because editor execution has no reliable argv file path.
