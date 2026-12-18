"use client";

import { useCallback, useState } from "react";

type TxState =
  | { kind: "idle" }
  | { kind: "pending"; label: string }
  | { kind: "success"; label: string; hash: string }
  | { kind: "error"; label: string; message: string };

/** Runs a tx-producing async fn and surfaces pending/success/error as a toast. */
export function useTxRunner() {
  const [state, setState] = useState<TxState>({ kind: "idle" });

  const run = useCallback(async (fn: () => Promise<string>, label: string) => {
    setState({ kind: "pending", label });
    try {
      const hash = await fn();
      setState({ kind: "success", label, hash });
    } catch (e) {
      setState({ kind: "error", label, message: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  const notify = useCallback(
    (label: string, message: string) => setState({ kind: "error", label, message }),
    [],
  );

  const node = <TxToast state={state} onDismiss={() => setState({ kind: "idle" })} />;
  return { run, notify, node, pending: state.kind === "pending" };
}

function TxToast({ state, onDismiss }: { state: TxState; onDismiss: () => void }) {
  if (state.kind === "idle") return null;

  const accent =
    state.kind === "success"
      ? "var(--lx-success)"
      : state.kind === "error"
        ? "var(--lx-danger)"
        : "var(--lx-ink-secondary)";

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        right: "var(--lx-s-5)",
        bottom: "var(--lx-s-5)",
        zIndex: 200,
        width: 340,
        maxWidth: "calc(100vw - 2rem)",
        padding: "var(--lx-s-4)",
        borderRadius: "var(--lx-r-card)",
        background: "linear-gradient(180deg, rgb(26 26 28 / 98%), rgb(18 18 20 / 98%))",
        border: "1px solid var(--lx-line)",
        boxShadow: "0 28px 64px -24px rgb(0 0 0 / 78%)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        color: "var(--lx-ink)",
        display: "grid",
        gap: "var(--lx-s-2)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 8, height: 8, borderRadius: 999, background: accent, flex: "0 0 auto" }} />
        <strong style={{ fontSize: "0.9375rem", flex: 1 }}>
          {state.kind === "pending" && `${state.label}…`}
          {state.kind === "success" && `${state.label} submitted`}
          {state.kind === "error" && `${state.label} failed`}
        </strong>
        <button
          onClick={onDismiss}
          aria-label="Dismiss"
          style={{ background: "transparent", border: 0, color: "var(--lx-ink-muted)", cursor: "pointer", fontSize: 18, lineHeight: 1 }}
        >
          ×
        </button>
      </div>

      {state.kind === "pending" && (
        <span className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
          Building and submitting on Preprod…
        </span>
      )}
      {state.kind === "success" && (
        <a
          className="lx-cap"
          href={`https://preprod.cardanoscan.io/transaction/${state.hash}`}
          target="_blank"
          rel="noreferrer"
          style={{ color: "var(--lx-ink-secondary)", wordBreak: "break-all", textDecoration: "none" }}
        >
          {state.hash.slice(0, 16)}…{state.hash.slice(-8)} ↗
        </a>
      )}
      {state.kind === "error" && (
        <span className="lx-cap" style={{ color: "var(--lx-ink-muted)", wordBreak: "break-word" }}>
          {state.message.slice(0, 180)}
        </span>
      )}
    </div>
  );
}
