"use client";

import { Countdown } from "./countdown";
import { tierOf, feeFor, type Tier } from "@/lib/constants";

export type MemberCardData = {
  memberNumber: number;
  paidCycles: number;
  balanceLovelace: number;
  nextChargeMs: number;
  tokenBody: string;
};

const tierRing: Record<Tier, string> = {
  Bronze: "rgb(200 160 120 / 55%)",
  Silver: "rgb(210 216 228 / 55%)",
  Gold: "rgb(232 206 140 / 60%)",
};

const ada = (lovelace: number) =>
  (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Membership card — a dark glass panel that belongs on the cinematic ground,
 *  not a white island fighting it. Silver ink, hairline ring, faint top sheen. */
export function MemberCard({ data }: { data: MemberCardData }) {
  const tier = tierOf(data.paidCycles);
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        display: "grid",
        gap: "var(--lx-s-5)",
        padding: "var(--lx-s-6)",
        borderRadius: "var(--lx-r-card-lg)",
        background:
          "linear-gradient(180deg, rgb(255 255 255 / 5%), rgb(255 255 255 / 2%)), var(--lx-surface-1)",
        boxShadow:
          "inset 0 1px 0 rgb(255 255 255 / 8%), inset 0 0 0 1px var(--lx-line), var(--lx-sh-3)",
        color: "var(--lx-ink)",
      }}
    >
      {/* faint top sheen */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(90% 60% at 50% -10%, rgb(255 255 255 / 8%), transparent 60%)",
        }}
      />
      <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div className="lx-cap" style={{ color: "var(--lx-ink-muted)", letterSpacing: "0.04em", textTransform: "uppercase" }}>
            Member
          </div>
          <div style={{ fontFamily: "var(--lx-font-display)", fontSize: "clamp(2.25rem, 1.5rem + 2vw, 3rem)", fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1 }}>
            #{String(data.memberNumber).padStart(4, "0")}
          </div>
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 28,
            padding: "0 12px",
            borderRadius: "var(--lx-r-pill)",
            fontSize: "0.8125rem",
            fontWeight: 500,
            color: "var(--lx-ink)",
            background: "rgb(255 255 255 / 5%)",
            border: `1px solid ${tierRing[tier]}`,
          }}
        >
          {tier}
        </span>
      </div>

      <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--lx-s-4)" }}>
        <Stat label="Paid cycles" value={String(data.paidCycles)} />
        <Stat label="Vault balance" value={`${ada(data.balanceLovelace)} ₳`} />
        <Stat label="Next fee" value={`${ada(feeFor(data.paidCycles + 1))} ₳`} />
      </div>

      <div
        style={{
          position: "relative",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: "var(--lx-s-4)",
          borderTop: "1px solid var(--lx-line-soft)",
        }}
      >
        <div className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
          Next charge in
        </div>
        <div style={{ fontSize: "1.25rem", fontWeight: 600 }}>
          <Countdown deadlineMs={data.nextChargeMs} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
        {label}
      </div>
      <div style={{ fontSize: "1.125rem", fontWeight: 600, fontFamily: "var(--lx-font-display)", color: "var(--lx-ink)" }}>
        {value}
      </div>
    </div>
  );
}
