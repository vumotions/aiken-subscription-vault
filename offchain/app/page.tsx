"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@meshsdk/react";
import { deserializeAddress } from "@meshsdk/core";
import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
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
          {/* The default `.lx-split` ratio (5fr/8fr) is sized for a wide
              mockup filling the right column — a narrow, fixed-width card
              left-aligned inside that much space reads as a card stranded in
              a dead void. `--alt` (3fr/4fr) keeps the right column closer to
              the content it actually holds, and the column centers the card
              rather than letting it hug the left edge. */}
          <div className="lx-split lx-split--alt vault-member" style={{ alignItems: "start" }}>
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

            <div className="lx-stack" style={{ display: "flex", justifyContent: "center" }}>
              <MemberCard data={cardData} />
            </div>
          </div>
        </section>

        {/* How it works — getlayers' own "steps to payout" pattern: a
            connecting line with a dot per step, an icon chip + "Step N" pill
            on each card, title below. Plain numbered captions (the first
            pass) read as generic, not the system's own step treatment. */}
        <section className="lx-section">
          <div className="lx-stack" style={{ marginBottom: "var(--lx-s-5)" }}>
            <span className="lx-pill lx-pill--neutral" style={{ width: "fit-content" }}>
              How it works
            </span>
            <h2 className="lx-h2">Three steps to a self-charging subscription.</h2>
          </div>

          {/* The connecting progress line — a dot anchored at each card's left
              edge (not centered over the column), matching the reference. */}
          <div style={{ position: "relative", height: 1, background: "var(--lx-line)", marginBottom: "var(--lx-s-5)" }}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                aria-hidden
                style={{
                  position: "absolute",
                  top: "50%",
                  left: `${i * (100 / 3)}%`,
                  transform: "translate(0, -50%)",
                  width: i === 0 ? 10 : 8,
                  height: i === 0 ? 10 : 8,
                  borderRadius: "50%",
                  background: i === 0 ? "var(--lx-ink)" : "var(--lx-surface-2)",
                  boxShadow: i === 0 ? "0 0 0 4px rgb(255 255 255 / 10%)" : "inset 0 0 0 1px var(--lx-line)",
                }}
              />
            ))}
          </div>

          <div className="lx-cards lx-cards--4" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            {[
              {
                n: 1,
                glyph: "◍",
                title: "Subscribe once",
                body: "Lock ADA into the vault and mint your numbered CIP-68 membership — Reference card stays in the vault, the User card comes to your wallet.",
              },
              {
                n: 2,
                glyph: "⟲",
                title: "The protocol pulls",
                body: "Every 10 minutes the provider charges exactly one cycle on-chain — never early, never more than once per cycle, even if it's late.",
              },
              {
                n: 3,
                glyph: "▲",
                title: "Your tier climbs",
                body: "Stay subscribed and the fee drops — Bronze → Silver → Gold — read directly from your on-chain cycle count. Cancel any time to burn and refund.",
              },
            ].map((s) => (
              <div key={s.n} className="lx-card" style={{ padding: "var(--lx-s-5)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--lx-s-3)", marginBottom: "var(--lx-s-4)" }}>
                  <span
                    aria-hidden
                    style={{
                      display: "grid",
                      placeItems: "center",
                      width: 34,
                      height: 34,
                      borderRadius: "var(--lx-r-control)",
                      background: "rgb(255 255 255 / 5%)",
                      boxShadow: "inset 0 0 0 1px var(--lx-line)",
                      fontSize: "0.9375rem",
                    }}
                  >
                    {s.glyph}
                  </span>
                  <span className="lx-pill lx-pill--neutral" style={{ fontSize: "0.8125rem" }}>
                    Step {s.n}
                  </span>
                </div>
                <h3 className="lx-h3" style={{ marginBottom: "var(--lx-s-2)" }}>
                  {s.title}
                </h3>
                <p className="lx-body" style={{ color: "var(--lx-ink-secondary)" }}>
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
      {node}
    </>
  );
}
