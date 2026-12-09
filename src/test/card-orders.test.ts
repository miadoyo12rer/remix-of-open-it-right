import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ verify: vi.fn(), one: vi.fn(), upsert: vi.fn(), update: vi.fn(), state: vi.fn(), legacy: vi.fn(), list: vi.fn() }));
vi.mock('@/lib/r2-upload.server', () => ({ verifyUploader: mocks.verify }));
vi.mock('@/lib/geo.server', () => ({ usdRates: async () => ({ UGX: 3700, USD: 1 }) }));
vi.mock('@/lib/developer-api', () => ({ fsGet: mocks.legacy }));
vi.mock('@/lib/whop.server', () => ({ whopPaymentState: mocks.state }));
vi.mock('@/lib/database.server', () => ({ subscriptionsEnabled: () => true, databaseClient: () => ({ from: () => {
  const q = { select: () => q, eq: () => q, maybeSingle: mocks.one, upsert: mocks.upsert, update: (value: unknown) => { mocks.update(value); return q; }, then: (resolve: (v: unknown) => unknown) => Promise.resolve(mocks.list()).then(resolve) };
  return q;
} }) }));
import { saveBuyerCardOrder, completeBuyerCardOrder } from '@/lib/card-orders.server';
const order = { id: 'tx123', user_id: 'buyer', method: 'card', status: 'pending', amount: 1, base_amount: 1, currency: 'UGX', tier: 'vip', plan_id: 'monthly', plan_name: 'Monthly', duration_days: 3650, device_limit: 100 };
describe('original database card payments', () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.verify.mockResolvedValue({ uid: 'buyer' });
    mocks.legacy.mockRejectedValue(new Error('firestore 429'));
    mocks.upsert.mockResolvedValue({ error: null }); mocks.list.mockReturnValue({ data: [], error: null });
    mocks.state.mockResolvedValue({ state: 'paid', paymentId: 'pay123' });
  });
  it('rejects an unsigned buyer before reading or saving an order', async () => {
    mocks.verify.mockResolvedValue(null);
    await expect(saveBuyerCardOrder('invalid', order)).rejects.toThrow('sign in');
    expect(mocks.one).not.toHaveBeenCalled(); expect(mocks.upsert).not.toHaveBeenCalled();
  });
  it('keeps card checkout available during Firestore 429 and replaces buyer-supplied price and access with the monthly plan', async () => {
    mocks.one.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({ data: { user_id: 'buyer', data: order }, error: null });
    await saveBuyerCardOrder('signed', order);
    const saved = mocks.upsert.mock.calls[0]?.[0] as { id: string; data: typeof order } | undefined;
    expect(saved?.id).toBe('card-order:tx123');
    expect(saved?.data.amount).toBe(15000);
    expect(saved?.data.duration_days).toBe(30);
    expect(saved?.data.device_limit).toBe(4);
  });
  it('never grants membership while the provider payment is pending', async () => {
    mocks.one.mockResolvedValue({ data: { user_id: 'buyer', data: order }, error: null });
    mocks.state.mockResolvedValue({ state: 'pending', paymentId: null });
    await expect(completeBuyerCardOrder('signed', 'tx123')).rejects.toThrow('not been confirmed');
    expect(mocks.upsert).not.toHaveBeenCalled(); expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not mark payment completed when membership activation fails', async () => {
    mocks.one.mockResolvedValueOnce({ data: { user_id: 'buyer', data: order }, error: null }).mockResolvedValueOnce({ data: null, error: null });
    mocks.upsert.mockResolvedValue({ error: { message: 'unavailable' } });
    await expect(completeBuyerCardOrder('signed', 'tx123')).rejects.toThrow('activate');
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('does not extend a membership twice when confirmation retries', async () => {
    mocks.one.mockResolvedValueOnce({ data: { user_id: 'buyer', data: order }, error: null }).mockResolvedValueOnce({ data: { id: 'card-subscription:tx123' }, error: null });
    await completeBuyerCardOrder('signed', 'tx123');
    expect(mocks.upsert).not.toHaveBeenCalled(); expect(mocks.update).toHaveBeenCalledOnce();
  });
});