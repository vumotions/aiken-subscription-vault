"use client";

import { useState } from "react";
import { useWallet, useWalletList } from "@meshsdk/react";

/** getlayers-styled wallet connect: a glass button that drops the installed
 *  CIP-30 wallets. No card movement on hover — colour/border only. */
export function WalletConnect() {
  const wallets = useWalletList();
  const { connected, name, connecting, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);

  if (connected) {
    const w = wallets.find((x) => x.name === name);
    return (
      <button
        className="lx-btn lx-btn--secondary"
        onClick={() => disconnect()}
        title="Disconnect"
      >
        {w?.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={w.icon} alt="" width={18} height={18} style={{ borderRadius: 4 }} />
        ) : null}
        <span className="lx-btn__label">{name} · disconnect</span>
      </button>
    );
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        className="lx-btn lx-btn--primary"
        data-pending={connecting ? "true" : "false"}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="lx-btn__label">
          {connecting ? "Connecting…" : "Connect wallet"}
        </span>
      </button>

      {open && !connecting ? (
        <div
          className="lx-glass"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            minWidth: 220,
            padding: "var(--lx-s-2)",
            borderRadius: "var(--lx-r-panel)",
            display: "grid",
            gap: 2,
            zIndex: 40,
          }}
        >
          {wallets.length === 0 ? (
            <span className="lx-cap" style={{ padding: "var(--lx-s-3)" }}>
              No CIP-30 wallet found. Install Eternl, Lace or Nami.
            </span>
          ) : (
            wallets.map((w) => (
              <button
                key={w.name}
                className="lx-btn lx-btn--ghost"
                style={{ justifyContent: "flex-start", width: "100%" }}
                onClick={() => {
                  connect(w.name);
                  setOpen(false);
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.icon} alt="" width={18} height={18} style={{ borderRadius: 4 }} />
                <span className="lx-btn__label">{w.name}</span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
