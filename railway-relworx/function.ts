/**
 * ONE FILE — paste everything into Railway → Function → Source Code.
 * No ZIP, package.json, npm install or separate setup file is needed.
 * Railway Functions runs TypeScript with Bun; this file uses Bun-compatible built-ins.
 *
 * CONFIGURE in Railway → Variables — ONLY these three (never paste them into chat):
 * RELWORX_API_KEY      = API key from your Relworx dashboard
 * RELWORX_ACCOUNT_NO   = your Relworx business account number
 * RELWORX_WEBHOOK_KEY  = business account → Settings → webhook authentication key
 *
 * Railway → Networking → Generate Domain. No volume or other variables needed.
 * Relworx business account webhook URL: https://YOUR-DOMAIN.up.railway.app/webhook/relworx
 * Save the function (Ctrl+S), deploy (Shift+Enter), open /health on that domain.
 * Once configured it reports service: moviemax-relworx, configured: true.
 * Send ONLY the public Railway URL back in chat, not your keys.
 * We still must test a real payment after deployment; health is not payment proof.
 *
 * CUSTOMER: POST /api/deposit, POST /api/validate, GET /api/request-status
 * ADMIN: POST /api/withdraw, GET /api/wallet/balance, GET /api/transactions,
 * GET /api/products, GET /api/products/price-list?code=..., /api/products/choice-list?code=...,
 * POST /api/products/validate, POST /api/products/purchase, POST /api/visa/request-session.
 * All /api calls require a current Firebase ID token as Authorization: Bearer TOKEN.
 * Relworx keys/account stay here; callers cannot choose another business account.
 * Mobile money: Uganda +256 and UGX only, UGX 500–5,000,000.
 * Other website countries stay on pawaPay. Website cards stay on Whop.
 * Visa administrative sessions: UGX 2,000–5,000,000; USD Visa is disabled.
 * No undocumented refund call: any refund payout must be deliberately authorized.
 * POSTs are NEVER automatically retried; query status before retrying uncertain requests.
 * Status/confirmed subscriptions remain verified through the site's existing payment polling.
 * This service does not independently grant subscriptions or send receipt emails.
 */
/** MOVIE MAX Relworx service — Node 22+, no npm dependencies. */
import http from 'node:http';
import { createHmac, timingSafeEqual, verify, createHash } from 'node:crypto';

export function mobileInput(data) {
  const msisdn = String(data.msisdn ?? '').trim();
  const currency = String(data.currency ?? 'UGX').toUpperCase();
  const amount = Number(data.amount);
  if (!/^\+256\d{9}$/.test(msisdn) || currency !== 'UGX') throw Object.assign(new Error('Relworx mobile money is available only for Uganda (+256 / UGX).'), { status: 422 });
  if (!Number.isFinite(amount) || amount < 500 || amount > 5000000) throw Object.assign(new Error('Uganda mobile money amount must be UGX 500–5,000,000.'), { status: 422 });
  if (!/^[\w-]{8,36}$/.test(String(data.reference ?? ''))) throw Object.assign(new Error('Reference must contain 8–36 letters, numbers, underscores or hyphens.'), { status: 422 });
  return { msisdn, currency, amount, reference: data.reference, description: String(data.description ?? '').slice(0, 200) };
}
export function verifySignature(header, data, url, key, now = Date.now()) {
  if (!header || !key || !url) return false;
  const entries = Object.fromEntries(String(header).split(',').map(p => p.trim().split('=')));
  const timestamp = entries.t;
  if (!/^\d+$/.test(timestamp ?? '') || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  let text = url + timestamp;
  for (const field of ['customer_reference', 'internal_reference', 'status']) {
    if (typeof data[field] !== 'string') return false;
    text += field + data[field];
  }
  const expected = createHmac('sha256', key).update(text).digest('hex');
  const signature = entries.v ?? '';
  return /^[a-f\d]{64}$/i.test(signature) && timingSafeEqual(Buffer.from(signature.toLowerCase()), Buffer.from(expected));
}
/** Site main admin accounts (same as the website's admin identity). */
const ADMIN_EMAILS = ['mainplatform.nexus@gmail.com', 'p0760734679@luofilm.site'];
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const text = (value, name, max = 120) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(`Invalid ${name}`, 422);
  return value.trim();
};
export function createService(env = process.env, upstream = fetch) {
  // Fixed in code so Railway needs only the three Relworx variables.
  const project = 'luo-film-2026';
  const admins = new Set(ADMIN_EMAILS);
  // Duplicate-charge guard kept in memory; Relworx also refuses a reused reference.
  const records = {};
  const persist = () => {};
  let certs = {}, certExpiry = 0;
  const rates = new Map();
  const limited = (key, maximum, window) => {
    const now = Date.now();
    if (rates.size > 10000) for (const [k, v] of rates) if (v.until < now) rates.delete(k);
    const row = rates.get(key);
    if (!row || row.until < now) { rates.set(key, { until: now + window, n: 1 }); return; }
    if (row.n >= maximum) fail('Too many requests; please try later.', 429);
    row.n++;
  };
  const auth = async req => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (token.length > 16000) fail('Invalid sign-in', 401);
    const parts = token.split('.');
    if (parts.length !== 3) fail('Sign in required', 401);
    let header, claims;
    try { header = JSON.parse(Buffer.from(parts[0], 'base64url')); claims = JSON.parse(Buffer.from(parts[1], 'base64url')); } catch { fail('Invalid sign-in', 401); }
    const now = Date.now() / 1000;
    if (header.alg !== 'RS256' || claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}` || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 || !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now + 60) fail('Sign in again', 401);
    if (Date.now() > certExpiry) {
      const r = await upstream('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(10000) });
      if (!r.ok) fail('Sign-in verification unavailable', 503);
      certs = await r.json(); certExpiry = Date.now() + 3600000;
    }
    if (!certs[header.kid] || !verify('RSA-SHA256', Buffer.from(parts.slice(0, 2).join('.')), certs[header.kid], Buffer.from(parts[2], 'base64url'))) fail('Invalid sign-in', 401);
    return { uid: claims.sub, admin: claims.email_verified !== false && admins.has(String(claims.email || '').toLowerCase()) };
  };
  const provider = async (method, path, data = {}) => {
    if (!env.RELWORX_API_KEY || !env.RELWORX_ACCOUNT_NO) fail('Configure Relworx credentials in Railway Variables.', 503);
    const url = new URL(`https://payments.relworx.com/api${path}`);
    if (method === 'GET') for (const [key, value] of Object.entries(data)) url.searchParams.set(key, String(value));
    const r = await upstream(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/vnd.relworx.v2', Authorization: `Bearer ${env.RELWORX_API_KEY}` }, ...(method === 'POST' ? { body: JSON.stringify(data) } : {}), signal: AbortSignal.timeout(25000) });
    const result = await r.json().catch(() => null);
    if (!result) fail('Relworx returned an unreadable response. Check status before retrying.', 502);
    if (!r.ok || result.success === false) fail(String(result.message || 'Relworx rejected the request.').slice(0, 250), r.ok ? 422 : r.status);
    return result;
  };
  const initiate = async (user, kind, body, action) => {
    const key = `${kind}:${body.reference ?? body.validation_reference}`;
    const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const existing = records[key];
    if (existing) {
      if (existing.uid !== user.uid || existing.hash !== hash) fail('Reference already used by a different request.', 409);
      if (existing.response) return existing.response;
      fail('Request may already be processing. Check its reference before retrying.', 409);
    }
    records[key] = { uid: user.uid, hash, reference: body.reference, created_at: new Date().toISOString() }; persist();
    // Never retry a money-moving POST automatically, even on timeout.
    const response = await action(); records[key].response = response; persist(); return response;
  };
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    const origin = req.headers.origin;
    if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); }
    const reply = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      if (req.method === 'GET' && url.pathname === '/health') { reply(200, { success: true, service: 'moviemax-relworx', country: 'UG', configured: Boolean(env.RELWORX_API_KEY && env.RELWORX_ACCOUNT_NO && env.RELWORX_WEBHOOK_KEY) }); return; }
      if (req.method === 'GET' && url.pathname === '/ip') { const r = await upstream('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(10000) }); reply(200, { success: true, outgoing_ip: (await r.json()).ip, note: 'Give this IP to Relworx to whitelist.' }); return; }
      if (!['GET', 'POST'].includes(req.method)) fail('Method not allowed', 405);
      let body = {};
      if (req.method === 'POST') {
        const chunks = []; let length = 0;
        for await (const chunk of req) { length += chunk.length; if (length > 16384) fail('Request too large', 413); chunks.push(chunk); }
        const raw = Buffer.concat(chunks).toString('utf8');
        try { body = (req.headers['content-type'] || '').includes('application/x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw || '{}'); } catch { fail('Invalid request body'); }
        if (!body || Array.isArray(body) || typeof body !== 'object') fail('Invalid request body');
      }
      if (req.method === 'POST' && ['/webhook/relworx', '/auto-return'].includes(url.pathname)) {
        // Railway serves HTTPS on its own domain; the signed URL is that address plus this path.
        const callback = `https://${String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim()}${url.pathname}`;
        if (!verifySignature(req.headers['relworx-signature'] || body.relworx_signature, body, callback, env.RELWORX_WEBHOOK_KEY)) fail('Invalid or expired Relworx signature', 401);
        // Re-read Relworx: signatures cover only three fields, not amount/phone.
        await provider('GET', '/mobile-money/check-request-status', { account_no: env.RELWORX_ACCOUNT_NO, internal_reference: body.internal_reference });
        reply(200, { success: true, message: 'Payment update acknowledged. Return to MOVIE MAX to see the confirmed result.' }); return;
      }
      const user = await auth(req); limited(`user:${user.uid}`, 120, 60000);
      const account = { account_no: env.RELWORX_ACCOUNT_NO };
      if (req.method === 'POST' && ['/api/deposit', '/api/mobile-money/request-payment'].includes(url.pathname)) {
        const input = mobileInput(body);
        const key = `collection:${input.reference}`;
        if (!records[key]) limited(`phone:${input.msisdn}`, 5, 600000);
        reply(200, await initiate(user, 'collection', input, () => provider('POST', '/mobile-money/request-payment', { ...account, ...input }))); return;
      }
      if (req.method === 'GET' && ['/api/request-status', '/api/mobile-money/check-request-status'].includes(url.pathname)) {
        const reference = text(url.searchParams.get('internal_reference'), 'internal_reference', 80);
        if (!user.admin && !Object.values(records).some(r => r.uid === user.uid && (r.reference === reference || r.response?.internal_reference === reference))) fail('Payment not found', 404);
        reply(200, await provider('GET', '/mobile-money/check-request-status', { ...account, internal_reference: reference })); return;
      }
      if (req.method === 'POST' && ['/api/validate', '/api/mobile-money/validate'].includes(url.pathname)) {
        const msisdn = text(body.msisdn, 'msisdn', 15); if (!/^\+256\d{9}$/.test(msisdn)) fail('Uganda numbers only', 422);
        limited(`validate:${user.uid}`, 5, 600000); reply(200, await provider('POST', '/mobile-money/validate', { msisdn })); return;
      }
      if (!user.admin) fail('Administrator access required', 403);
      if (req.method === 'POST' && ['/api/withdraw', '/api/mobile-money/send-payment'].includes(url.pathname)) {
        const input = mobileInput(body); reply(200, await initiate(user, 'payout', input, () => provider('POST', '/mobile-money/send-payment', { ...account, ...input }))); return;
      }
      if (req.method === 'GET' && ['/api/wallet/balance', '/api/mobile-money/check-wallet-balance'].includes(url.pathname)) {
        if ((url.searchParams.get('currency') || 'UGX') !== 'UGX') fail('Relworx wallet is Uganda UGX only', 422);
        reply(200, await provider('GET', '/mobile-money/check-wallet-balance', { ...account, currency: 'UGX' })); return;
      }
      if (req.method === 'GET' && ['/api/transactions', '/api/payment-requests/transactions'].includes(url.pathname)) { reply(200, await provider('GET', '/payment-requests/transactions', account)); return; }
      if (req.method === 'GET' && url.pathname === '/api/products') { reply(200, await provider('GET', '/products')); return; }
      if (req.method === 'GET' && ['/api/products/price-list', '/api/products/choice-list'].includes(url.pathname)) {
        reply(200, await provider('GET', url.pathname.replace('/api', ''), { code: text(url.searchParams.get('code'), 'code', 80) })); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/products/validate') {
        const input = { reference: text(body.reference, 'reference', 36), msisdn: text(body.msisdn, 'receiver'), product_code: text(body.product_code, 'product_code', 80), contact_phone: text(body.contact_phone, 'contact_phone', 20), amount: Number(body.amount), ...(body.location_id ? { location_id: text(body.location_id, 'location_id', 80) } : {}) };
        if (input.reference.length < 8 || !Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 5000000) fail('Invalid reference or amount', 422);
        if (input.product_code === 'NATIONAL_WATER' && !input.location_id) fail('National Water requires location_id from its choice list', 422);
        const result = await provider('POST', '/products/validate', { ...account, ...input });
        if (result.validation_reference) { records[`validation:${result.validation_reference}`] = { uid: user.uid, created_at: new Date().toISOString() }; persist(); }
        reply(200, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/products/purchase') {
        const reference = text(body.validation_reference, 'validation_reference', 80);
        if (records[`validation:${reference}`]?.uid !== user.uid) fail('Validate this product first', 422);
        const input = { validation_reference: reference }; reply(200, await initiate(user, 'product', input, () => provider('POST', '/products/purchase', { ...account, ...input }))); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/visa/request-session') {
        // Provided for administrative completeness; MOVIE MAX card checkout uses Whop.
        const amount = Number(body.amount), reference = text(body.reference, 'reference', 36);
        if (String(body.currency || 'UGX') !== 'UGX' || !Number.isFinite(amount) || amount < 2000 || amount > 5000000 || reference.length < 8) fail('Relworx Visa supports UGX 2,000–5,000,000; USD is disabled.', 422);
        const input = { reference, currency: 'UGX', amount, description: String(body.description || '').slice(0, 200) };
        reply(200, await initiate(user, 'visa', input, () => provider('POST', '/visa/request-session', { ...account, ...input }))); return;
      }
      fail('Endpoint not found', 404);
    } catch (e) { reply(e.status || (e.name === 'TimeoutError' ? 504 : 502), { success: false, message: e.status ? e.message : 'Service unavailable. Check payment status before retrying.' }); }
  });
}
// Railway Functions executes this file with Bun; start unconditionally (no argv check).
const service = createService();
service.listen(Number(process.env.PORT || 3000), '0.0.0.0');
service.requestTimeout = 35000;
service.headersTimeout = 15000;
console.log('MOVIE MAX Relworx Railway function is listening');
