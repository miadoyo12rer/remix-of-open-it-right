import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ShoppingBag, RefreshCw } from 'lucide-react';
import { relworx } from '@/lib/relworx';
import { Button } from '@/components/ui/button';
import { Panel, softField } from './ui';

type Product = { code: string; name: string; has_price_list: boolean; has_choice_list: boolean };
type Option = { code?: string; id?: string; value?: string; name?: string; label?: string; price?: number };
export function RelworxProducts() {
  const q = useQuery({ queryKey: ['relworx-products'], queryFn: async () => (await relworx.api('GET', '/api/products')).products as Product[], retry: false });
  const [code, setCode] = useState('');
  const [f, setF] = useState({ receiver: '', phone: '', amount: '', location: '', priceCode: '' });
  const [validated, setValidated] = useState<{ reference: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const product = q.data?.find(p => p.code === code);
  const prices = useQuery({ queryKey: ['relworx-prices', code], enabled: !!product?.has_price_list, queryFn: async () => (await relworx.api('GET', `/api/products/price-list?code=${encodeURIComponent(code)}`)).price_list as Option[], retry: false });
  const choices = useQuery({ queryKey: ['relworx-choices', code], enabled: !!product?.has_choice_list, queryFn: async () => (await relworx.api('GET', `/api/products/choice-list?code=${encodeURIComponent(code)}`)).choice_list as Option[], retry: false });
  const change = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setValidated(null); setResult(''); };
  const run = async () => {
    setBusy(true);
    try {
      if (validated) {
        if (!window.confirm(`Purchase ${product?.name ?? code} for UGX ${f.amount}? This deducts money from the Relworx wallet.`)) return;
        const response = await relworx.api('POST', '/api/products/purchase', { validation_reference: validated.reference });
        setResult(`${response.message ?? 'Purchase submitted'} · ${response.internal_reference ?? ''}`);
        setValidated(null);
        toast.success('Product purchase submitted');
      } else {
        const response = await relworx.api('POST', '/api/products/validate', {
          reference: `MMX-P-${crypto.randomUUID().slice(0, 28)}`, msisdn: f.receiver,
          contact_phone: f.phone, amount: Number(f.amount), product_code: f.priceCode || code,
          ...(f.location ? { location_id: f.location } : {}),
        });
        if (!response.validation_reference) throw new Error('Relworx did not validate this product.');
        setValidated({ reference: response.validation_reference, name: response.customer_name ?? '' });
      }
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Request failed'); } finally { setBusy(false); }
  };
  return <Panel title="Uganda · Relworx products" action={<Button variant="ghost" size="icon" aria-label="Refresh Relworx products" onClick={() => void q.refetch()}><RefreshCw className="size-4" /></Button>}>
    {q.error && <p className="text-sm text-destructive">{q.error instanceof Error ? q.error.message : 'Products unavailable'}</p>}
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void run(); }}>
      <label className="text-xs">Product<select required className={softField} value={code} onChange={e => { setCode(e.target.value); setValidated(null); setF({ receiver:'',phone:'',amount:'',location:'',priceCode:'' }); }}><option value="">{q.isLoading ? 'Loading…' : 'Select a product'}</option>{q.data?.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
      {product?.has_price_list && <label className="text-xs">Package<select className={softField} required value={f.priceCode} onChange={e => { const option = prices.data?.find(p => p.code === e.target.value); change({ priceCode: e.target.value, amount: String(option?.price ?? '') }); }}><option value="">Select a package</option>{prices.data?.map(p => <option key={p.code} value={p.code}>{p.name} · UGX {p.price}</option>)}</select></label>}
      {product?.has_choice_list && <label className="text-xs">Location<select required className={softField} value={f.location} onChange={e => change({location:e.target.value})}><option value="">Select a location</option>{choices.data?.map(p => <option key={p.id ?? p.code ?? p.value} value={p.id ?? p.code ?? p.value}>{p.name ?? p.label}</option>)}</select></label>}
      <label className="text-xs">Recipient / meter number<input required className={softField} value={f.receiver} onChange={e => change({receiver:e.target.value})} /></label>
      <label className="text-xs">Contact phone<input required className={softField} value={f.phone} onChange={e => change({phone:e.target.value})} /></label>
      <label className="text-xs">Amount (UGX)<input required type="number" min="1" max="5000000" className={softField} value={f.amount} onChange={e => change({amount:e.target.value})} /></label>
      {validated && <p className="text-sm sm:col-span-2">Validated {validated.name || 'recipient'} · UGX {Number(f.amount).toLocaleString()}</p>}
      {result && <p className="break-all text-sm sm:col-span-2">{result}</p>}
      {(prices.error || choices.error) && <p className="text-sm text-destructive sm:col-span-2">Relworx could not load product options.</p>}
      <Button type="submit" disabled={busy || !code || !!prices.error || !!choices.error}><ShoppingBag className="size-4" />{busy ? 'Processing…' : validated ? 'Purchase product' : 'Validate product'}</Button>
    </form>
  </Panel>;
}
