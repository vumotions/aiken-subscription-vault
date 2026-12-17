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

function formatSerial(n: number): string {
  return String(n).padStart(6, "0");
}

/** A guilloché-style seal medallion — concentric rotated rings over a filled
 *  disc, the way a certificate or currency note marks authenticity. Bold
 *  enough to read at a glance (the first pass was too thin/faint and read as
 *  an empty hole, not a mark) — solid backing disc + thick high-contrast
 *  strokes + a bright center. */
function Seal({ tone }: { tone: { a: string; b: string } }) {
  const rings = [44, 34, 24];
  return (
    <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden style={{ display: "block", flex: "0 0 auto" }}>
      <defs>
        <radialGradient id="seal-disc" cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor={tone.a} stopOpacity="0.28" />
          <stop offset="100%" stopColor={tone.b} stopOpacity="0.05" />
        </radialGradient>
      </defs>
      <g transform="translate(52 52)">
        {/* Solid backing disc so the medallion has presence, not a void. */}
        <circle r={50} fill="url(#seal-disc)" stroke={tone.a} strokeOpacity={0.5} strokeWidth={1} />
        {rings.map((r, i) => (
          <circle
            key={r}
            r={r}
            fill="none"
            stroke={tone.a}
            strokeWidth={i === 0 ? 2 : 1.4}
            strokeOpacity={0.9 - i * 0.2}
            strokeDasharray={i % 2 === 0 ? `${r * 0.14} ${r * 0.075}` : undefined}
          />
        ))}
        <circle r={13} fill={tone.a} opacity={0.9} />
        <circle r={13} fill="none" stroke="#0a0a0b" strokeOpacity={0.35} strokeWidth={1} />
      </g>
    </svg>
  );
}

/** Membership mark — a certificate/plaque reading rather than a literal
 *  credit card: an engraved double-rule frame, a large serial + tier-tinted
 *  guilloché seal as the hero, and a full-bleed metric strip below with
 *  hairline-divided cells (so the surface stays dense, not an empty field). */
export function MemberCard({ data }: { data: MemberCardData }) {
  const tier = tierOf(data.paidCycles);
  const tone = tierTone[tier];

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "26rem",
        borderRadius: "var(--lx-r-card-lg)",
        isolation: "isolate",
        overflow: "hidden",
        background: "linear-gradient(170deg, #141416 0%, #0b0b0c 55%, #090909 100%)",
        boxShadow: [
          "inset 0 1px 0 rgb(255 255 255 / 9%)",
          "inset 0 0 0 1px rgb(255 255 255 / 7%)",
          "0 1px 2px rgb(0 0 0 / 45%)",
          "0 32px 72px -28px rgb(0 0 0 / 80%)",
        ].join(", "),
        color: "var(--lx-ink)",
      }}
    >
      {/* Engraved inner rule — the certificate frame. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 7,
          borderRadius: "calc(var(--lx-r-card-lg) - 7px)",
          boxShadow: `inset 0 0 0 1px ${tone.ring}`,
          opacity: 0.45,
          pointerEvents: "none",
        }}
      />

      <div style={{ position: "relative", padding: "var(--lx-s-5) var(--lx-s-5) 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span
            className="lx-cap"
            style={{ color: "var(--lx-ink-faint)", letterSpacing: "0.12em" }}
          >
            SUBSCRIPTION VAULT — MEMBERSHIP
          </span>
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

        {/* Hero row: serial number + guilloché seal. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--lx-s-4)",
            marginTop: "var(--lx-s-5)",
            marginBottom: "var(--lx-s-5)",
          }}
        >
          <div>
            <div
              className="lx-cap"
              style={{ color: "var(--lx-ink-muted)", letterSpacing: "0.1em", marginBottom: 4 }}
            >
              SERIAL No.
            </div>
            <div
              style={{
                fontFamily: "var(--lx-font-display)",
                fontSize: "clamp(2.75rem, 2rem + 2.4vw, 3.5rem)",
                fontWeight: 600,
                letterSpacing: "-0.02em",
                lineHeight: 1,
                backgroundImage:
                  "linear-gradient(180deg, #ffffff 0%, #e4e7ef 55%, #b9bfcd 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              {formatSerial(data.memberNumber)}
            </div>
          </div>
          <Seal tone={tone} />
        </div>
      </div>

      {/* Full-bleed metric strip — hairline-divided cells, no empty field. */}
      <div
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          borderTop: "1px solid rgb(255 255 255 / 9%)",
        }}
      >
        <Cell label="Paid cycles" value={String(data.paidCycles)} />
        <Cell label="Balance" value={`${ada(data.balanceLovelace)} ₳`} />
        <Cell label="Next fee" value={`${ada(feeFor(data.paidCycles + 1))} ₳`} last />
      </div>
      <div
        style={{
          position: "relative",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "var(--lx-s-4) var(--lx-s-5)",
          borderTop: "1px solid rgb(255 255 255 / 9%)",
          background: "rgb(255 255 255 / 3%)",
        }}
      >
        <span className="lx-cap" style={{ color: "var(--lx-ink-muted)", letterSpacing: "0.08em" }}>
          NEXT CHARGE
        </span>
        <span
          style={{
            fontFamily: "var(--lx-font-mono)",
            fontSize: "1.125rem",
            fontWeight: 600,
            color: tone.a,
            textShadow: `0 0 18px ${tone.ring}`,
          }}
        >
          <Countdown deadlineMs={data.nextChargeMs} />
        </span>
      </div>
    </div>
  );
}

function Cell({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <div
      style={{
        padding: "var(--lx-s-4) var(--lx-s-5)",
        borderRight: last ? "none" : "1px solid rgb(255 255 255 / 9%)",
      }}
    >
      <div className="lx-cap" style={{ color: "var(--lx-ink-faint)", fontSize: "0.6875rem", letterSpacing: "0.06em" }}>
        {label}
      </div>
      <div
        style={{
          fontSize: "1.0625rem",
          fontWeight: 600,
          fontFamily: "var(--lx-font-display)",
          color: "var(--lx-ink)",
          marginTop: 3,
        }}
      >
        {value}
      </div>
    </div>
  );
}
