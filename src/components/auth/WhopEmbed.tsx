import { useEffect, useState } from "react";
import { CreditCard, Loader2, X, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CardLogo } from "@/components/auth/PaymentLogos";
import { checkWhopPayment } from "@/lib/whop.functions";

/** Card payments open Whop's one-click checkout page in a new tab; wallets use the hosted page in a dialog. */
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
  const [open, setOpen] = useState(false);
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
    // Whop's one-click checkout opens on Whop's own page; this page keeps checking for the payment.
    return (
      <div className="space-y-2">
        <Button
          type="button"
          onClick={() => {
            window.open(url, "_blank", "noopener");
            setOpen(true);
          }}
          aria-label="Pay with card"
          className="flex min-h-12 w-full items-center justify-center gap-2.5 overflow-hidden rounded-md bg-plan-button bg-plan-cta px-4 text-[15px] font-extrabold text-plan-foreground transition hover:brightness-105"
        >
          <CreditCard className="size-5 shrink-0" />
          <span>{open ? "Open card checkout again" : "Pay with card"}</span>
          <span className="ml-1 hidden shrink-0 items-center rounded bg-background px-1 py-0.5 min-[360px]:inline-flex"><CardLogo /></span>
        </Button>
        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] opacity-70">
          {open ? <><Loader2 className="size-3.5 animate-spin" /> Finish paying in the Whop tab — we'll confirm it here automatically.</> : <><ShieldCheck className="size-3.5" /> One-click secure checkout by Whop</>}
        </p>
      </div>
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
            </>  : <p role="alert" className="p-5 text-sm">Choose a membership plan before paying.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
