"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet, useWalletList } from "@meshsdk/react";
import { SlidingThumb } from "@/shared/ui/motion/sliding-thumb";

/** Curated Cardano wallet catalogue. The dropdown always lists these; install
 *  state is resolved at runtime against the CIP-30 wallet list. Every entry
 *  ships a bundled brand mark, so a row never falls back to a letter chip. */
const KNOWN_WALLETS = [
  { key: "eternl", label: "Eternl", install: "https://eternl.io/", icon: "/wallets/eternl.png" },
  { key: "lace", label: "Lace", install: "https://www.lace.io/", icon: "/wallets/lace.png" },
  { key: "nami", label: "Nami", install: "https://namiwallet.io/", icon: "/wallets/nami.svg" },
  { key: "vespr", label: "Vespr", install: "https://vespr.xyz/", icon: "/wallets/vespr.png" },
  { key: "typhoncip30", label: "Typhon", install: "https://typhonwallet.io/", icon: "/wallets/typhon.svg" },
  { key: "gerowallet", label: "Gero", install: "https://gerowallet.io/", icon: "/wallets/gero.png" },
  { key: "yoroi", label: "Yoroi", install: "https://yoroi-wallet.com/", icon: "/wallets/yoroi.png" },
] as const;

/** Event any CTA can dispatch to raise the wallet picker in the header. */
export const OPEN_WALLET_EVENT = "vault:open-wallet";

export function openWalletPicker() {
  window.scrollTo({ top: 0, behavior: "smooth" });
  window.dispatchEvent(new Event(OPEN_WALLET_EVENT));
}

export function WalletConnect() {
  const installed = useWalletList();
  const { connected, name, connecting, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_WALLET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WALLET_EVENT, onOpen);
  }, []);

  // Close on outside pointer or Escape — standard popover UX.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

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

  const rows = KNOWN_WALLETS.map((k) => {
    const found = installed.find(
      (w) => w.name === k.key || w.name.toLowerCase() === k.label.toLowerCase(),
    );
    // Installed wallet's own icon wins; else the bundled brand art.
    const art = found?.icon ?? ("icon" in k ? k.icon : undefined);
    return { ...k, found, art };
  });

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        className="lx-btn lx-btn--glass"
        aria-haspopup="menu"
        aria-expanded={open}
        data-pending={connecting ? "true" : "false"}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="lx-btn__label">{connecting ? "Connecting…" : "Connect wallet"}</span>
      </button>

      {open && !connecting ? (
        <div
          role="menu"
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            right: 0,
            width: 280,
            padding: "var(--lx-s-2)",
            borderRadius: "var(--lx-r-panel)",
            // Solid, not translucent — the dropdown must not let the page bleed through.
            background: "linear-gradient(180deg, rgb(26 26 28 / 98%), rgb(18 18 20 / 98%))",
            border: "1px solid var(--lx-line)",
            boxShadow: "var(--lx-glass-ring), 0 28px 64px -24px rgb(0 0 0 / 78%)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            display: "grid",
            gap: 4,
            zIndex: 80,
          }}
        >
          <div
            className="lx-cap"
            style={{ padding: "6px 10px 2px", color: "var(--lx-ink-muted)", letterSpacing: "0.02em" }}
          >
            Connect a wallet
          </div>

          {/* Same highlight the mega menu and ⌘K dialog use, verbatim, so the
              three sliding thumbs across the app read as one component. */}
          <style>{`.wc-thumb{position:absolute;inset:0 auto auto 0;border-radius:10px;background:linear-gradient(rgb(255 255 255 / 10%), rgb(255 255 255 / 3.5%));box-shadow:inset 0 1px 0 rgb(255 255 255 / 10%), inset 0 0 0 1px rgb(255 255 255 / 5%);pointer-events:none;z-index:0;}`}</style>
          <div
            ref={listRef}
            style={{ position: "relative", display: "grid", gap: 2 }}
            onMouseLeave={() => setHovered(null)}
          >
            <SlidingThumb containerRef={listRef} activeSelector='[data-active="true"]' className="wc-thumb" />
            {rows.map((r, i) => {
              const common = {
                display: "flex",
                alignItems: "center",
                gap: 11,
                width: "100%",
                padding: "9px 10px",
                borderRadius: 10,
                fontSize: "0.9375rem",
                fontWeight: 500,
                textAlign: "left" as const,
                position: "relative" as const,
                zIndex: 1,
              };
              const iconBox = (
                <span
                  aria-hidden
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    display: "grid",
                    placeItems: "center",
                    overflow: "hidden",
                    flex: "0 0 auto",
                    background: "rgb(255 255 255 / 6%)",
                    boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 8%)",
                  }}
                >
                  {/* Fixed box, image inset with real padding — the source
                      marks aren't trimmed consistently (some bleed to their
                      canvas edge, others sit inside a transparent margin), so
                      every icon is forced to the same visual weight here
                      rather than trusting each PNG/SVG's own crop. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={r.art}
                    alt=""
                    style={{ width: "68%", height: "68%", objectFit: "contain", display: "block" }}
                  />
                </span>
              );
              const statusDetected = (
                <span className="lx-cap" style={{ color: "var(--lx-success)", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: "var(--lx-success)" }} />
                  Detected
                </span>
              );
              const statusInstall = (
                <span className="lx-cap" style={{ color: "var(--lx-ink-faint)" }}>Install ↗</span>
              );

              return r.found ? (
                <button
                  key={r.key}
                  role="menuitem"
                  data-active={hovered === i ? "true" : undefined}
                  onMouseEnter={() => setHovered(i)}
                  onFocus={() => setHovered(i)}
                  onClick={() => {
                    connect(r.found!.name);
                    setOpen(false);
                  }}
                  style={{ ...common, background: "transparent", border: 0, color: "var(--lx-ink)", cursor: "pointer" }}
                >
                  {iconBox}
                  <span style={{ flex: 1 }}>{r.label}</span>
                  {statusDetected}
                </button>
              ) : (
                <a
                  key={r.key}
                  role="menuitem"
                  href={r.install}
                  target="_blank"
                  rel="noreferrer"
                  data-active={hovered === i ? "true" : undefined}
                  onMouseEnter={() => setHovered(i)}
                  onFocus={() => setHovered(i)}
                  style={{ ...common, color: "var(--lx-ink-secondary)", textDecoration: "none" }}
                >
                  {iconBox}
                  <span style={{ flex: 1 }}>{r.label}</span>
                  {statusInstall}
                </a>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
