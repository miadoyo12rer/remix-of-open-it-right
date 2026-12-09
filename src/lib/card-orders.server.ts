import { databaseClient, subscriptionsEnabled } from './database.server';
import { cardOrderId } from './card-order-record';
import { requireCardOrder } from './whop-card.rules';
import type { JsonValue } from './database-rules';
import { confirmedCardSubscription, membershipRecord } from './card-subscription';
import { DEFAULT_PLANS, type PlansSetting } from './membership-plans';
import { devPlan, planPriceUsd } from './developer-plans';
import { COUNTRIES, resolveCountry, convertPrice } from './countries';

export type CardOrder = Record<string, JsonValue>;
async function buyer(idToken: string) {
  const { verifyUploader } = await import('./r2-upload.server');
  const who = await verifyUploader(new Request('https://local/', { headers: { authorization: `Bearer ${idToken}` } }));
  if (!who) throw new Error('Please sign in again.');
  return who.uid;
}
export async function readStoredCardOrder(uid: string, txId: string): Promise<CardOrder | null> {
  if (!subscriptionsEnabled()) return null;
  const { data, error } = await databaseClient(true).from('firebase_subscriptions').select('user_id,data').eq('id', cardOrderId(txId)).maybeSingle();
  if (error) throw new Error('Could not read your card payment. Please try again.');
  if (!data) return null;
  if (data.user_id !== uid) throw new Error('Payment not found for this account.');
  return { ...(data.data as CardOrder), id: txId, database_card_order: true };
}
export async function readBuyerCardOrder(idToken: string, txId: string) {
  return readStoredCardOrder(await buyer(idToken), txId);
}
/** Insert-only: retries cannot replace the saved price, owner or entitlement. */
export async function saveBuyerCardOrder(idToken: string, input: CardOrder) {
  const uid = await buyer(idToken);
  const txId = String(input['id']);
  const existing = await readStoredCardOrder(uid, txId);
  if (existing) return existing;
  requireCardOrder(input, uid);
  // Resolve entitlements and amount from the catalog, never from buyer input.
  const { usdRates } = await import('./geo.server');
  const rates = await usdRates();
  const currency = String(input['currency']);
  if (!rates[currency] && currency !== 'UGX') throw new Error('Unsupported card currency.');
  const country = resolveCountry(COUNTRIES.find(c => c.currency === currency)?.code ?? 'ZZ', { currency }, rates);
  let canonical: CardOrder;
  const developer = devPlan(String(input['tier']));
  if (developer) {
    const days = Number(input['duration_days']);
    if (days !== 30 && days !== 365) throw new Error('Choose a valid developer plan.');
    const base = Math.round(planPriceUsd(developer, days === 365 ? 'yearly' : 'monthly') * (rates['UGX'] ?? 3700));
    canonical = { ...input, user_id: uid, plan_name: developer.name, tier: developer.id, duration_days: days, device_limit: 1, base_amount: base, amount: convertPrice(base, country) };
  } else {
    const tier = String(input['tier']);
    if (tier !== 'vip' && tier !== 'svip') throw new Error('Choose a valid membership.');
    const { fsGet } = await import('./developer-api');
    const setting = await fsGet('app_settings/plans').catch(() => null);
    const plans = (setting?.['value'] ?? DEFAULT_PLANS) as PlansSetting;
    const plan = plans[tier]?.find(p => p.id === input['plan_id']);
    if (!plan) throw new Error('This plan is no longer available.');
    canonical = { ...input, user_id: uid, plan_name: plan.name, duration_days: plan.hours ? plan.hours / 24 : plan.days, device_limit: plan.devices, base_amount: plan.price, amount: convertPrice(plan.price, country) };
  }
  const order = { ...canonical, status: 'pending', method: 'card', database_card_order: true };
  const { error } = await databaseClient(true).from('firebase_subscriptions').upsert({ id: cardOrderId(txId), user_id: uid, data: order }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw new Error('Could not save your card payment. Please try again.');
  const saved = await readStoredCardOrder(uid, txId);
  if (!saved) throw new Error('Card payment was not saved.');
  return saved;
}
export async function completeBuyerCardOrder(idToken: string, txId: string) {
  const uid = await buyer(idToken);
  const order = await readStoredCardOrder(uid, txId);
  if (!order) return false;
  const { whopPaymentState } = await import('./whop.server');
  const state = await whopPaymentState(txId);
  if (state.state !== 'paid') throw new Error('Card payment has not been confirmed yet.');
  const db = databaseClient(true);
  const subscriptionId = `card-subscription:${txId}`;
  const { data: existing, error: readError } = await db.from('firebase_subscriptions').select('id').eq('id', subscriptionId).maybeSingle();
  if (readError) throw new Error('Could not check membership activation.');
  if (!existing) {
    const { data: rows, error: listError } = await db.from('firebase_subscriptions').select('id,data').eq('user_id', uid);
    if (listError) throw new Error('Could not read your current membership.');
    const developer = String(order['tier']).startsWith('api_');
    const now = Date.now();
    const base = (rows ?? []).reduce((latest, row) => {
      const data = row.data as CardOrder;
      if (!membershipRecord(row.id, data, developer) || data['status'] !== 'active' || (developer && data['plan_id'] !== order['tier'])) return latest;
      const expiry = Date.parse(String(data['expires_at']));
      return Number.isFinite(expiry) ? Math.max(latest, expiry) : latest;
    }, now);
    const subscription = confirmedCardSubscription(order, base);
    const { error: saveError } = await db.from('firebase_subscriptions').upsert({ id: subscriptionId, user_id: uid, data: subscription }, { onConflict: 'id', ignoreDuplicates: true });
    if (saveError) throw new Error('Could not activate your membership. Confirmation will retry automatically.');
  }
  const { error } = await databaseClient(true).from('firebase_subscriptions').update({ data: { ...order, status: 'completed', completed_at: new Date().toISOString(), note: `Card payment ${state.paymentId}` } }).eq('id', cardOrderId(txId)).eq('user_id', uid);
  if (error) throw new Error('Could not save the confirmed payment.');
  return true;
}