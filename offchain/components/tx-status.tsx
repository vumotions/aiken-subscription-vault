"use client";

import { useCallback, useState } from "react";
import { friendlyError, toast } from "./toaster";

/** Runs a tx-producing async fn and reports it through the app toaster:
 *  "Sign … in your wallet" while pending, then "… submitted" with an explorer
 *  link, or the failure in one plain sentence. */
export function useTxRunner() {
  const [pending, setPending] = useState(false);

  const run = useCallback(async (fn: () => Promise<string>, label: string) => {
    const id = toast({ tone: "pending", text: `${label} — sign it in your wallet…` });
    setPending(true);
    try {
      const hash = await fn();
      toast({
        id,
        tone: "success",
        text: `${label} submitted to Preprod`,
        action: { label: "View tx ↗", href: `https://preprod.cardanoscan.io/transaction/${hash}` },
        duration: 9000,
      });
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
