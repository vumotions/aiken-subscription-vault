"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { pubKeyHashOf } from "@/lib/address";
import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { MembershipBento, type MembershipData } from "@/components/membership-bento";
import { VaultSmoke } from "@/components/vault-smoke";
import { searchEntries } from "@/lib/search-entries";
import { useMyVault } from "@/lib/use-vaults";
import { PROVIDER_ADDRESS } from "@/lib/constants";
import { useTxRunner } from "@/components/tx-status";
import { openWalletPicker } from "@/components/wallet-connect";
import { HowItWorks } from "@/components/how-it-works";

export default function PortalPage() {
  const { wallet, connected, ready } = useWallet();
  const [vkh, setVkh] = useState<string | null>(null);
  const { run, notify, node, busy } = useTxRunner();

  // Shown until a wallet is connected and a live vault is read. Computed once
  // per mount (not at module load) so it's never stuck mid-cycle from a tab
  // that's been open a while — this page is statically prerendered, so a
  // module-level `Date.now()` would freeze at build/prerender time instead.
  const [demo] = useState<MembershipData>(() => ({
    memberNumber: 42,
    paidCycles: 4,
    balanceLovelace: 41_000_000,
    nextChargeMs: Date.now() + 7 * 60_000 + 23_000,
    tokenBody: "cafe01",
  }));

  // Resolve the connected subscriber's pubkey hash for vault lookup.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!connected) {
        setVkh(null);
        return;
      }
      try {
        const { changeAddressOf } = await import("@/lib/tx");
        const pubKeyHash = pubKeyHashOf(await changeAddressOf(wallet));
        if (active) setVkh(pubKeyHash);
      } catch {
        if (active) setVkh(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [connected, wallet]);

  const { vault, loading: vaultLoading, refetch } = useMyVault(vkh);

  // Before mount we can't know the wallet state, and on reload Mesh restores a
  // saved wallet a beat later. Both read as "loading" — not as the demo — so
  // the bento never shows demo numbers that then unwind into the real ones.
  const [mounted, setMounted] = useState(false);
  const [restoring, setRestoring] = useState(false);
  useEffect(() => {
    setMounted(true);
    if (localStorage.getItem("mesh-wallet-persist")) setRestoring(true);
  }, []);
  // The give-up clock starts once Mesh has loaded — on a slow link the bundle
  // alone can take longer than the timeout.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setRestoring(false), 8000);
    return () => clearTimeout(t);
  }, [ready]);
  useEffect(() => {
    if (connected) setRestoring(false);
  }, [connected]);
  const loading = !mounted || (restoring && !connected) || (connected && (vkh === null || vaultLoading));

  const cardData: MembershipData = vault
    ? {
        memberNumber: vault.memberNumber,
        paidCycles: vault.paidCycles,
        balanceLovelace: vault.balanceLovelace,
        nextChargeMs: vault.nextChargeMs,
        tokenBody: vault.tokenBody,
      }
    : demo;

  const onSubscribe = () => {
    if (!connected) return openWalletPicker();
    if (vault)
      return notify(
        "Subscribe",
        `this wallet already has vault #${String(vault.memberNumber).padStart(6, "0")} — top it up instead.`,
      );
    if (vkh && vkh === pubKeyHashOf(PROVIDER_ADDRESS))
      return notify(
        "Subscribe",
        "this is the provider's wallet — subscribe from a member wallet, then collect here on the Provider page.",
      );
    run(async () => {
      let body = Date.now().toString(16);
      if (body.length % 2) body = "0" + body;
      const { subscribe } = await import("@/lib/tx");
      const hash = await subscribe(wallet, {
        memberNumber: Date.now() % 100_000,
        tokenBodyHex: body,
        providerAddress: PROVIDER_ADDRESS,
      });
      return hash;
    }, "Subscribe", refetch);
  };

  const onTopUp = () => {
    if (!connected) return openWalletPicker();
    if (!vault) return notify("Top up", "No vault for this wallet yet — subscribe first.");
    run(async () => {
      const { topUp } = await import("@/lib/tx");
      const hash = await topUp(wallet, vault.utxo, 5_000_000);
      return hash;
    }, "Top up", refetch);
  };

  const onCancel = () => {
    if (!connected) return openWalletPicker();
    if (!vault) return notify("Cancel", "No vault for this wallet yet — nothing to cancel.");
    run(async () => {
      const { cancel } = await import("@/lib/tx");
      const hash = await cancel(wallet, vault.utxo);
      return hash;
    }, "Cancel", refetch);
  };

  return (
    <>
      <VaultHeader current="Portal" searchEntries={searchEntries} />
      <main className="lx-shell">
        {/* Cinematic hero. */}
        <section className="lx-section">
          <div className="vault-hero">
            <VaultSmoke />
            <div className="lx-aurora" aria-hidden>
              <div className="lx-aurora__layer lx-aurora__layer--a" />
              <div className="lx-aurora__layer lx-aurora__layer--b" />
            </div>
            <div className="lx-grain" aria-hidden />

            <div className="vault-hero__inner">
              <span className="lx-pill lx-pill--neutral">Cardano · Preprod</span>
              <h1 className="lx-display">Subscriptions that pull themselves.</h1>
              <p className="lx-lead">
                Lock ADA once. The protocol charges each cycle on-chain, upgrades
                your tier as you stay, and hands you a dynamic CIP-68 membership
                NFT you can cancel any time.
              </p>
              <div className="vault-hero__actions">
                <LxButton variant="glass" onClick={onSubscribe} pending={busy === "Subscribe"}>
                  {connected ? "Subscribe — 10 ₳" : "Connect wallet to subscribe"}
                </LxButton>
                <LxButton variant="ghost" href="#how-it-works">See how it works</LxButton>
              </div>
            </div>
          </div>
        </section>

        {/* Membership — live when connected, demo otherwise. */}
        <section className="lx-section" id="membership" style={{ scrollMarginTop: 96 }}>
          <MembershipBento
            data={cardData}
            live={Boolean(vault)}
            loading={loading}
            empty={connected && !vault}
            connected={connected}
            busy={busy}
            onSubscribe={onSubscribe}
            onTopUp={onTopUp}
            onCancel={onCancel}
          />
        </section>

        <section className="lx-section" id="how-it-works" style={{ scrollMarginTop: 96 }}>
          <HowItWorks />
        </section>
      </main>
      {node}
    </>
  );
}
