import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mobileInput, verifySignature, createService } from './server.mjs';
const input = { msisdn: '+256701345672', currency: 'UGX', amount: 500, reference: 'payment-1234' };
test('Uganda mobile money accepts minimum UGX 500 and maximum 5,000,000', () => {
  assert.equal(mobileInput(input).amount, 500);
  assert.equal(mobileInput({ ...input, amount: 5000000 }).amount, 5000000);
  assert.throws(() => mobileInput({ ...input, amount: 499 }));
  assert.throws(() => mobileInput({ ...input, amount: 5000001 }));
});
test('Relworx rejects other countries and mismatched currency', () => {
  assert.throws(() => mobileInput({ ...input, msisdn: '+254701345672', currency: 'KES' }));
  assert.throws(() => mobileInput({ ...input, currency: 'KES' }));
});
test('signatures follow documented URL, timestamp and alphabetical fields, rejecting replay and forgery', () => {
  const body = { customer_reference: 'payment-1234', internal_reference: 'internal', status: 'success' };
  const url = 'https://example.com/webhook/relworx';
  const key = 'test-only-signing-key', t = Math.floor(Date.now()/1000);
  const v = createHmac('sha256', key).update(url + t + 'customer_referencepayment-1234internal_referenceinternalstatussuccess').digest('hex');
  const h = `t=${t},v=${v}`;
  assert.equal(verifySignature(h, body, url, key), true);
  assert.equal(verifySignature(h, body, url + '/', key), false);
  assert.equal(verifySignature(h, {...body,status:'failed'}, url, key), false);
  assert.equal(verifySignature(h, body, url, key, (t+301)*1000), false);
});
test('HTTP flow verifies identity, protects admin funds, preserves idempotency and ownership', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'relworx-test-'));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const token = uid => {
    const now = Math.floor(Date.now()/1000);
    const h = Buffer.from(JSON.stringify({alg:'RS256',kid:'test'})).toString('base64url');
    const b = Buffer.from(JSON.stringify({sub:uid,aud:'luo-film-2026',iss:'https://securetoken.google.com/luo-film-2026',email:uid==='owner'?'mainplatform.nexus@gmail.com':`${uid}@example.com`,iat:now,exp:now+3600})).toString('base64url');
    return `${h}.${b}.${sign('RSA-SHA256',Buffer.from(`${h}.${b}`),privateKey).toString('base64url')}`;
  };
  const calls = [];
  const upstream = async (url, options) => {
    if (String(url).includes('googleapis')) return Response.json({test:publicKey.export({type:'spki',format:'pem'})});
    calls.push({url:String(url), options});
    if (String(url).includes('check-request-status')) return Response.json({success:true,status:'success',amount:500,currency:'UGX'});
    return Response.json({success:true,internal_reference:'abc123internal'});
  };
  const env = {RELWORX_WEBHOOK_KEY:'test-webhook-key',RELWORX_API_KEY:'test-provider-key',RELWORX_ACCOUNT_NO:'test-account'};
  const server = createService(env,upstream); await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, uid, body) => fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(uid?{Authorization:`Bearer ${token(uid)}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  try {
    assert.equal((await request('/api/wallet/balance')).status,401);
    assert.equal((await request('/api/withdraw','buyer',input)).status,403);
    assert.equal((await request('/api/transactions','buyer')).status,403);
    assert.equal((await request('/api/deposit','buyer',input)).status,200);
    assert.equal((await request('/api/deposit','buyer',input)).status,200);
    assert.equal(calls.filter(c=>c.url.includes('request-payment')).length,1);
    assert.equal((await request('/api/deposit','buyer',{...input,amount:1000})).status,409);
    assert.equal((await request('/api/request-status?internal_reference=abc123internal','other')).status,404);
    const status = await request('/api/request-status?internal_reference=abc123internal','buyer');
    assert.equal((await status.json()).status,'success');
    assert.equal((await request('/api/withdraw','owner',{...input,reference:'withdraw-1234'})).status,200);
    assert.equal((await request('/api/products/purchase','owner',{validation_reference:'not-validated'})).status,422);
    assert.equal((await request('/api/visa/request-session','owner',{reference:'visa-1234',currency:'USD',amount:12})).status,422);
    assert.equal((await request('/webhook/relworx',null,{status:'success'})).status,401);
    for(let i=0;i<4;i++) assert.equal((await request('/api/deposit','buyer',{...input,reference:`new-payment-${i}`})).status,200);
    assert.equal((await request('/api/deposit','buyer',{...input,reference:'sixth-payment'})).status,429);
    assert.equal(calls[0].options.headers.Accept,'application/vnd.relworx.v2');
    assert.equal(JSON.parse(calls[0].options.body).account_no,'test-account');
  } finally { await new Promise(r=>server.close(r)); rmSync(dir,{recursive:true,force:true}); }
});
