import { describe, expect, it } from 'vitest';
import { confirmedCardSubscription, membershipRecord } from '@/lib/card-subscription';
describe('database card membership isolation', () => {
  it('never lists a pending card order as a membership', () => {
    expect(membershipRecord('card-order:123', { tier: 'vip', status: 'pending' })).toBe(false);
  });
  it('keeps paid developer access separate from movie membership', () => {
    expect(membershipRecord('card-subscription:123', { tier: 'api_pro' })).toBe(false);
    expect(membershipRecord('card-subscription:123', { tier: 'api_pro' }, true)).toBe(true);
  });
  it('activates the saved duration with a retry-stable subscription ID', () => {
    const row = confirmedCardSubscription({ id: '123', duration_days: 30, tier: 'vip', user_id: 'buyer', device_limit: 4 }, Date.UTC(2026, 11, 3));
    expect(row.id).toBe('card-subscription:123');
    expect(row.user_id).toBe('buyer');
    expect(row.expires_at).toBe('2027-01-02T00:00:00.000Z');
    expect(row.device_limit).toBe(4);
  });
});