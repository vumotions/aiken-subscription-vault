"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@meshsdk/react";
import { deserializeAddress } from "@meshsdk/core";
import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { searchEntries } from "@/lib/search-entries";
import { feeFor, tierOf } from "@/lib/constants";
import { useVaults, type Vault } from "@/lib/use-vaults";
import { charge, batchCollect } from "@/lib/tx";
import { useTxRunner } from "@/components/tx-status";
import { openWalletPicker } from "@/components/wallet-connect";

const ada = (l: number) => (l / 1_000_000).toFixed(2);

function statusOf(v: Vault, now: number): { label: string; tone: string } {
  const fee = feeFor(v.paidCycles + 1);
  if (v.nextChargeMs > now) return { label: "Within deadline", tone: "var(--lx-ink-muted)" };
  if (v.balanceLovelace >= fee) return { label: "Due · funded", tone: "var(--lx-success)" };
  return { label: "Due · insufficient", tone: "var(--lx-danger)" };
}

export default function ProviderPage() {
  const { wallet, connected } = useWallet();
  const { vaults, loading, error, refetch } = useVaults();
  const { run, notify, node, pending } = useTxRunner();
  const now = Date.now();

  // The connected wallet's key hash — only a vault's own provider may charge it.
  const [vkh, setVkh] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      if (!connected) return setVkh(null);
      try {
        const { pubKeyHash } = deserializeAddress(await wallet.getChangeAddress());
        if (live) setVkh(pubKeyHash);
      } catch {
        if (live) setVkh(null);
      }
    })();
    return () => {
      live = false;
    };
  }, [connected, wallet]);

  const due = vaults.filter(
    (v) =>
      v.nextChargeMs <= now &&
      v.balanceLovelace >= feeFor(v.paidCycles + 1) &&
      (!vkh || v.datum.provider === vkh),
  );

  const onCharge = (v: Vault) => {
    if (!connected) return openWalletPicker();
    if (vkh && v.datum.provider !== vkh)
      return notify("Charge", "only this vault's provider can charge it — connect the provider wallet.");
    run(async () => charge(wallet, v.utxo), "Charge", refetch);
  };

  const onBatch = () => {
    if (!connected) return openWalletPicker();
    if (due.length === 0) return notify("Batch Collect", "No funded vault is due yet.");
    run(async () => batchCollect(wallet, due.map((d) => d.utxo)), "Batch Collect", refetch);
  };

  return (
    <>
      <VaultHeader current="Provider" searchEntries={searchEntries} />
      <main className="lx-shell">
        <section className="lx-section">
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: "var(--lx-r-stage)",
              background:
                "radial-gradient(130% 150% at 50% -30%, color-mix(in srgb, var(--lx-periwinkle) 10%, transparent), transparent 56%), radial-gradient(90% 120% at 100% -10%, color-mix(in srgb, var(--lx-silver-1) 8%, transparent), transparent 50%), var(--lx-surface-1)",
              boxShadow: "inset 0 1px 0 rgb(255 255 255 / 6%), inset 0 0 0 1px var(--lx-line-soft)",
              padding: "clamp(1.25rem, 1rem + 2vw, 2.25rem)",
              marginBottom: "var(--lx-s-6)",
            }}
          >
            <span className="lx-eyebrow">Provider</span>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: "var(--lx-s-4)",
                marginTop: "var(--lx-s-2)",
              }}
            >
              <h1 className="lx-h1">Dashboard</h1>
              <LxButton variant="primary" size="sm" onClick={onBatch} pending={pending}>
                Batch Collect ({due.length})
              </LxButton>
            </div>
          </div>

          <div className="lx-card" style={{ padding: 0, overflow: "hidden" }}>
            {loading ? (
              <Empty>Reading vaults from Preprod…</Empty>
            ) : error ? (
              <Empty>
                Could not read vaults. Set <code>NEXT_PUBLIC_BLOCKFROST_PROJECT_ID</code> and reload.
              </Empty>
            ) : vaults.length === 0 ? (
              <Empty>No vaults on-chain yet. Subscriptions appear here once minted.</Empty>
            ) : (
              <div className="lx-scroller">
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9375rem" }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "var(--lx-ink-muted)" }}>
                      <Th>Member</Th>
                      <Th>Tier</Th>
                      <Th>Cycles</Th>
                      <Th>Balance</Th>
                      <Th>Next fee</Th>
                      <Th>Status</Th>
                      <Th></Th>
                    </tr>
                  </thead>
                  <tbody>
                    {vaults.map((v) => {
                      const s = statusOf(v, now);
                      const chargeable = v.nextChargeMs <= now;
                      return (
                        <tr key={`${v.utxo.input.txHash}:${v.utxo.input.outputIndex}`} style={{ borderTop: "1px solid var(--lx-line-soft)" }}>
                          <Td><strong>#{String(v.memberNumber).padStart(4, "0")}</strong></Td>
                          <Td>{tierOf(v.paidCycles)}</Td>
                          <Td>{v.paidCycles}</Td>
                          <Td>{ada(v.balanceLovelace)} ₳</Td>
                          <Td>{ada(feeFor(v.paidCycles + 1))} ₳</Td>
                          <Td><span style={{ color: s.tone }}>{s.label}</span></Td>
                          <Td style={{ textAlign: "right" }}>
                            <button
                              className="lx-btn lx-btn--secondary lx-btn--sm"
                              disabled={!chargeable || !connected || pending}
                              onClick={() => onCharge(v)}
                            >
                              <span className="lx-btn__label">Charge</span>
                            </button>
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
      {node}
    </>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: "var(--lx-s-7)", textAlign: "center", color: "var(--lx-ink-muted)", fontSize: "0.9375rem" }}>
      {children}
    </div>
  );
}
function Th({ children }: { children?: React.ReactNode }) {
  return <th style={{ padding: "var(--lx-s-3) var(--lx-s-4)", fontWeight: 500 }}>{children}</th>;
}
function Td({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) {
  return <td style={{ padding: "var(--lx-s-3) var(--lx-s-4)", ...style }}>{children}</td>;
}
