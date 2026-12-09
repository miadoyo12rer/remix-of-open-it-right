/** Private checkout records share the existing JSON record store, never membership lists. */
export const CARD_ORDER_PREFIX = "card-order:";
export const cardOrderId = (txId: string) => `${CARD_ORDER_PREFIX}${txId}`;
export function isCardOrderId(id: string) { return id.startsWith(CARD_ORDER_PREFIX); }