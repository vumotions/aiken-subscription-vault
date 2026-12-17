"use client";

import { useState } from "react";
import { useWallet, useWalletList } from "@meshsdk/react";

/** Curated Cardano wallet catalogue. The dropdown always lists these; whether
 *  each is installed is decided at runtime against the CIP-30 wallet list. */
const KNOWN_WALLETS = [
  { key: "eternl", label: "Eternl", install: "https://eternl.io/" },
  { key: "lace", label: "Lace", install: "https://www.lace.io/" },
  { key: "nami", label: "Nami", install: "https://namiwallet.io/" },
  { key: "vespr", label: "Vespr", install: "https://vespr.xyz/" },
  { key: "typhoncip30", label: "Typhon", install: "https://typhonwallet.io/" },
  { key: "gerowallet", label: "Gero", install: "https://gerowallet.io/" },
  { key: "yoroi", label: "Yoroi", install: "https://yoroi-wallet.com/" },
] as const;

export function WalletConnect() {
  const installed = useWalletList();
  const { connected, name, connecting, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);

  if (connected) {
    const w = installed.find((x) => x.name === name);
    return (
      <button className="lx-btn lx-btn--glass" onClick={() => disconnect()} title="Disconnect">
        {w?.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={w.icon} alt="" width={18} height={18} style={{ borderRadius: 5 }} />
        ) : null}
        <span className="lx-btn__label" style={{ fontVariantNumeric: "tabular-nums" }}>
          {name} · disconnect
        </span>
      </button>
    );
  }

  // Merge the catalogue with the installed set (so install status shows per row).
  const rows = KNOWN_WALLETS.map((k) => {
    const found = installed.find(
      (w) => w.name === k.key || w.name.toLowerCase() === k.label.toLowerCase(),
    );
    return { ...k, found };
  });

  return (
    <div style={{ position: "relative" }}>
      <button
        className="lx-btn lx-btn--glass"
        data-pending={connecting ? "true" : "false"}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="lx-btn__label">{connecting ? "Connecting…" : "Connect wallet"}</span>
      </button>

      {open && !connecting ? (
        <div
          className="lx-glass"
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            width: 268,
            padding: "var(--lx-s-2)",
            borderRadius: "var(--lx-r-panel)",
            display: "grid",
            gap: 2,
            zIndex: 60,
          }}
        >
          <div
            className="lx-cap"
            style={{ padding: "var(--lx-s-2) var(--lx-s-3) var(--lx-s-1)", color: "var(--lx-ink-muted)" }}
          >
            Connect a wallet
          </div>
          {rows.map((r) => {
            const common = {
              display: "flex",
              alignItems: "center",
              gap: 10,
              width: "100%",
              padding: "10px 12px",
              borderRadius: "var(--lx-r-control)",
              fontSize: "0.9375rem",
              textAlign: "left" as const,
            };
            const iconBox = (
              <span
                aria-hidden
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 8,
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                  background: "rgb(255 255 255 / 7%)",
                  boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 6%)",
                  flex: "0 0 auto",
                }}
              >
                {r.found?.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.found.icon} alt="" width={30} height={30} />
                ) : (
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--lx-ink-secondary)" }}>
                    {r.label[0]}
                  </span>
                )}
              </span>
            );

            return r.found ? (
              <button
                key={r.key}
                onClick={() => {
                  connect(r.found!.name);
                  setOpen(false);
                }}
                style={{ ...common, background: "transparent", border: 0, color: "var(--lx-ink)", cursor: "pointer" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "rgb(255 255 255 / 6%)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                {iconBox}
                <span style={{ flex: 1 }}>{r.label}</span>
                <span className="lx-cap" style={{ color: "var(--lx-success)" }}>
                  Detected
                </span>
              </button>
            ) : (
              <a
                key={r.key}
                href={r.install}
                target="_blank"
                rel="noreferrer"
                style={{ ...common, color: "var(--lx-ink-muted)", textDecoration: "none" }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "rgb(255 255 255 / 4%)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                {iconBox}
                <span style={{ flex: 1 }}>{r.label}</span>
                <span className="lx-cap" style={{ color: "var(--lx-ink-faint)" }}>
                  Install ↗
                </span>
              </a>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
