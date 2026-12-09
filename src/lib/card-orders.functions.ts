import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
const caller = z.object({ idToken: z.string().min(20).max(12000), txId: z.string().uuid() });
const order = z.object({
  id: z.string().uuid(), user_id: z.string().min(1).max(200), method: z.literal('card'),
  status: z.enum(['pending', 'awaiting_scan']), amount: z.number().positive().finite(),
  base_amount: z.number().positive().finite(), currency: z.string().regex(/^[A-Z]{3}$/),
  plan_id: z.string().min(1).max(200), plan_name: z.string().min(1).max(200),
  tier: z.string().min(1).max(200), duration_days: z.number().positive().max(3660),
  device_limit: z.number().int().positive().max(100), reference: z.string().min(1).max(200),
  created_at: z.string().datetime(),
});
export const saveCardOrder = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ idToken: caller.shape.idToken, order }))
  .handler(async ({ data }) => {
    const { saveBuyerCardOrder } = await import('./card-orders.server');
    return saveBuyerCardOrder(data.idToken, data.order);
  });
export const readCardOrder = createServerFn({ method: 'POST' })
  .inputValidator(caller)
  .handler(async ({ data }) => {
    const { readBuyerCardOrder } = await import('./card-orders.server');
    return readBuyerCardOrder(data.idToken, data.txId);
  });
export const completeCardOrder = createServerFn({ method: 'POST' })
  .inputValidator(caller)
  .handler(async ({ data }) => {
    const { completeBuyerCardOrder } = await import('./card-orders.server');
    return completeBuyerCardOrder(data.idToken, data.txId);
  });