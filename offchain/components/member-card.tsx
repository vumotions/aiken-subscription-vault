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

const tierTone: Record<Tier, { a: string; b: string; ring: string }> = {
  Bronze: { a: "#cd9a6b", b: "#8a6240", ring: "rgb(205 154 107 / 55%)" },
  Silver: { a: "#e7ebf4", b: "#9aa0b2", ring: "rgb(231 235 244 / 55%)" },
  Gold: { a: "#f1d98a", b: "#b8923f", ring: "rgb(241 217 138 / 60%)" },
};

const ada = (lovelace: number) =>
  (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

// Formats a member number as a credit-card-style grouped sequence, e.g.
// 42 -> "0000 0000 0042" — the card metaphor the design leans into.
function formatMemberNumber(n: number): string {
  const s = String(n).padStart(12, "0");
  return `${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8, 12)}`;
}

/** Membership card — modeled as a physical card, not a stat table: fixed
 *  aspect ratio, a tier "hologram" foil in the corner, grouped member number,
 *  chip glyph, and the countdown reads as the card's live status strip. */
export function MemberCard({ data }: { data: MemberCardData }) {
  const tier = tierOf(data.paidCycles);
  const tone = tierTone[tier];

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "26rem",
        aspectRatio: "1.72 / 1",
        borderRadius: "var(--lx-r-card-lg)",
        isolation: "isolate",
        overflow: "hidden",
        background:
          "radial-gradient(130% 110% at 100% 0%, rgb(255 255 255 / 7%), transparent 55%), linear-gradient(155deg, #161618 0%, #0c0c0d 60%, #090909 100%)",
        boxShadow: [
          "inset 0 1px 0 rgb(255 255 255 / 10%)",
          "inset 0 0 0 1px rgb(255 255 255 / 8%)",
          "0 1px 2px rgb(0 0 0 / 45%)",
          "0 32px 72px -28px rgb(0 0 0 / 80%)",
          `0 0 0 1px ${tone.ring}`,
        ].join(", "),
        color: "var(--lx-ink)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "clamp(1.1rem, 1rem + 1vw, 1.6rem)",
      }}
    >
      {/* Hologram foil — the tier tell, abstracted rather than a literal badge. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: "-18%",
          right: "-14%",
          width: "60%",
          aspectRatio: "1 / 1",
          borderRadius: "50%",
          background: `conic-gradient(from 120deg, ${tone.a}, ${tone.b}, ${tone.a}, ${tone.b}, ${tone.a})`,
          opacity: 0.16,
          filter: "blur(18px)",
          pointerEvents: "none",
        }}
      />

      {/* Top row: chip + tier. */}
      <div style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div
          aria-hidden
          style={{
            width: 38,
            height: 28,
            borderRadius: 6,
            background: "linear-gradient(155deg, #d8dbe4 0%, #9aa0b2 55%, #6d7282 100%)",
            boxShadow: "inset 0 1px 0 rgb(255 255 255 / 40%), inset 0 0 0 1px rgb(0 0 0 / 25%)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: "22% 14%",
              borderRadius: 2,
              background: "rgb(0 0 0 / 18%)",
            }}
          />
        </div>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 26,
            padding: "0 12px",
            borderRadius: "var(--lx-r-pill)",
            fontSize: "0.75rem",
            fontWeight: 600,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: tone.a,
            background: "rgb(255 255 255 / 5%)",
            boxShadow: `inset 0 0 0 1px ${tone.ring}`,
          }}
        >
          {tier}
        </span>
      </div>

      {/* Middle: the grouped member number — the card's headline. */}
      <div style={{ position: "relative", alignSelf: "center" }}>
        <div
          className="lx-cap"
          style={{ color: "var(--lx-ink-faint)", letterSpacing: "0.1em", marginBottom: 6 }}
        >
          SUBSCRIPTION VAULT · PREPROD
        </div>
        <div
          style={{
            fontFamily: "var(--lx-font-mono)",
            fontSize: "clamp(1.3rem, 1rem + 1.4vw, 1.75rem)",
            fontWeight: 500,
            letterSpacing: "0.08em",
            color: "var(--lx-ink)",
            textShadow: "0 1px 0 rgb(0 0 0 / 50%)",
          }}
        >
          {formatMemberNumber(data.memberNumber)}
        </div>
      </div>

      {/* Bottom: balances + the live countdown as the card's status strip. */}
      <div style={{ position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--lx-s-4)", marginBottom: "var(--lx-s-3)" }}>
          <Stat label="Paid cycles" value={String(data.paidCycles)} />
          <Stat label="Balance" value={`${ada(data.balanceLovelace)} ₳`} align="center" />
          <Stat label="Next fee" value={`${ada(feeFor(data.paidCycles + 1))} ₳`} align="right" />
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 12px",
            borderRadius: "var(--lx-r-control)",
            background: "rgb(255 255 255 / 4%)",
            boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 7%)",
          }}
        >
          <span className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
            Next charge
          </span>
          <span
            style={{
              fontFamily: "var(--lx-font-mono)",
              fontSize: "1.0625rem",
              fontWeight: 600,
              color: tone.a,
            }}
          >
            <Countdown deadlineMs={data.nextChargeMs} />
          </span>
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  align = "left",
}: {
  label: string;
  value: string;
  align?: "left" | "center" | "right";
}) {
  return (
    <div style={{ textAlign: align, flex: 1 }}>
      <div className="lx-cap" style={{ color: "var(--lx-ink-faint)", fontSize: "0.6875rem" }}>
        {label}
      </div>
      <div
        style={{
          fontSize: "1rem",
          fontWeight: 600,
          fontFamily: "var(--lx-font-display)",
          color: "var(--lx-ink)",
          marginTop: 2,
        }}
      >
        {value}
      </div>
    </div>
  );
}
