import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
const orderInput = z.object({ txId: z.string().uuid(), idToken: z.string().min(20).max(12000) });
export const prepareWhopCard = createServerFn({ method: 'POST' })
  .inputValidator((d) => orderInput.parse(d))
  .handler(async ({ data }) => {
    const { prepareCard } = await import('./whop-card.server');
    return prepareCard(data.idToken, data.txId);
  });
export const confirmWhopCard = createServerFn({ method: 'POST' })
  .inputValidator((d) => orderInput.extend({ confirmationToken: z.string().regex(/^ctok_/).max(500), origin: z.string().url().max(250).refine(v => new URL(v).protocol === 'https:' || new URL(v).hostname === 'localhost') }).parse(d))
  .handler(async ({ data }) => {
    const { confirmCard } = await import('./whop-card.server');
    return confirmCard(data);
  });
