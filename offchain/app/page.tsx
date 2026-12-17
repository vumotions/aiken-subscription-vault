import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { TiltCard } from "@/shared/ui/motion/tilt-card";
import { MemberCard, type MemberCardData } from "@/components/member-card";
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
        <section className="lx-section">
          <div
            className="lx-tinted lx-toned-ring"
            style={{
              ["--lx-tone-a" as string]: "var(--lx-peach)",
              ["--lx-tone-b" as string]: "var(--lx-periwinkle)",
              padding: "clamp(2rem, 1rem + 4vw, 4.5rem)",
              minHeight: "33rem",
              display: "grid",
              alignItems: "center",
            } as React.CSSProperties}
          >
            <div className="lx-aurora" aria-hidden>
              <div className="lx-aurora__layer lx-aurora__layer--a" />
              <div className="lx-aurora__layer lx-aurora__layer--b" />
              <div className="lx-aurora__layer lx-aurora__layer--c" />
            </div>
            <div className="lx-grain" aria-hidden />
            <div className="lx-split" style={{ alignItems: "center" }}>
            <div className="lx-stack">
              <span className="lx-eyebrow">Cardano · Preprod</span>
              <h1 className="lx-display">
                Subscriptions that{" "}
                <em style={{ color: "var(--lx-accent)", fontStyle: "normal" }}>pull themselves</em>.
              </h1>
              <p className="lx-lead lx-measure-md" style={{ color: "var(--lx-ink-secondary)" }}>
                Lock ADA once. The protocol charges each cycle on-chain, upgrades
                your tier as you stay, and hands you a dynamic CIP-68 membership
                NFT you can cancel any time.
              </p>
              <div style={{ display: "flex", gap: "var(--lx-s-3)", marginTop: "var(--lx-s-2)", flexWrap: "wrap" }}>
                <LxButton variant="primary">Subscribe — 10 ₳</LxButton>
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
          </div>
        </section>
      </main>
    </>
  );
}
