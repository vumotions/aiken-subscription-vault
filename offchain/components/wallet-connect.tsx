"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet, useWalletList } from "@/lib/wallet";
import { AnimatePresence, motion } from "motion/react";
import { friendlyError, toast } from "./toaster";
import { pubKeyHashOf } from "@/lib/address";
import { useMyVault } from "@/lib/use-vaults";
import { tierOf } from "@/lib/constants";

/** Curated Cardano wallet catalogue. Install state is resolved at runtime
 *  against the CIP-30 wallet list; every entry ships a bundled brand mark. */
const KNOWN_WALLETS = [
  { key: "eternl", label: "Eternl", install: "https://eternl.io/", icon: "/wallets/eternl.png" },
  { key: "lace", label: "Lace", install: "https://www.lace.io/", icon: "/wallets/lace.png" },
  { key: "nami", label: "Nami", install: "https://namiwallet.io/", icon: "/wallets/nami.svg" },
  { key: "vespr", label: "Vespr", install: "https://vespr.xyz/", icon: "/wallets/vespr.png" },
  { key: "typhoncip30", label: "Typhon", install: "https://typhonwallet.io/", icon: "/wallets/typhon.svg" },
  { key: "gerowallet", label: "Gero", install: "https://gerowallet.io/", icon: "/wallets/gero.png" },
  { key: "yoroi", label: "Yoroi", install: "https://yoroi-wallet.com/", icon: "/wallets/yoroi.png" },
] as const;

const labelOf = (key?: string) => KNOWN_WALLETS.find((k) => k.key === key)?.label ?? key ?? "Wallet";
const iconOf = (key?: string) => KNOWN_WALLETS.find((k) => k.key === key)?.icon;

/** Event any CTA dispatches to raise the wallet modal. */
export const OPEN_WALLET_EVENT = "vault:open-wallet";
export function openWalletPicker() {
  window.dispatchEvent(new Event(OPEN_WALLET_EVENT));
}

/** True while the modal is up — it reports connect errors inline, so the
 *  toast layer stays quiet to avoid saying the same thing twice. */
let modalOpen = false;

const short = (addr: string) => (addr.length > 20 ? `${addr.slice(0, 12)}…${addr.slice(-6)}` : addr);
const ada = (lovelace: number) => (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

/* ── Last-session snapshot ─────────────────────────────────────────────────
   Mesh restores the wallet a beat after load. Painting the chip from the last
   known snapshot meanwhile keeps the header still instead of flashing
   "Connect wallet" → "Approve…" → "…" → the real chip. */

type Snapshot = { name: string; address: string; lovelace: number | null };
const SNAP_KEY = "vault:account-snapshot";
const MESH_PERSIST_KEY = "mesh-wallet-persist";

function readSnapshot(): Snapshot | null {
  try {
    if (!localStorage.getItem(MESH_PERSIST_KEY)) return null;
    const v = JSON.parse(localStorage.getItem(SNAP_KEY) ?? "null");
    return v && typeof v.address === "string" ? v : null;
  } catch {
    return null;
  }
}
const writeSnapshot = (v: Snapshot) => localStorage.setItem(SNAP_KEY, JSON.stringify(v));
const clearSnapshot = () => localStorage.removeItem(SNAP_KEY);

/* ── Connection lifecycle toasts ─────────────────────────────────────────── */

function useWalletToasts() {
  const { connected, connecting, name, wallet, error, disconnect } = useWallet();
  const was = useRef({ connected, connecting });

  useEffect(() => {
    const label = labelOf(name);
    if (connected && !was.current.connected && !modalOpen) {
      (async () => {
        try {
          if ((await wallet.getNetworkId()) !== 0) {
            toast({ tone: "error", text: `${label} is on Mainnet — switch it to Preprod, then reconnect.` });
            disconnect();
            return;
          }
        } catch {
          /* network check is best-effort */
        }
        // A silent session restore on reload stays silent; user-initiated
        // connects get their confirmation from the modal.
      })();
    }
    // A silent auto-reconnect (page reload) that fails has no modal to show it.
    if (was.current.connecting && !connecting && !connected && error && !modalOpen) {
      toast({ tone: "error", text: friendlyError(error, label) });
      clearSnapshot();
    }
    if (was.current.connected && !connected && !connecting) {
      clearSnapshot();
      toast({ tone: "info", text: "Wallet disconnected" });
    }
    was.current = { connected, connecting };
  }, [connected, connecting, error, name, wallet, disconnect]);
}

/* ── Header control: connect button, or the account chip once connected ─── */

export function WalletConnect() {
  useWalletToasts();
  const { connected, connecting, ready } = useWallet();
  // undefined = not read yet (server + first client frame); null = no session.
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined);

  useEffect(() => {
    setSnap(readSnapshot());
  }, []);
  // Restore never resolved (wallet removed, locked, extension gone): give up
  // quietly and fall back to the connect button. The clock starts once Mesh
  // has loaded, since on a slow link the bundle alone can outlast it.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setSnap((cur) => (cur ? null : cur)), 8000);
    return () => clearTimeout(t);
  }, [ready]);

  // Once the session is live the snapshot has done its job; dropping it means
  // a later disconnect goes straight to the connect button, not "restoring".
  useEffect(() => {
    if (connected) setSnap(null);
  }, [connected]);

  const view = connected || snap ? "account" : snap === undefined ? "idle" : "connect";

  return (
    <div className="acct-slot">
      <AnimatePresence mode="popLayout" initial={false}>
        {view === "account" ? (
          <motion.div key="account" {...SWAP}>
            <AccountMenu restoring={!connected} snapshot={snap ?? null} />
          </motion.div>
        ) : view === "connect" ? (
          <motion.div key="connect" {...SWAP}>
            <button
              className="lx-btn lx-btn--glass"
              data-pending={connecting ? "true" : "false"}
              onClick={openWalletPicker}
            >
              <span className="lx-btn__label">{connecting ? "Approve in wallet…" : "Connect wallet"}</span>
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Header-slot swap: a short blur-fade, getlayers' easing, no layout jump. */
const SWAP = {
  initial: { opacity: 0, filter: "blur(6px)", scale: 0.97 },
  animate: { opacity: 1, filter: "blur(0px)", scale: 1 },
  exit: { opacity: 0, filter: "blur(6px)", scale: 0.97 },
  transition: { duration: 0.28, ease: [0.22, 0.6, 0.32, 1] as const },
};

/** Connected account: wallet mark, short address and balance; opens a menu
 *  with the full address (copy), explorer link, network and disconnect. */
function AccountMenu({ restoring, snapshot }: { restoring: boolean; snapshot: Snapshot | null }) {
  const { wallet, name: liveName, disconnect } = useWallet();
  const name = liveName || snapshot?.name;
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState<string>(snapshot?.address ?? "");
  const [lovelace, setLovelace] = useState<number | null>(snapshot?.lovelace ?? null);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (restoring) return;
    try {
      const [addr, balance] = await Promise.all([wallet.getChangeAddressBech32(), wallet.getBalanceMesh()]);
      const ll = Number(balance.find((a) => a.unit === "lovelace")?.quantity ?? 0);
      setAddress(addr);
      setLovelace(ll);
      if (liveName) writeSnapshot({ name: liveName, address: addr, lovelace: ll });
    } catch {
      /* wallet locked mid-session — the chip keeps its last values */
    }
  }, [wallet, restoring, liveName]);

  useEffect(() => {
    load();
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    load();
    const onDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, load]);

  const copy = async () => {
    await navigator.clipboard.writeText(address);
    toast({ tone: "success", text: "Address copied" });
  };

  return (
    <div ref={rootRef} className="acct">
      <button
        className="acct__chip"
        data-restoring={restoring ? "" : undefined}
        aria-busy={restoring}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => !restoring && setOpen((o) => !o)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={iconOf(name)} alt="" />
        <span className="acct__addr">{address ? short(address) : "…"}</span>
        <span className="acct__bal">{lovelace === null ? "—" : `${ada(lovelace)} ₳`}</span>
        <svg className="acct__caret" viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open ? (
        <div className="acct__menu" role="menu">
          {/* Hero wallet card — the menu's one visual moment. */}
          <div className="acct__card">
            <span className="lx-aurora" aria-hidden>
              <span className="lx-aurora__layer lx-aurora__layer--a" />
              <span className="lx-aurora__layer lx-aurora__layer--b" />
            </span>
            <div className="acct__cardtop">
              <span className="acct__avatar">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={iconOf(name)} alt="" />
              </span>
              <span className="acct__wallet">{labelOf(name)}</span>
              <span className="acct__net">
                <i aria-hidden />
                Preprod
              </span>
            </div>
            <div className="acct__cardbody">
              <span className="acct__k">Balance</span>
              <span className="acct__v">
                {lovelace === null ? "—" : ada(lovelace)}
                <em> ₳</em>
              </span>
              <button className="acct__addrbtn" onClick={copy} title={address}>
                <span>{address ? short(address) : "…"}</span>
                <svg viewBox="0 0 16 16" fill="none" aria-hidden>
                  <rect x="5" y="5" width="8" height="8" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M3 10.5V4.2C3 3.5 3.5 3 4.2 3h6.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>

          <div className="acct__quick">
            <button className="acct__tile" role="menuitem" onClick={copy}>
              <span className="acct__ico" aria-hidden>
                <svg viewBox="0 0 16 16" fill="none">
                  <rect x="5" y="5" width="8" height="8" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M3 10.5V4.2C3 3.5 3.5 3 4.2 3h6.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </span>
              Copy
            </button>
            <a className="acct__tile" role="menuitem" href={`https://preprod.cardanoscan.io/address/${address}`} target="_blank" rel="noreferrer">
              <span className="acct__ico" aria-hidden>
                <svg viewBox="0 0 16 16" fill="none">
                  <path d="M9.5 3H13v3.5M13 3 7.5 8.5M11 9.5V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h2.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              Explorer
            </a>
            <a className="acct__tile" role="menuitem" href="https://docs.cardano.org/cardano-testnets/tools/faucet" target="_blank" rel="noreferrer">
              <span className="acct__ico" aria-hidden>
                <svg viewBox="0 0 16 16" fill="none">
                  <path d="M8 2.5c2 2.6 3.4 4.5 3.4 6.2a3.4 3.4 0 1 1-6.8 0C4.6 7 6 5.1 8 2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              </span>
              Faucet
            </a>
          </div>

          <MyVaultRow address={address} onGo={() => setOpen(false)} />

          <button
            className="acct__disconnect"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              disconnect();
            }}
          >
            <svg viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M6.5 3H4.2C3.5 3 3 3.5 3 4.2v7.6c0 .7.5 1.2 1.2 1.2h2.3M10 5l3 3-3 3M13 8H6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The connected wallet's own vault, one click from the header. */
function MyVaultRow({ address, onGo }: { address: string; onGo: () => void }) {
  let vkh: string | null = null;
  try {
    vkh = address ? pubKeyHashOf(address) : null;
  } catch {
    vkh = null;
  }
  const { vault, loading } = useMyVault(vkh);
  const serial = vault ? String(vault.memberNumber).padStart(6, "0") : "";
  return (
    <a className="acct__vault" href="/#membership" onClick={onGo} role="menuitem">
      <span className="acct__ico" aria-hidden>
        <svg viewBox="0 0 16 16" fill="none">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </span>
      <span className="acct__vaulttext">
        <b>{vault ? `Vault #${serial}` : loading ? "Reading your vault…" : "No vault yet"}</b>
        <span>
          {vault
            ? `${tierOf(vault.paidCycles)} · ${vault.paidCycles} cycles · ${ada(vault.balanceLovelace)} ₳`
            : "Subscribe to mint your CIP-68 card"}
        </span>
      </span>
      <span className="acct__ext" aria-hidden>
        →
      </span>
    </a>
  );
}

/* ── The modal ───────────────────────────────────────────────────────────── */

/** Orbit slots as [angle in degrees, ring] around the vault core; rings are
 *  true circles (radius in rem) and wallets sit exactly on them. */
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

type View = { kind: "list" } | { kind: "connecting"; key: string } | { kind: "error"; key: string; message: string } | { kind: "done"; key: string };

/** The one connect surface, opened from the header and every in-page CTA.
 *  A real dApp flow rather than a static list: pick → "approve in <wallet>"
 *  (with a hint if the prompt is slow) → connected, or an inline error with
 *  Retry / back. Built on getlayers' modal language. */
export function WalletModal() {
  const installed = useWalletList();
  const { connected, connecting, connect, error, wallet, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>({ kind: "list" });
  const [slow, setSlow] = useState(false);
  // Only judge the outcome once this request has actually started — right
  // after connect() `connecting` is still false and a previous attempt's
  // `error` is still set, which would flash a stale failure.
  const started = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
    setView({ kind: "list" });
  }, []);

  useEffect(() => {
    const onOpen = () => {
      setView({ kind: "list" });
      setOpen(true);
    };
    window.addEventListener(OPEN_WALLET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_WALLET_EVENT, onOpen);
  }, []);

  useEffect(() => {
    modalOpen = open;
  }, [open]);

  // Outcome of the pending request.
  useEffect(() => {
    if (view.kind !== "connecting") return;
    if (connecting) {
      started.current = true;
      return;
    }
    if (!started.current) return;
    if (connected) {
      // Success means connected *on Preprod*. A wallet on Mainnet would show
      // a mainnet address and 0 ₳ and every tx would fail — so it's treated
      // as a failed connect: disconnect and say exactly how to fix it.
      started.current = false;
      const key = view.key;
      let cancelled = false;
      (async () => {
        let net = 0;
        try {
          net = await wallet.getNetworkId();
        } catch {
          /* best-effort */
        }
        if (cancelled) return;
        if (net !== 0) {
          disconnect();
          setView({
            kind: "error",
            key,
            message: `${labelOf(key)} is on Mainnet. Open ${labelOf(key)} → Settings → Network → Testnet (Preprod), then try again.`,
          });
          return;
        }
        setView({ kind: "done", key });
        toast({ tone: "success", text: `Connected to ${labelOf(key)} on Preprod` });
      })();
      return () => {
        cancelled = true;
      };
    }
    if (error) setView({ kind: "error", key: view.key, message: friendlyError(error, labelOf(view.key)) });
  }, [view, connecting, connected, error, close, wallet, disconnect]);

  // The success step shows briefly, then the modal gets out of the way.
  useEffect(() => {
    if (view.kind !== "done") return;
    const t = setTimeout(close, 900);
    return () => clearTimeout(t);
  }, [view, close]);

  // A prompt that hasn't come back in 12s usually means the wallet is
  // locked or its window is hidden — say so instead of spinning forever.
  useEffect(() => {
    setSlow(false);
    if (view.kind !== "connecting") return;
    const t = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(t);
  }, [view]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);

  const start = (key: string) => {
    started.current = false;
    setView({ kind: "connecting", key });
    connect(key, true);
  };

  if (!open) return null;

  const tiles = KNOWN_WALLETS.map((k) => {
    const found = installed.find((w) => w.name === k.key || w.name.toLowerCase() === k.label.toLowerCase());
    return { ...k, found, art: found?.icon ?? k.icon };
  }).sort((a, b) => Number(Boolean(b.found)) - Number(Boolean(a.found)));
  const detected = tiles.filter((t) => t.found).length;

  return (
    <div className="wm" role="dialog" aria-modal="true" aria-labelledby="wm-title" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="wm__panel">
        <button className="wm__close" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {view.kind === "list" ? (
          <>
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
              <h2 id="wm-title" className="wm__title">Connect your wallet</h2>
              <p className="wm__desc">
                Your wallet signs every transaction — the vault never holds your keys. Make sure it&apos;s set to <strong>Preprod</strong>.
              </p>
              <ul className="wm__grid">
                {tiles.map((t) =>
                  t.found ? (
                    <li key={t.key}>
                      <button className="wm__tile" data-ready="" onClick={() => start(t.found!.name)}>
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
          </>
        ) : (
          <div className="wm__status" data-kind={view.kind}>
            {/* Same stage band as the picker, with the chosen wallet at its core. */}
            <div className="wm__stage wm__stage--status" aria-hidden>
              <div className="wm__mark">
                <span className="wm__mark-ring" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={iconOf(view.key)} alt="" />
                {view.kind !== "connecting" ? (
                  <span className="wm__badge">
                    {view.kind === "done" ? (
                      <svg viewBox="0 0 16 16" fill="none">
                        <path d="M4.5 8.3l2.3 2.2 4.7-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" fill="none">
                        <path d="M8 4.6v4.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        <circle cx="8" cy="11.2" r="1" fill="currentColor" />
                      </svg>
                    )}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="wm__body">
              <span className="mb-eyebrow mb-eyebrow--sm wm__state" data-kind={view.kind}>
                {view.kind === "connecting" && `${labelOf(view.key)} · awaiting approval`}
                {view.kind === "done" && `${labelOf(view.key)} · Preprod`}
                {view.kind === "error" && (view.kind === "error" && view.message.includes("Mainnet") ? `${labelOf(view.key)} · Mainnet` : `${labelOf(view.key)} · error`)}
              </span>
              <h2 id="wm-title" className="wm__title">
                {view.kind === "connecting" && `Approve in ${labelOf(view.key)}`}
                {view.kind === "done" && `Connected to ${labelOf(view.key)}`}
                {view.kind === "error" && (view.kind === "error" && view.message.includes("Mainnet") ? "Switch to Preprod" : "Couldn't connect")}
              </h2>
              <p className="wm__desc">
                {view.kind === "connecting" &&
                  (slow
                    ? `Still waiting on ${labelOf(view.key)}. Pick an account and Authorize in its window — if it never opened, click the ${labelOf(view.key)} icon in your toolbar.`
                    : `${labelOf(view.key)} opened a request. Pick an account and choose Authorize to continue.`)}
                {view.kind === "done" && "You're on Preprod. Your vault is loading."}
                {view.kind === "error" &&
                  (view.kind === "error" && view.message.includes("Mainnet")
                    ? `${labelOf(view.key)} is on Mainnet, where this vault doesn't exist. Switch its network, then try again.`
                    : view.message)}
              </p>

              {view.kind === "error" && view.kind === "error" && view.message.includes("Mainnet") ? (
                <ol className="wm__steps">
                  <li>
                    <b>1</b>Open {labelOf(view.key)} → <em>Settings</em>
                  </li>
                  <li>
                    <b>2</b>
                    <em>Network</em> → <em>Testnet</em> → <em>Confirm</em>
                  </li>
                  <li>
                    <b>3</b>Choose <em>Preprod</em> if asked, then Try again
                  </li>
                </ol>
              ) : null}

              {view.kind !== "done" ? (
                <div className="wm__actions">
                  <button className="wm-btn wm-btn--secondary" onClick={() => setView({ kind: "list" })}>
                    Choose another wallet
                  </button>
                  {view.kind === "error" || slow ? (
                    <button className="wm-btn wm-btn--primary" onClick={() => start(view.key)}>
                      Try again
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
