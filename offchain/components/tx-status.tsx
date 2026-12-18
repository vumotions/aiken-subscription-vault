"use client";

import { useCallback, useRef, useState } from "react";
import { friendlyError, toast } from "./toaster";
import { waitForConfirmation } from "@/lib/confirm";

/** Runs a tx-producing async fn and reports it through the app toaster:
 *  "Sign … in your wallet" while pending, then "… submitted" with an explorer
 *  link, or the failure in one plain sentence. */
export function useTxRunner() {
  // Label of the action awaiting a signature, so only its button spins.
  const busyRef = useRef<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(async (fn: () => Promise<string>, label: string, onConfirmed?: () => void) => {
    if (busyRef.current) {
      toast({ tone: "info", text: `Finish the ${busyRef.current.toLowerCase()} in your wallet first` });
      return;
    }
    busyRef.current = label;
    const id = toast({ tone: "pending", text: `${label} — sign it in your wallet…` });
    setBusy(label);
    try {
      const hash = await fn();
      const action = { label: "View tx ↗", href: `https://preprod.cardanoscan.io/transaction/${hash}` };
      toast({ id, tone: "pending", text: `${label} submitted — waiting for a block…`, action });
      busyRef.current = null;
      setBusy(null);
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
      toast({ id, tone: "error", text: `${label} failed · ${friendlyError(e)}` });
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  }, []);

  const notify = useCallback((label: string, message: string) => {
    toast({ tone: "info", text: `${label}: ${message}` });
  }, []);

  // Toasts render in the app-wide <Toaster />; kept for call-site compatibility.
  const node = null;
  return { run, notify, node, busy, pending: busy !== null };
}
