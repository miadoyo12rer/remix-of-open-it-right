import { paymentKey } from "./payment-keys.server";
/**
 * Server-side Whop API helper. The API key is read from the private
 * WHOP_API_KEY secret inside each call — it is never shipped to the browser.
 */

const WHOP_API = "https://api.whop.com/api/v1";

type WhopError = { message?: string };

export async function whopCall<T>(path: string, init?: RequestInit): Promise<T> {
  const key = process.env["WHOP_API_KEY_V2"] || paymentKey("WHOP_API_KEY");
  if (!key) throw new Error("Card payments are not configured yet.");
  const res = await fetch(`${WHOP_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { message: text };
  }
  if (!res.ok) {
    const p = payload as WhopError & { error?: { message?: string } | string };
    const nested = typeof p.error === "object" ? p.error?.message : p.error;
    throw new Error(p.message ?? nested ?? `Card payment service error (${res.status})`);
  }
  return payload as T;
}

/** Whop caps product titles at 30 characters; drop "(monthly)"/"plan" words first. */
export function whopTitle(planName: string): string {
  const short = planName.replace(/\s*\([^)]*\)/g, "").replace(/\s+plan\b/gi, "").replace(/\s+/g, " ").trim();
  const full = `MOVIE MAX ${short}`.trim();
  return (full.length <= 30 ? full : short.length <= 30 ? short : short.slice(0, 30)).trim();
}

export type WhopCheckoutSession = {
  id: string;
  purchase_url?: string | null;
};

/**
 * Creates a one-time checkout session for a membership payment. The session
 * is embedded in the pay page; Whop shows card, Apple Pay and Google Pay
 * inside it automatically.
 */
export async function createWhopCheckout(input: {
  txId: string;
  reference: string;
  planName: string;
  amount: number;
  currency: string;
  redirectUrl: string;
  /** Pre-fills the buyer's email on Whop's checkout form. */
  email?: string | undefined;
}): Promise<WhopCheckoutSession> {
  const companyId = paymentKey("WHOP_COMPANY_ID");
  if (!companyId) throw new Error("Card payments need your Whop business ID to be set up.");
  // Charge in the buyer's own local currency; only if Whop refuses that
  // currency do we fall back to the same amount converted to USD.
  const localCurrency = input.currency.toLowerCase();
  const localPrice = Math.max(0.01, Math.round(Number(input.amount) * 100) / 100);
  const open = (currency: string, price: number) =>
    whopCall<WhopCheckoutSession>("/checkout_configurations", {
      method: "POST",
      body: JSON.stringify({
        company_id: companyId,
        variant: {
          company_id: companyId,
          currency,
          initial_price: price,
          billing_type: "one_time",
          title: whopTitle(input.planName),
        },
        redirect_url: input.redirectUrl,
        ...(input.email ? { customer_email: input.email } : {}),
        metadata: { tx_id: input.txId, reference: input.reference },
      }),
    });
  let session: WhopCheckoutSession | null = null;
  try {
    session = await open(localCurrency, localPrice);
  } catch (error) {
    if (localCurrency === "usd") throw error;
    console.warn("Whop rejected local currency", localCurrency, error);
    const { usdRate } = await import("./geo.server");
    const perUsd = await usdRate(localCurrency);
    session = await open("usd", Math.max(1, Math.round((localPrice / perUsd) * 100) / 100));
  }
  if (!session?.id) throw new Error("The card payment service did not start the checkout.");
  return session;
}

export type WhopPayment = {
  id: string;
  status?: string | null;
  substatus?: string | null;
  refunded_at?: string | number | null;
  failure_message?: string | null;
  metadata?: Record<string, unknown> | null;
};

/** Lists recent payments so we can find the one for a transaction. */
export async function listWhopPayments(): Promise<WhopPayment[]> {
  const res = await whopCall<{ data?: WhopPayment[] }>(
    `/payments?account_id=${paymentKey("WHOP_COMPANY_ID") ?? ""}&first=100`,
  );
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * A payment belongs to a transaction when Whop carried our tx id in its metadata,
 * or when it references the checkout session we opened for it (Google Pay /
 * Apple Pay and some card flows don't copy metadata onto the payment).
 */
export function whopPaymentMatches(p: WhopPayment, txId: string, sessionId?: string) {
  if (p.metadata && String(p.metadata["tx_id"] ?? "") === txId) return true;
  const raw = JSON.stringify(p);
  return raw.includes(`"${txId}"`) || Boolean(sessionId && sessionId.length > 6 && raw.includes(sessionId));
}

export type WhopPaymentState = { state: "paid" | "failed" | "pending"; paymentId: string | null; message: string };

/**
 * Strict verdict for a transaction: only status "paid" with a succeeded (or no)
 * substatus and no refund counts as paid. Anything else never activates.
 */
export async function whopPaymentState(txId: string, sessionId?: string): Promise<WhopPaymentState> {
  const mine = (await listWhopPayments()).filter((p) => whopPaymentMatches(p, txId, sessionId));
  const ok = mine.find((p) => {
    const st = String(p.status ?? "").toLowerCase();
    const sub = String(p.substatus ?? "").toLowerCase();
    return st === "paid" && (!sub || sub === "succeeded") && !p.refunded_at;
  });
  if (ok) return { state: "paid", paymentId: ok.id, message: "Payment confirmed" };
  const bad = mine.find((p) => {
    const st = String(p.status ?? "").toLowerCase();
    const sub = String(p.substatus ?? "").toLowerCase();
    return ["void", "uncollectible", "failed", "canceled", "cancelled"].includes(st) ||
      ["failed", "canceled", "cancelled", "refunded", "disputed"].includes(sub) || Boolean(p.refunded_at);
  });
  if (bad) {
    const sub = String(bad.substatus ?? bad.status ?? "").toLowerCase();
    const msg = sub.includes("cancel") || sub === "void" ? "Payment was cancelled." : bad.failure_message || "Payment failed. No money was taken.";
    return { state: "failed", paymentId: bad.id, message: msg };
  }
  return { state: "pending", paymentId: null, message: "Waiting for payment" };
}

type WhopDomain = { id: string; domain: string; apple_pay?: { state?: string } | null };
const domainChecked = new Map<string, { state: string; at: number }>();

/**
 * Makes sure the buyer's site is registered with Whop for Apple Pay (which also
 * unlocks Google Pay and PayPal buttons). Registers it once, re-checks when Apple
 * could not verify it yet. The association file is served by our own route.
 */
export async function ensureWhopDomain(host: string): Promise<string> {
  const hit = domainChecked.get(host);
  if (hit && (hit.state === "ready" || Date.now() - hit.at < 5 * 60_000)) return hit.state;
  const account = paymentKey("WHOP_COMPANY_ID") ?? "";
  const list = await whopCall<{ data?: WhopDomain[] }>(`/domains?account_id=${account}&first=100`);
  let dom = (list.data ?? []).find((d) => d.domain.toLowerCase() === host);
  if (!dom) {
    dom = await whopCall<WhopDomain>("/domains", {
      method: "POST",
      body: JSON.stringify({ account_id: account, domain: host, apple_pay: {} }),
    });
  } else if (!dom.apple_pay) {
    dom = await whopCall<WhopDomain>(`/domains/${dom.id}`, { method: "PATCH", body: JSON.stringify({ apple_pay: {} }) });
  } else if (dom.apple_pay.state !== "ready") {
    dom = await whopCall<WhopDomain>(`/domains/${dom.id}/check`, { method: "POST", body: "{}" });
  }
  const state = dom.apple_pay?.state ?? "pending";
  domainChecked.set(host, { state, at: Date.now() });
  return state;
}
