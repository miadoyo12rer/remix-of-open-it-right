import { useEffect, useMemo, useState } from 'react';
import { loadWhop } from '@whop/elements';
import { WhopElements, Payments, CardFields, CardNumberElement, CardExpiryElement, CardCvcElement, BrandingElement, usePayments, useWhop, type Appearance } from '@whop/elements-react';
import { useServerFn } from '@tanstack/react-start';
import { LockKeyhole, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getFbAuth } from '@/lib/firebase';
import { prepareWhopCard, confirmWhopCard } from '@/lib/whop-card.functions';
import { formatAmount } from '@/lib/countries';
import { rememberCardTx } from '@/lib/payments';

type Order = Awaited<ReturnType<typeof prepareWhopCard>>;
const field = 'min-h-11 w-full rounded-md border border-plan-border bg-plan-field px-3 text-sm text-plan-foreground outline-none focus:ring-2 focus:ring-plan-accent/30';
async function token() {
  const user = getFbAuth().currentUser;
  if (!user) throw new Error('Please sign in to pay for this plan.');
  return user.getIdToken();
}
export default function WhopCardFields({ txId, email = '', onDone }: { txId: string; email?: string | undefined; onDone?: (() => void) | undefined }) {
  const prepare = useServerFn(prepareWhopCard);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [appearance, setAppearance] = useState<Appearance | null>(null);
  const sdk = useMemo(() => loadWhop(), []);
  useEffect(() => {
    let active = true;
    const style = getComputedStyle(document.documentElement);
    const value = (name: string) => style.getPropertyValue(name).trim();
    setAppearance({ theme: { appearance: 'light', accentColor: 'gold', grayColor: 'mauve' }, variables: { '--radius': '6px' }, classes: {
      'whop-CardFieldInput': { backgroundColor: value('--plan-field'), color: value('--plan-foreground'), borderColor: value('--plan-border'), borderRadius: '6px', minHeight: '44px' },
      'whop-CardFieldInputFocused': { borderColor: value('--plan-accent') },
      'whop-CardField': { color: value('--plan-foreground'), fontSize: '14px' },
    } });
    void token().then(idToken => prepare({ data: { txId, idToken } })).then(r => { if (active) setOrder(r); }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Card payment unavailable.'); });
    return () => { active = false; };
  }, [txId, prepare]);
  if (error) return <p role="alert" className="p-5 text-sm text-destructive">{error}</p>;
  if (!order || !appearance) return <div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin text-plan-accent" /></div>;
  return <WhopElements elements={sdk} appearance={appearance} onLoadError={e => setError(e.message)}>
    <Payments accountId={order.accountId} currency={order.currency} amount={order.minorAmount} returnUrl={`${window.location.origin}/pay/${txId}?whop=return`}>
      <CardForm order={order} txId={txId} initialEmail={email} onDone={onDone} />
    </Payments>
  </WhopElements>;
}
function CardForm({ order, txId, initialEmail, onDone }: { order: Order; txId: string; initialEmail: string; onDone?: (() => void) | undefined }) {
  const payments = usePayments();
  const whop = useWhop();
  const confirm = useServerFn(confirmWhopCard);
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({ email: initialEmail, name: '', line1: '', country: 'UG' });
  const pay = async () => {
    if (!payments || !whop || !complete || busy) return;
    setBusy(true); setError('');
    try {
      const { confirmationToken } = await payments.createConfirmationToken({ billingDetails: { email: f.email, name: f.name, address: { line1: f.line1, country: f.country } } });
      rememberCardTx(txId);
      const payment = await confirm({ data: { txId, idToken: await token(), confirmationToken, origin: window.location.origin } });
      if (payment.status === 'paid') { onDone?.(); return; }
      if (!payment.clientSecret) throw new Error('Payment is processing. Check its status before trying again.');
      const result = await whop.payments.handleNextAction({ clientSecret: payment.clientSecret });
      if (result.redirected) return;
      if (result.status === 'succeeded' || result.status === 'processing') { onDone?.(); return; }
      throw new Error(result.lastPaymentError?.message ?? 'The payment step was not completed.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Card payment could not complete.'); } finally { setBusy(false); }
  };
  const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
  const countries = Array.from({length:26},(_,i)=>String.fromCharCode(65+i)).flatMap(a=>Array.from({length:26},(_,i)=>a+String.fromCharCode(65+i))).filter(code => countryNames.of(code) !== code && code !== 'ZZ');
  return <form className="grid grid-cols-1 gap-4 px-5 py-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void pay(); }}>
    <div className="flex items-start justify-between gap-3 border-b border-plan-border pb-4 sm:col-span-2"><p className="min-w-0 text-sm font-semibold">{order.planName}</p><p className="shrink-0 text-sm font-bold">{formatAmount(order.amount, order.currency.toUpperCase())}</p></div>
    <label className="block text-xs font-semibold">Email<input required type="email" autoComplete="email" className={`${field} mt-1.5`} value={f.email} onChange={e => setF({...f,email:e.target.value})} /></label>
    <label className="block text-xs font-semibold">Cardholder name<input required autoComplete="cc-name" className={`${field} mt-1.5`} value={f.name} onChange={e => setF({...f,name:e.target.value})} /></label>
    <CardFields onChange={e => setComplete(e.complete)}>
      <div className="space-y-3 sm:col-span-2">
        <div><p className="mb-1.5 text-xs font-semibold">Card number</p><CardNumberElement className="min-h-11" onError={e=>setError(e.message)} /></div>
        <div className="grid grid-cols-2 gap-3"><div><p className="mb-1.5 text-xs font-semibold">Expiry date</p><CardExpiryElement className="min-h-11" onError={e=>setError(e.message)} /></div><div><p className="mb-1.5 text-xs font-semibold">Security code</p><CardCvcElement className="min-h-11" onError={e=>setError(e.message)} /></div></div>
      </div>
    </CardFields>
    <label className="block text-xs font-semibold">Billing address<input required autoComplete="address-line1" className={`${field} mt-1.5`} value={f.line1} onChange={e => setF({...f,line1:e.target.value})} /></label>
    <label className="block text-xs font-semibold">Country<select autoComplete="country" className={`${field} mt-1.5`} value={f.country} onChange={e=>setF({...f,country:e.target.value})}>{countries.map(c=><option key={c} value={c}>{countryNames.of(c)}</option>)}</select></label>
    {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
    <BrandingElement onError={e=>setError(e.message)} />
    <Button type="submit" disabled={!complete || !payments || busy} className="min-h-11 w-full rounded-full bg-plan-button bg-plan-cta text-plan-foreground hover:brightness-105 sm:col-span-2">{busy ? <Loader2 className="animate-spin"/> : <LockKeyhole/>}{busy ? 'Confirming…' : `Pay ${formatAmount(order.amount, order.currency.toUpperCase())}`}</Button>
  </form>;
}
