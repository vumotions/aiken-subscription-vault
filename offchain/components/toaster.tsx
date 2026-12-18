"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/** App-wide toasts on getlayers' own toast pattern (values read off their
 *  stylesheet): a glass pill centred under the header, a tone-tinted icon
 *  disc, the message, and an optional action pill. One event-driven store so
 *  any component — wallet, tx runner — can raise or update a toast. */

export type ToastTone = "success" | "info" | "error" | "pending";
export type ToastInput = {
  /** Reusing an id updates that toast in place (pending → success/error). */
  id?: string;
  tone: ToastTone;
  text: string;
  action?: { label: string; href: string };
  /** ms before auto-dismiss; pending toasts stay until replaced. */
  duration?: number;
};
type Toast = ToastInput & { id: string };

const EVENT = "vault:toast";
let seq = 0;

export function toast(input: ToastInput): string {
  const id = input.id ?? `t${++seq}`;
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { ...input, id } }));
  return id;
}

/* Icons — getlayers' exact paths: check, exclamation (not a cross), "i". */
const Icon = ({ tone }: { tone: ToastTone }) => (
  <span className="toast-icon" aria-hidden>
    <svg viewBox="0 0 16 16" fill="none" className={tone === "pending" ? "toast-spin" : undefined}>
      {tone === "pending" && <path d="M8 2.5a5.5 5.5 0 1 0 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
      {tone === "success" && (
        <path d="M4.5 8.3l2.3 2.2 4.7-5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {tone === "error" && (
        <>
          <path d="M8 4.6v4.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="8" cy="11.2" r="0.95" fill="currentColor" />
        </>
      )}
      {tone === "info" && (
        <>
          <circle cx="8" cy="4.9" r="0.95" fill="currentColor" />
          <path d="M8 7.4v4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  </span>
);

/** getlayers' Toaster, ported: one toast at a time (a new one replaces the
 *  last), 5s auto-hide or 7s with an action, paused while hovered, and the
 *  same spring — in from 14px above at 0.96 scale, out 10px up at 0.98
 *  (react-spring tension 320 / friction 28 ≈ motion stiffness 320 /
 *  damping 28). Pending toasts wait for their update instead of timing out.
 *  Clicking the toast or pressing Esc dismisses it. */
export function Toaster() {
  const [current, setCurrent] = useState<Toast | null>(null);
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onToast = (e: Event) => setCurrent((e as CustomEvent<Toast>).detail);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCurrent(null);
    window.addEventListener(EVENT, onToast);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(EVENT, onToast);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!current || hovered || current.tone === "pending") return;
    const ms = current.duration ?? (current.action ? 7000 : 5000);
    const t = setTimeout(() => setCurrent(null), ms);
    return () => clearTimeout(t);
  }, [current, hovered]);

  return (
    <div className="toaster" aria-live="polite">
      <AnimatePresence>
        {current ? (
          <motion.div
            key={current.id}
            className={`toast toast--${current.tone === "pending" ? "info" : current.tone}`}
            role={current.tone === "error" ? "alert" : "status"}
            initial={reduced ? false : { opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onPointerEnter={() => setHovered(true)}
            onPointerLeave={() => setHovered(false)}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest(".toast-action")) return;
              setCurrent(null);
            }}
            title="Click to dismiss"
          >
            <Icon tone={current.tone} />
            <span className="toast-text">{current.text}</span>
            {current.action ? (
              <a className="toast-action" href={current.action.href} target="_blank" rel="noreferrer" onClick={() => setCurrent(null)}>
                {current.action.label}
              </a>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Turn wallet / ledger errors into one short line — getlayers toasts are a
 *  single sentence, so the wallet's own wording is recognised and rewritten,
 *  never appended. The raw error still goes to the console.
 *
 *  CIP-30 APIError codes: -1 invalid, -2 internal, -3 refused, -4 account
 *  changed. A wallet with no account yet answers without ever prompting, so
 *  that case is matched on its message before the generic code copy. */
export function friendlyError(e: unknown, walletName?: string): string {
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
  if (typeof console !== "undefined") console.warn("[vault] wallet/tx error:", raw);
  const m = raw.toLowerCase();
  const w = walletName ?? "Your wallet";
  const code = m.match(/"code"\s*:\s*(-?\d+)/)?.[1];

  if (/no (cardano )?wallet|create or restore|no account|not (been )?set ?up/.test(m))
    return `${w} has no wallet yet — create or restore one, then connect.`;
  if (/locked|unlock/.test(m)) return `${w} is locked — unlock it, then connect.`;
  if (/user declined|user reject|denied|cancel(l)?ed by user/.test(m)) return "Signature cancelled — nothing was sent.";
  if (code === "-3") return `${w} refused the connection.`;
  if (code === "-2") return `${w} couldn't respond — unlock it and try again.`;
  if (code === "-4") return `The ${w} account changed — reconnect.`;
  if (code === "-1") return `${w} rejected the request.`;
  if (/less than the \d+ it needs|min.?utxo|minimum ada/.test(m))
    return "A vault would drop below Cardano's 2 ₳ minimum — it needs a top-up first.";
  if (/insufficient|not enough|utxo balance/.test(m)) return "Not enough test ADA — top up from the Preprod faucet.";
  if (/mainnet|networkid|wrong network/.test(m)) return `${w} is on the wrong network — switch to Preprod.`;
  if (/deadline not reached|outsidevalidity/.test(m)) return "Too early — this vault isn't due yet.";
  if (/failed to fetch|network error|timeout/.test(m)) return "Couldn't reach Cardano — check your connection.";
  return "Something went wrong — details are in the browser console.";
}
