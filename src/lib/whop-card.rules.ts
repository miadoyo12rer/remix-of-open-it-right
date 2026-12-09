export function cardMinorAmount(amount: number, currency: string) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Invalid payment amount.');
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return Math.round(amount * 10 ** digits);
}
export function requireCardOrder(order: Record<string, unknown> | null, uid: string) {
  if (!order || order['user_id'] !== uid) throw new Error('Payment not found for this account.');
  if (order['method'] !== 'card') throw new Error('This is not a card payment.');
  if (['completed', 'expired', 'failed'].includes(String(order['status']))) throw new Error('Start a new card payment for this plan.');
  cardMinorAmount(Number(order['amount']), String(order['currency']));
  return order;
}
