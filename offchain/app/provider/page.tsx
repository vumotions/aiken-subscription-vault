"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useWallet } from "@/lib/wallet";
import { pubKeyHashOf } from "@/lib/address";
import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { searchEntries } from "@/lib/search-entries";
import { CHAIN_LAG_MS, CYCLE_INTERVAL_MS, feeFor, tierOf, canCollect, VAULT_MIN_LOVELACE } from "@/lib/constants";
import { useVaults, type Vault } from "@/lib/use-vaults";
import { useTxRunner } from "@/components/tx-status";
import { openWalletPicker } from "@/components/wallet-connect";

const ada = (lovelace: number) =>
  (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

type Status = "due" | "low" | "scheduled";

function statusOf(v: Vault, now: number): Status {
  // Due once the contract agrees, not the moment the local clock does.
  if (v.nextChargeMs > now - CHAIN_LAG_MS) return "scheduled";
  return canCollect(v.balanceLovelace, v.paidCycles) ? "due" : "low";
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Ticking "now" so countdowns and due states stay live without a refetch. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const Check = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d="M3.5 8.4 6.6 11.4 12.5 4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Bang = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d="M8 4.6v4.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="8" cy="11.2" r="0.95" fill="currentColor" />
  </svg>
);
const Clock = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="8" cy="8" r="5.2" stroke="currentColor" strokeWidth="1.4" />
    <path d="M8 5.4V8l1.8 1.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

function StatusChip({ status, remaining }: { status: Status; remaining: number }) {
  if (status === "due")
    return (
      <span className="pv-chip" data-tone="good">
        <Check />
        due · funded
      </span>
    );
  if (status === "low")
    return (
      <span className="pv-chip" data-tone="bad">
        <Bang />
        due · low balance
      </span>
    );
  return (
    <span className="pv-chip">
      <Clock />
      in {clock(remaining)}
    </span>
  );
}

function Stat({ icon, label, value, meta, tone }: { icon: ReactNode; label: string; value: ReactNode; meta: string; tone?: string }) {
  return (
    <article className={`pv-stat${tone ? ` pv-stat--${tone}` : ""}`}>
      <div className="pv-stat__head">
        <span className="mb-icon" aria-hidden>
          {icon}
        </span>
        <span className="mb-eyebrow mb-eyebrow--sm">{label}</span>
      </div>
      <div className="pv-stat__value">{value}</div>
      <div className="pv-stat__meta">{meta}</div>
    </article>
  );
}

const I = {
  vault: (
    <svg viewBox="0 0 16 16" fill="none">
      <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ),
  due: (
    <svg viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 5v3l2 1.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  collect: (
    <svg viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h10M3 8h10M3 10.5h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
  locked: (
    <svg viewBox="0 0 16 16" fill="none">
      <rect x="3" y="7" width="10" height="6.5" rx="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  ),
};

export default function ProviderPage() {
  const { wallet, connected } = useWallet();
  const { vaults, loading, error, refetch } = useVaults();
  const { run, notify, node, pending } = useTxRunner();
  const now = useNow();

  // Keep the board fresh while it's open: a charge by anyone moves a vault.
  useEffect(() => {
    const id = setInterval(refetch, 30_000);
    return () => clearInterval(id);
  }, [refetch]);

  // The connected wallet's key hash — only a vault's own provider may charge it.
  const [vkh, setVkh] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      if (!connected) return setVkh(null);
      try {
        const { changeAddressOf } = await import("@/lib/tx");
        const pubKeyHash = pubKeyHashOf(await changeAddressOf(wallet));
        if (live) setVkh(pubKeyHash);
      } catch {
        if (live) setVkh(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [connected, wallet]);

  const sorted = useMemo(() => {
    const rank: Record<Status, number> = { due: 0, low: 1, scheduled: 2 };
    return [...vaults].sort(
      (a, b) => rank[statusOf(a, now)] - rank[statusOf(b, now)] || a.nextChargeMs - b.nextChargeMs,
    );
  }, [vaults, now]);

  const due = vaults.filter((v) => statusOf(v, now) === "due" && (!vkh || v.datum.provider === vkh));
  const collectable = due.reduce((s, v) => s + feeFor(v.paidCycles + 1), 0);
  const locked = vaults.reduce((s, v) => s + v.balanceLovelace, 0);
  const mine = vkh ? vaults.filter((v) => v.datum.provider === vkh).length : null;

  const onCharge = (v: Vault) => {
    if (statusOf(v, now) === "scheduled")
      return notify("Charge", `#${String(v.memberNumber).padStart(4, "0")} isn't due for another ${clock(v.nextChargeMs + CHAIN_LAG_MS - now)}.`);
    if (!canCollect(v.balanceLovelace, v.paidCycles))
      return notify(
        "Charge",
        `#${String(v.memberNumber).padStart(4, "0")} can't cover the ${ada(feeFor(v.paidCycles + 1))} ₳ fee and keep ${ada(VAULT_MIN_LOVELACE)} ₳ in the vault — the member needs to top up.`,
      );
    if (!connected) return openWalletPicker();
    if (vkh && v.datum.provider !== vkh)
      return notify("Charge", "only this vault's provider can charge it — connect the provider wallet.");
    run(async () => (await import("@/lib/tx")).charge(wallet, v.utxo), `Charge #${String(v.memberNumber).padStart(4, "0")}`, refetch);
  };

  const onBatch = () => {
    if (!connected) return openWalletPicker();
    if (due.length === 0) return notify("Batch Collect", "no funded vault is due yet.");
    run(async () => (await import("@/lib/tx")).batchCollect(wallet, due.map((d) => d.utxo)), `Batch Collect ×${due.length}`, refetch);
  };

  const firstLoad = loading && vaults.length === 0;

  return (
    <>
      <VaultHeader current="Provider" searchEntries={searchEntries} />
      <main className="lx-shell">
        <section className="lx-section pv">
          <div className="mb-head">
            <div>
              <span className="mb-eyebrow">Provider console</span>
              <h1 className="mb-title">Collect every cycle, on time.</h1>
            </div>
            <div className="pv-head__aside">
              <p className="mb-head__note">
                {!connected
                  ? "Connect the provider wallet to charge."
                  : mine === null
                    ? "Reading your wallet…"
                    : `${mine} of ${vaults.length} vaults pay this wallet.`}
              </p>
              <LxButton variant="glass" onClick={onBatch} pending={pending}>
                {due.length > 0 ? `Batch Collect · ${due.length} due` : "Batch Collect"}
              </LxButton>
            </div>
          </div>

          <div className="pv-stats">
            <Stat icon={I.vault} label="Active vaults" value={firstLoad ? "—" : vaults.length} meta="locked at the vault script" />
            <Stat icon={I.due} label="Due now" value={firstLoad ? "—" : due.length} meta="past deadline, funded" tone="periwinkle" />
            <Stat icon={I.collect} label="Collectable" value={firstLoad ? "—" : <>{ada(collectable)}<em> ₳</em></>} meta="in one Batch Collect" tone="lilac" />
            <Stat icon={I.locked} label="Locked" value={firstLoad ? "—" : <>{ada(locked)}<em> ₳</em></>} meta="across every vault" />
          </div>

          <div className="pv-board">
            <div className="pv-row pv-row--head" aria-hidden>
              <span>Member</span>
              <span>Cycles</span>
              <span>Next pull</span>
              <span>Balance</span>
              <span>Next fee</span>
              <span>Status</span>
              <span />
            </div>

            {firstLoad ? (
              Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="pv-row pv-row--skeleton" aria-hidden>
                  {Array.from({ length: 6 }, (_, j) => (
                    <span key={j} className="pv-skel" />
                  ))}
                  <span />
                </div>
              ))
            ) : error ? (
              <div className="pv-empty">
                <span className="pv-chip" data-tone="bad">
                  <Bang />
                  couldn&apos;t read Preprod
                </span>
                <p>The chain index didn&apos;t answer. Your vaults are safe on-chain — this is only the read.</p>
                <LxButton variant="secondary" size="sm" onClick={refetch}>
                  Try again
                </LxButton>
              </div>
            ) : vaults.length === 0 ? (
              <div className="pv-empty">
                <span className="mb-icon" aria-hidden>
                  {I.vault}
                </span>
                <p>No vaults on-chain yet. They appear here the moment a subscriber mints one.</p>
                <LxButton variant="secondary" size="sm" href="/#membership">
                  Open the Portal
                </LxButton>
              </div>
            ) : (
              sorted.map((v) => {
                const st = statusOf(v, now);
                const remaining = v.nextChargeMs + CHAIN_LAG_MS - now;
                const tier = tierOf(v.paidCycles);
                const progress = st === "scheduled" ? 1 - remaining / CYCLE_INTERVAL_MS : 1;
                const notMine = Boolean(vkh) && v.datum.provider !== vkh;
                return (
                  <div key={`${v.utxo.input.txHash}:${v.utxo.input.outputIndex}`} className="pv-row" data-status={st}>
                    <span className="pv-member">
                      <b>#{String(v.memberNumber).padStart(4, "0")}</b>
                      <span className="mb-eyebrow mb-eyebrow--sm" data-tier={tier}>
                        {tier}
                      </span>
                    </span>
                    <span className="pv-num">{v.paidCycles}</span>
                    <span className="pv-pull">
                      <span className="pv-bar">
                        <span style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
                      </span>
                      <span className="pv-mono">{st === "scheduled" ? clock(remaining) : "now"}</span>
                    </span>
                    <span className="pv-num">{ada(v.balanceLovelace)} ₳</span>
                    <span className="pv-num">{ada(feeFor(v.paidCycles + 1))} ₳</span>
                    <span>
                      <StatusChip status={st} remaining={remaining} />
                    </span>
                    <span className="pv-action">
                      <LxButton
                        variant="secondary"
                        size="sm"
                        onClick={() => onCharge(v)}
                        pending={pending}
                        aria-label={`Charge member ${v.memberNumber}`}
                      >
                        {st === "scheduled" ? "Not due" : notMine ? "Not yours" : "Charge"}
                      </LxButton>
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
      {node}
    </>
  );
}
