import { lazy, Suspense, useEffect, useState } from "react";
import { CreditCard, Loader2, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardLogo } from "@/components/auth/PaymentLogos";
import { checkWhopPayment } from "@/lib/whop.functions";
const WhopCheckoutEmbed = lazy(() => import("@whop/checkout/react").then((m) => ({ default: m.WhopCheckoutEmbed })));

/** Card payments use Whop's own embedded checkout (their fields and design); wallets use the hosted page. */
export default function WhopEmbed({
  sessionId,
  txId,
  onDone,
  email,
  hosted = false,
}: {
  sessionId: string;
  hosted?: boolean;
  txId?: string | undefined;
  email?: string | undefined;
  onDone?: () => void;
}) {
  const inline = !hosted && sessionId.startsWith("ch_");
  const [open, setOpen] = useState(inline);
  const [loaded, setLoaded] = useState(false);
  const url = sessionId.startsWith("http") ? sessionId : `https://whop.com/checkout/${sessionId}/`;

  useEffect(() => {
    if (!open || !txId) return;
    let stop = false;
    const t = setInterval(async () => {
      try {
        const r = await checkWhopPayment({ data: { txId, ...(sessionId.startsWith("ch_") ? { sessionId } : {}) } });
        if (!stop && r.paid) {
          stop = true;
          setOpen(false);
          onDone?.();
        }
      } catch {
        /* keep waiting */
      }
    }, 4000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [open, txId, sessionId, onDone]);

  if (inline) {
    // Whop's own checkout sits right here on the page: their fields, wallets and one-click pay.
    return (
      <Suspense fallback={<div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin" /></div>}>
        <WhopCheckoutEmbed sessionId={sessionId} theme="system" {...(email ? { prefill: { email } } : {})} {...(txId ? { returnUrl: `${window.location.origin}/pay/${txId}?whop=return` } : {})} onComplete={() => { setOpen(false); onDone?.(); }} fallback={<div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin" /></div>} />
      </Suspense>
    );
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setLoaded(false);
          setOpen(true);
        }}
        aria-label="Pay with card"
        className="flex min-h-11 w-full items-center justify-center gap-2.5 overflow-hidden rounded-md bg-plan-button bg-plan-cta px-4 text-[15px] font-extrabold text-plan-foreground transition hover:brightness-105"
      >
        <CreditCard className="size-5 shrink-0" />
        <span>Pay with card</span>
        <span className="ml-1 hidden shrink-0 items-center rounded bg-background px-1 py-0.5 min-[360px]:inline-flex"><CardLogo /></span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) onDone?.();
        }}
      >
        <DialogContent
          onInteractOutside={(e) => e.preventDefault()}
          className="flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-[820px] flex-col gap-0 overflow-hidden border-plan-border bg-plan-surface bg-plan-gradient p-0 text-plan-foreground [&>button]:hidden"
        >
          <DialogHeader className="shrink-0 border-b border-plan-border bg-plan-header px-5 py-4 text-left">
            <div className="flex items-center justify-between gap-3">
              <div><p className="font-bold text-plan-accent">MOVIE MAX</p><DialogTitle className="text-base">Card payment</DialogTitle></div>
              <Button type="button" variant="ghost" size="icon" aria-label="Close card payment" onClick={() => { setOpen(false); onDone?.(); }}><X /></Button>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-plan-foreground/70"><ShieldCheck className="size-3.5" /> Secure payment with Whop</p>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {hosted ? <>
              {!loaded && <div className="absolute inset-x-0 top-1/2 grid place-items-center"><Loader2 className="size-6 animate-spin" /></div>}
              <iframe title="Secure wallet checkout" src={url} onLoad={() => setLoaded(true)} allow="payment *; publickey-credentials-get *" className="min-h-[600px] w-full border-0" />
            </>  : sessionId.startsWith("ch_") ? <Suspense fallback={<div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin" /></div>}><div className="min-h-[560px] bg-white"><WhopCheckoutEmbed sessionId={sessionId} theme="light" {...(email ? { prefill: { email } } : {})} {...(txId ? { returnUrl: `${window.location.origin}/pay/${txId}?whop=return` } : {})} onComplete={() => { setOpen(false); onDone?.(); }} fallback={<div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin text-neutral-500" /></div>} /></div></Suspense> : <p role="alert" className="p-5 text-sm">Choose a membership plan before paying.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
