import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadWhop } from "@whop/elements";
import { WhopElements, Checkout, ExpressCheckoutElement } from "@whop/elements-react";
import { prepareWhopWallets } from "@/lib/whop.functions";

/**
 * Everything on our page: Whop's real one-press Apple Pay / Google Pay buttons on top,
 * only (no card fields).  Both come from the same server-made `ch_` setup.
 */
export default function WhopInlineCheckout({
  configId,
  returnUrl,
  email,
  name,
  phone,
  country,
  onDone,
}: {
  configId: string;
  returnUrl?: string | undefined;
  email?: string | undefined;
  /** What we already know about the buyer, sent to Whop so they only type card details. */
  name?: string | undefined;
  /** E.164, e.g. +256700000000 */
  phone?: string | undefined;
  /** ISO 3166-1 alpha-2 */
  country?: string | undefined;
  onDone?: () => void;
}) {
  const sdk = useMemo(() => loadWhop(), []);
  const [error, setError] = useState("");
  const [walletsReady, setWalletsReady] = useState(false);

  useEffect(() => {
    // Registers this site with Whop the first time, so their wallet buttons are allowed here.
    void prepareWhopWallets({ data: { origin: window.location.origin } })
      .catch(() => null)
      .finally(() => setWalletsReady(true));
  }, []);

  const spinner = <div className="grid min-h-24 place-items-center"><Loader2 className="size-6 animate-spin opacity-60" /></div>;
  const done = () => onDone?.();

  return (
    <WhopElements elements={sdk} onLoadError={() => setError("The secure payment form could not load. Please refresh and try again.")}>
      <div className="space-y-3">
        {!walletsReady ? spinner : (
          <Checkout checkoutConfiguration={configId} {...(returnUrl ? { returnUrl } : {})} onComplete={done} fallback={spinner}>
            <ExpressCheckoutElement className="w-full" wallets={{ applePay: "auto", googlePay: "auto", payPal: "never" }} />
          </Checkout>
        )}
        {error && <p role="alert" className="text-center text-sm">{error}</p>}
      </div>
    </WhopElements>
  );
}
