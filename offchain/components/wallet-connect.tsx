"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet, useWalletList } from "@meshsdk/react";
import { SlidingThumb } from "@/shared/ui/motion/sliding-thumb";
import { friendlyError, toast } from "./toaster";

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

/** The wallet the user last clicked. Mesh only sets the connected name on
 *  success, so a failure toast would otherwise not know which wallet refused. */
let lastTriedWallet: string | undefined;

/** Event an in-page CTA dispatches to raise the centered wallet modal. */
export const OPEN_WALLET_EVENT = "vault:open-wallet";

export function openWalletPicker() {
  window.dispatchEvent(new Event(OPEN_WALLET_EVENT));
}

/** Reports the wallet connection lifecycle as toasts: connected (and on the
 *  right network), failed with a reason, or disconnected. Before this, a
 *  failed `enable()` left only a spinner that quietly stopped. */
function useWalletToasts() {
  const { connected, connecting, name, wallet, error } = useWallet();
  const [was, setWas] = useState({ connected, connecting });

  useEffect(() => {
    const label = KNOWN_WALLETS.find((k) => k.key === name)?.label ?? name ?? "Wallet";
    if (connected && !was.connected) {
      (async () => {
        try {
          const net = await wallet.getNetworkId();
          if (net !== 0) {
            toast({ tone: "error", text: `${label} is on Mainnet — switch it to Preprod, then reconnect.` });
            return;
          }
        } catch {
          /* network check is best-effort */
        }
        toast({ tone: "success", text: `Connected to ${label} on Preprod` });
      })();
    }
    if (was.connecting && !connecting && !connected && error) {
      const tried = KNOWN_WALLETS.find((k) => k.key === lastTriedWallet)?.label;
      toast({ tone: "error", text: friendlyError(error, tried) });
    }
    if (was.connected && !connected && !connecting) toast({ tone: "info", text: "Wallet disconnected" });
    setWas({ connected, connecting });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, connecting, error]);
}

export function WalletConnect() {
  useWalletToasts();
  const installed = useWalletList();
  const { connected, name, connecting, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        className="lx-btn lx-btn--glass"
        aria-haspopup="menu"
        aria-expanded={open}
        data-pending={connecting ? "true" : "false"}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="lx-btn__label">{connecting ? "Approve in wallet…" : "Connect wallet"}</span>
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

          <WalletList onPicked={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

/** The wallet rows, shared by the header dropdown and the centered modal. */
function WalletList({ onPicked }: { onPicked: () => void }) {
  const installed = useWalletList();
  const { connect } = useWallet();
  const [hovered, setHovered] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const rows = KNOWN_WALLETS.map((k) => {
    const found = installed.find(
      (w) => w.name === k.key || w.name.toLowerCase() === k.label.toLowerCase(),
    );
    // Installed wallet's own icon wins; else the bundled brand art.
    const art = found?.icon ?? ("icon" in k ? k.icon : undefined);
    return { ...k, found, art };
  });

  return (
    <>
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
              lastTriedWallet = r.found!.name;
              connect(r.found!.name, true);
              onPicked();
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
    </>
  );
}

/** Orbit slots as [angle in degrees, ring] around the vault core. Rings are
 *  true circles (radius in rem); wallets sit exactly on them. */
const ORBIT_RINGS = { inner: 3.6, outer: 6.2 } as const;
const ORBIT_SLOTS: Array<[number, keyof typeof ORBIT_RINGS]> = [
  [-150, "inner"],
  [-30, "inner"],
  [90, "inner"],
  [200, "outer"],
  [160, "outer"],
  [-20, "outer"],
  [20, "outer"],
];

/** Centered wallet modal for in-page CTAs. Built on getlayers' own modal
 *  language (`.modal-backdrop` / `.modal-panel` / `.modal-body` values read
 *  off their stylesheet) rather than an enlarged copy of the header dropdown:
 *  an aurora stage up top, a real title block, and wallets as a tile grid
 *  with installed wallets lifted to the front. */
export function WalletModal() {
  const installed = useWalletList();
  const { connected, connecting, connect } = useWallet();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_WALLET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WALLET_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (connected) setOpen(false);
  }, [connected]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const tiles = KNOWN_WALLETS.map((k) => {
    const found = installed.find((w) => w.name === k.key || w.name.toLowerCase() === k.label.toLowerCase());
    return { ...k, found, art: found?.icon ?? k.icon };
  }).sort((a, b) => Number(Boolean(b.found)) - Number(Boolean(a.found)));
  const detected = tiles.filter((t) => t.found).length;
  const tryingLabel = KNOWN_WALLETS.find((k) => k.key === lastTriedWallet)?.label ?? "your wallet";

  return (
    <div className="wm" role="dialog" aria-modal="true" aria-labelledby="wm-title" onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="wm__panel">
        <button className="wm__close" aria-label="Close" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        <div className="wm__stage" aria-hidden>
          <div className="wm__orbit">
            <span className="wm__ring wm__ring--1" />
            <span className="wm__ring wm__ring--2" />
            <span className="wm__ring wm__ring--3" />
            <span className="wm__core">
              <svg viewBox="0 0 16 16" fill="none">
                <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </span>
            {tiles.map((t, i) => {
              // Every wallet orbits the vault: three on the inner ring, the
              // rest on the outer ring, kept to the sides so none is clipped
              // by the stage's top or bottom edge.
              const [deg, ring] = ORBIT_SLOTS[i % ORBIT_SLOTS.length];
              const r = ORBIT_RINGS[ring];
              const rad = (deg * Math.PI) / 180;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={t.key}
                  className="wm__sat"
                  data-ready={t.found ? "" : undefined}
                  src={t.art}
                  alt=""
                  style={{ left: `${Math.cos(rad) * r}rem`, top: `${Math.sin(rad) * r}rem`, animationDelay: `${-i * 0.8}s` }}
                />
              );
            })}
          </div>
        </div>

        <div className="wm__body">
          <span className="mb-eyebrow mb-eyebrow--sm">Cardano · Preprod · CIP-30</span>
          <h2 id="wm-title" className="wm__title">{connecting ? `Approve in ${tryingLabel}` : "Connect your wallet"}</h2>
          <p className="wm__desc">
            {connecting ? (
              <>
                {tryingLabel} opened a request — find its window and choose <strong>Authorize</strong>. Nothing connects until you do.
              </>
            ) : (
              <>
                Your wallet signs every transaction — the vault never holds your keys. Make sure it&apos;s set to <strong>Preprod</strong>.
              </>
            )}
          </p>

          <ul className="wm__grid">
            {tiles.map((t) =>
              t.found ? (
                <li key={t.key}>
                  <button className="wm__tile" data-ready="" onClick={() => {
                      lastTriedWallet = t.found!.name;
                      connect(t.found!.name, true);
                    }} disabled={connecting}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.art} alt="" />
                    <span className="wm__tile-name">{t.label}</span>
                    <span className="wm__tile-state">Connect →</span>
                  </button>
                </li>
              ) : (
                <li key={t.key}>
                  <a className="wm__tile" href={t.install} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={t.art} alt="" />
                    <span className="wm__tile-name">{t.label}</span>
                    <span className="wm__tile-state">Install ↗</span>
                  </a>
                </li>
              ),
            )}
          </ul>

          <p className="wm__foot">
            {detected > 0
              ? `${detected} wallet${detected > 1 ? "s" : ""} detected in this browser.`
              : "No wallet detected — install one, then reload this page."}
          </p>
        </div>
      </div>
    </div>
  );
}
