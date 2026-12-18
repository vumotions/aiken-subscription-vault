"use client";

import { useEffect, useState } from "react";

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

const Icon = ({ tone }: { tone: ToastTone }) => {
  if (tone === "pending")
    return (
      <svg viewBox="0 0 16 16" fill="none" className="toast-spin" aria-hidden>
        <path d="M8 2.5a5.5 5.5 0 1 0 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  if (tone === "success")
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d="M3.5 8.4 6.6 11.4 12.5 4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (tone === "error")
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden>
        <path d="M5 5l6 6M11 5l-6 6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
};

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const onToast = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setToasts((list) => [...list.filter((x) => x.id !== t.id), t].slice(-3));
      clearTimeout(timers.get(t.id));
      if (t.tone !== "pending") {
        const ms = t.duration ?? (t.tone === "error" ? 7000 : 5000);
        timers.set(t.id, setTimeout(() => setToasts((list) => list.filter((x) => x.id !== t.id)), ms));
      }
    };
    window.addEventListener(EVENT, onToast);
    return () => {
      window.removeEventListener(EVENT, onToast);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="toaster" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.tone === "pending" ? "info" : t.tone}`} role="status">
          <span className="toast-icon">
            <Icon tone={t.tone} />
          </span>
          <span className="toast-text">{t.text}</span>
          {t.action ? (
            <a className="toast-action" href={t.action.href} target="_blank" rel="noreferrer">
              {t.action.label}
            </a>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** Turn wallet / ledger errors into one plain, actionable sentence.
 *
 *  CIP-30 APIError codes: -1 invalid request, -2 internal error, -3 refused,
 *  -4 account changed. A wallet with no account yet (e.g. Lace still on its
 *  welcome screen) refuses with -3 *without ever showing a prompt*, so "you
 *  declined" would blame the user for something they never saw — the -3 copy
 *  covers both cases and says what to do. The wallet's own `info` text, when
 *  present, is appended so nothing is hidden. */
export function friendlyError(e: unknown, walletName?: string): string {
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
  if (typeof console !== "undefined") console.error("[vault]", raw);
  const m = raw.toLowerCase();
  const w = walletName ?? "your wallet";
  const code = m.match(/"code"\s*:\s*(-?\d+)/)?.[1];
  const info = raw.match(/"info"\s*:\s*"([^"]{1,120})"/)?.[1];
  const tail = info ? ` (${w}: “${info}”)` : "";

  if (code === "-3")
    return `${w} refused the connection. If no prompt appeared, open ${w} and create or restore a wallet first, then try again.${tail}`;
  if (code === "-2") return `${w} hit an internal error. Unlock it, check a wallet is set up, then try again.${tail}`;
  if (code === "-4") return `The account in ${w} changed. Reconnect to continue.`;
  if (code === "-1") return `${w} rejected the request as invalid.${tail}`;
  if (/user declined|user reject|denied|canceled by user|cancelled by user/.test(m))
    return "You cancelled the signature in your wallet — nothing was sent.";
  if (/insufficient|not enough|utxo balance/.test(m)) return "Not enough test ADA in this wallet — top it up from the Preprod faucet.";
  if (/mainnet|networkid|wrong network/.test(m)) return `${w} is on the wrong network. Switch it to Preprod.`;
  if (/deadline not reached|outsidevalidity/.test(m)) return "Too early — this vault isn't due for a charge yet.";
  if (/failed to fetch|network error|timeout/.test(m)) return "Couldn't reach the Cardano network. Check your connection and try again.";
  return raw.length > 140 ? `${raw.slice(0, 140)}…` : raw;
}
