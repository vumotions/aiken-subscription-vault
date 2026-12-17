import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { TiltCard } from "@/shared/ui/motion/tilt-card";
import { MemberCard, type MemberCardData } from "@/components/member-card";
import { VaultSmoke } from "@/components/vault-smoke";
import { searchEntries } from "@/lib/search-entries";

// Demo card until live vault reads are wired (Preprod provider step).
const demo: MemberCardData = {
  memberNumber: 42,
  paidCycles: 4,
  balanceLovelace: 41_000_000,
  nextChargeMs: Date.now() + 7 * 60_000 + 23_000,
  tokenBody: "cafe01",
};

export default function PortalPage() {
  return (
    <>
      <VaultHeader current="Portal" searchEntries={searchEntries} />
      <main className="lx-shell">
        {/* Cinematic hero — centered statement over procedural smoke. */}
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
                <LxButton variant="glass">Connect wallet to subscribe</LxButton>
                <LxButton variant="ghost">See how it works</LxButton>
              </div>
            </div>
          </div>
        </section>

        {/* Membership — the live product, kept in its own clean frame. */}
        <section className="lx-section">
          <div className="lx-split vault-member">
            <div className="lx-stack">
              <span className="lx-eyebrow">Your membership</span>
              <h2 className="lx-h2">One vault. Every cycle paid on-chain.</h2>
              <p className="lx-body lx-measure-sm" style={{ color: "var(--lx-ink-secondary)" }}>
                Subscribe to mint your numbered CIP-68 card. Top up anytime, watch
                your tier climb from Bronze to Gold, and cancel to burn and refund —
                all without leaving the page.
              </p>
              <div style={{ display: "flex", gap: "var(--lx-s-3)", flexWrap: "wrap", marginTop: "var(--lx-s-2)" }}>
                <LxButton variant="glass">Subscribe — 10 ₳</LxButton>
                <LxButton variant="secondary">Top up</LxButton>
                <LxButton variant="ghost">Cancel</LxButton>
              </div>
              <p className="lx-cap" style={{ color: "var(--lx-ink-faint)" }}>
                Tiers: Bronze 10 ₳ · Silver 9 ₳ · Gold 8 ₳ — the longer you stay, the less you pay.
              </p>
            </div>

            <div className="lx-stack">
              <TiltCard>
                <MemberCard data={demo} />
              </TiltCard>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
