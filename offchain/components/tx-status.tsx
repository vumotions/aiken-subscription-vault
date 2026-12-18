"use client";

import { useCallback, useState } from "react";
import { friendlyError, toast } from "./toaster";
import { waitForConfirmation } from "@/lib/confirm";

/** Runs a tx-producing async fn and reports it through the app toaster:
 *  "Sign … in your wallet" while pending, then "… submitted" with an explorer
 *  link, or the failure in one plain sentence. */
export function useTxRunner() {
  const [pending, setPending] = useState(false);

  const run = useCallback(async (fn: () => Promise<string>, label: string, onConfirmed?: () => void) => {
    const id = toast({ tone: "pending", text: `${label} — sign it in your wallet…` });
    setPending(true);
    try {
      const hash = await fn();
      const action = { label: "View tx ↗", href: `https://preprod.cardanoscan.io/transaction/${hash}` };
      toast({ id, tone: "pending", text: `${label} submitted — waiting for a block…`, action });
      setPending(false);
      const ok = await waitForConfirmation(hash);
      toast({
        id,
        tone: ok ? "success" : "info",
        text: ok ? `${label} confirmed on-chain` : `${label} is still pending — check the explorer`,
        action,
        duration: 9000,
      });
      if (ok) onConfirmed?.();
    } catch (e) {
      toast({ id, tone: "error", text: `${label} failed — ${friendlyError(e)}` });
    } finally {
      setPending(false);
    }
  }, []);

  const notify = useCallback((label: string, message: string) => {
    toast({ tone: "info", text: `${label}: ${message}` });
  }, []);

  // Toasts render in the app-wide <Toaster />; kept for call-site compatibility.
  const node = null;
  return { run, notify, node, pending };
}
