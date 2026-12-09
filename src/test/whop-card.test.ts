import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cardMinorAmount, requireCardOrder } from '@/lib/whop-card.rules';
const mocks = vi.hoisted(() => ({ verify: vi.fn(), read: vi.fn(), stored: vi.fn(), call: vi.fn() }));
vi.mock('@/lib/card-orders.server', () => ({ readStoredCardOrder: mocks.stored }));
vi.mock('@/lib/r2-upload.server', () => ({ verifyUploader: mocks.verify }));
vi.mock('@/lib/developer-api', () => ({ fsGet: mocks.read }));
vi.mock('@/lib/payment-keys.server', () => ({ paymentKey: () => 'biz_test_account' }));
vi.mock('@/lib/whop.server', () => ({ whopCall: mocks.call, whopTitle: (name: string) => name }));
import { confirmCard, prepareCard } from '@/lib/whop-card.server';
const order = { user_id:'buyer', method:'card', status:'pending', amount:25000, currency:'UGX', plan_name:'1 MONTH', reference:'reference1234' };
describe('custom Whop card checkout', () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.stored.mockResolvedValue(null); mocks.verify.mockResolvedValue({uid:'buyer'}); mocks.read.mockResolvedValue(order); mocks.call.mockResolvedValue({id:'pay_test',status:'pending',client_secret:'test-only-client-secret'}); });
  it('prepares database card orders without reading Firestore during a 429', async () => {
    mocks.stored.mockResolvedValue(order);
    mocks.read.mockRejectedValue(new Error('firestore 429'));
    expect((await prepareCard('signed-test','tx123')).amount).toBe(25000);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it('keeps a UGX 25,000 plan at 25,000 minor units', () => expect(cardMinorAmount(25000,'UGX')).toBe(25000));
  it('converts a USD 12.50 plan to 1,250 minor units', () => expect(cardMinorAmount(12.5,'USD')).toBe(1250));
  it('rejects an order owned by another signed-in user', () => expect(() => requireCardOrder(order,'other')).toThrow('this account'));
  it('rejects anonymous charge requests before reading a payment', async () => {
    mocks.verify.mockResolvedValue(null);
    await expect(confirmCard({ idToken:'invalid',txId:'tx123',confirmationToken:'ctok_test',origin:'https://example.com' })).rejects.toThrow('sign in');
    expect(mocks.read).not.toHaveBeenCalled(); expect(mocks.call).not.toHaveBeenCalled();
  });
  it('does not create a payment for another buyer’s transaction', async () => {
    mocks.read.mockResolvedValue({...order,user_id:'other'});
    await expect(confirmCard({idToken:'signed-test',txId:'tx123',confirmationToken:'ctok_test',origin:'https://example.com'})).rejects.toThrow('this account');
    expect(mocks.call).not.toHaveBeenCalled();
  });
  it('prepares the amount from the saved transaction', async () => {
    const result=await prepareCard('signed-test','tx123');
    expect(result.amount).toBe(25000); expect(result.minorAmount).toBe(25000);
  });
  it('charges the saved amount with a stable order idempotency key and token only', async () => {
    await confirmCard({idToken:'signed-test',txId:'tx123',confirmationToken:'ctok_test',origin:'https://example.com'});
    const args=mocks.call.mock.calls[0];
    if (!args) throw new Error('Whop was not called');
    const init=args[1] as RequestInit;
    const body=JSON.parse(String(init.body)) as { variant:{initial_price:number}; confirmation_token:string;metadata:{tx_id:string} };
    expect(body.variant.initial_price).toBe(25000); expect(body.confirmation_token).toBe('ctok_test'); expect(body.metadata.tx_id).toBe('tx123');
    expect(new Headers(init.headers).get('Idempotency-Key')).toBe('mmx-custom-card-tx123');
  });
  it('rejects already-completed orders before charging', () => expect(() => requireCardOrder({...order,status:'completed'},'buyer')).toThrow('new card payment'));
});
