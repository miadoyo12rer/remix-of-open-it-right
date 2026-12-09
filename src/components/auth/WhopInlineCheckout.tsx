import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadWhop } from "@whop/elements";
import { WhopElements, Checkout, CheckoutElement, ExpressCheckoutElement } from "@whop/elements-react";
import { prepareWhopWallets } from "@/lib/whop.functions";

/**
 * Everything on our page: Whop's real one-press Apple Pay / Google Pay buttons on top,
 * and Whop's own card checkout under it. Both come from the same server-made `ch_` setup.
 */
export default function WhopInlineCheckout({
  configId,
  returnUrl,
  email,
  onDone,
}: {
  configId: string;
  returnUrl?: string | undefined;
  email?: string | undefined;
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
        {walletsReady && (
          <Checkout checkoutConfiguration={configId} {...(returnUrl ? { returnUrl } : {})} onComplete={done} fallback={null}>
            <ExpressCheckoutElement className="w-full" wallets={{ applePay: "auto", googlePay: "auto", payPal: "never" }} />
          </Checkout>
        )}
        <Checkout checkoutConfiguration={configId} {...(returnUrl ? { returnUrl } : {})} onComplete={done} fallback={spinner}>
          <CheckoutElement className="w-full" {...(email ? { buyerEmail: email } : {})} />
        </Checkout>
        {error && <p role="alert" className="text-center text-sm">{error}</p>}
      </div>
    </WhopElements>
  );
}
