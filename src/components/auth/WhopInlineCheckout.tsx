import { useMemo, useState } from "react";
import { loadWhop } from "@whop/elements";
import { WhopElements, Checkout, CheckoutElement } from "@whop/elements-react";
import { Loader2 } from "lucide-react";

/** Whop Elements' full checkout (Whop's own fields, wallets, one-click pay) mounted inline for a server-created `ch_` configuration. */
export default function WhopInlineCheckout({ configId, returnUrl, onDone, onFail }: { configId: string; returnUrl?: string | undefined; onDone?: () => void; onFail?: (message: string) => void }) {
  const sdk = useMemo(() => loadWhop(), []);
  const [error, setError] = useState("");
  if (error) return <p role="alert" className="p-3 text-sm text-destructive">{error}</p>;
  const spinner = <div className="grid min-h-56 place-items-center"><Loader2 className="size-6 animate-spin text-neutral-500" /></div>;
  return (
    <WhopElements elements={sdk} onLoadError={(e) => { setError(e.message); onFail?.(e.message); }}>
      <Checkout checkoutConfiguration={configId} {...(returnUrl ? { returnUrl } : {})} onComplete={() => onDone?.()} fallback={spinner}>
        <CheckoutElement className="w-full" />
      </Checkout>
    </WhopElements>
  );
}
