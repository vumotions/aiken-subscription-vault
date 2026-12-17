"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@meshsdk/react";
import { deserializeAddress } from "@meshsdk/core";
import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { TiltCard } from "@/shared/ui/motion/tilt-card";
import { MemberCard, type MemberCardData } from "@/components/member-card";
import { VaultSmoke } from "@/components/vault-smoke";
import { searchEntries } from "@/lib/search-entries";
import { useMyVault } from "@/lib/use-vaults";
import { subscribe, topUp, cancel } from "@/lib/tx";
import { useTxRunner } from "@/components/tx-status";

// Shown until a wallet is connected and a live vault is read.
const demo: MemberCardData = {
  memberNumber: 42,
  paidCycles: 4,
  balanceLovelace: 41_000_000,
  nextChargeMs: Date.now() + 7 * 60_000 + 23_000,
  tokenBody: "cafe01",
};

export default function PortalPage() {
  const { wallet, connected } = useWallet();
  const [vkh, setVkh] = useState<string | null>(null);
  const { run, node, pending } = useTxRunner();

  // Resolve the connected subscriber's pubkey hash for vault lookup.
  useEffect(() => {
    let active = true;
    (async () => {
      if (!connected) {
        setVkh(null);
        return;
      }
      try {
        const addr = await wallet.getChangeAddress();
        const { pubKeyHash } = deserializeAddress(addr);
        if (active) setVkh(pubKeyHash);
      } catch {
        if (active) setVkh(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [connected, wallet]);

  const { vault, refetch } = useMyVault(vkh);

  const cardData: MemberCardData = vault
    ? {
        memberNumber: vault.memberNumber,
        paidCycles: vault.paidCycles,
        balanceLovelace: vault.balanceLovelace,
        nextChargeMs: vault.nextChargeMs,
        tokenBody: vault.tokenBody,
      }
    : demo;

  const onSubscribe = () => {
    if (!connected) return;
    run(async () => {
      const addr = await wallet.getChangeAddress();
      let body = Date.now().toString(16);
      if (body.length % 2) body = "0" + body;
      const hash = await subscribe(wallet, {
        memberNumber: Date.now() % 100_000,
        tokenBodyHex: body,
        providerAddress: addr,
      });
      refetch();
      return hash;
    }, "Subscribe");
  };

  const onTopUp = () => {
    if (!vault) return;
    run(async () => {
      const hash = await topUp(wallet, vault.utxo, 5_000_000);
      refetch();
      return hash;
    }, "Top up");
  };

  const onCancel = () => {
    if (!vault) return;
    run(async () => {
      const hash = await cancel(wallet, vault.utxo);
      refetch();
      return hash;
    }, "Cancel");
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
                <LxButton variant="glass" onClick={onSubscribe} pending={pending}>
                  {connected ? "Subscribe — 10 ₳" : "Connect wallet to subscribe"}
                </LxButton>
                <LxButton variant="ghost">See how it works</LxButton>
              </div>
            </div>
          </div>
        </section>

        {/* Membership — live when connected, demo otherwise. */}
        <section className="lx-section">
          {/* `.lx-split` aligns its columns to the top; `.vault-member` is kept
              only for its button styling, so the start alignment is restored
              here — centred, the card floated below the copy and read as
              indented rather than as a second column. */}
          <div className="lx-split vault-member" style={{ alignItems: "start" }}>
            <div className="lx-stack">
              <span className="lx-eyebrow">Your membership</span>
              <h2 className="lx-h2">One vault. Every cycle paid on-chain.</h2>
              <p className="lx-body" style={{ color: "var(--lx-ink-secondary)" }}>
                Subscribe to mint your numbered CIP-68 card. Top up anytime, watch
                your tier climb from Bronze to Gold, and cancel to burn and refund —
                all without leaving the page.
              </p>
              <div style={{ display: "flex", gap: "var(--lx-s-3)", flexWrap: "wrap", marginTop: "var(--lx-s-2)" }}>
                <LxButton variant="glass" size="sm" onClick={onSubscribe} pending={pending}>
                  Subscribe — 10 ₳
                </LxButton>
                <LxButton variant="secondary" size="sm" onClick={onTopUp} pending={pending}>
                  Top up
                </LxButton>
                <LxButton variant="ghost" size="sm" onClick={onCancel} pending={pending}>
                  Cancel
                </LxButton>
              </div>
              <p className="lx-cap" style={{ color: "var(--lx-ink-faint)" }}>
                {vault
                  ? "Live vault — reads from Preprod."
                  : connected
                    ? "No vault yet — subscribe to mint one."
                    : "Tiers: Bronze 10 ₳ · Silver 9 ₳ · Gold 8 ₳ — the longer you stay, the less you pay."}
              </p>
            </div>

            <div className="lx-stack">
              <TiltCard>
                <MemberCard data={cardData} />
              </TiltCard>
            </div>
          </div>
        </section>
      </main>
      {node}
    </>
  );
}
