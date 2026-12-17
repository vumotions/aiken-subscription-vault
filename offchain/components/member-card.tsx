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
  Bronze: "rgb(205 168 128 / 65%)",
  Silver: "rgb(214 219 230 / 70%)",
  Gold: "rgb(234 208 142 / 72%)",
};

const tierGlow: Record<Tier, string> = {
  Bronze: "rgb(205 168 128 / 14%)",
  Silver: "rgb(214 219 230 / 16%)",
  Gold: "rgb(234 208 142 / 16%)",
};

const ada = (lovelace: number) =>
  (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

/** Membership card — a deep glass panel in the getlayers vocabulary: layered
 *  inset sheen on top, a hairline ring, a tinted ambient glow keyed to tier,
 *  and real depth in the shadow stack rather than a single flat border. */
export function MemberCard({ data }: { data: MemberCardData }) {
  const tier = tierOf(data.paidCycles);
  return (
    <div
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: "var(--lx-r-card-lg)",
        isolation: "isolate",
      }}
    >
      {/* Ambient tier-tinted glow, sitting behind the glass. */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: "-30%",
          zIndex: -1,
          background: `radial-gradient(60% 55% at 18% 0%, ${tierGlow[tier]}, transparent 70%)`,
          filter: "blur(28px)",
        }}
      />

      <div
        style={{
          position: "relative",
          display: "grid",
          gap: "var(--lx-s-5)",
          padding: "var(--lx-s-6)",
          background:
            "linear-gradient(165deg, rgb(255 255 255 / 6%), rgb(255 255 255 / 1.5%) 40%, transparent 70%), var(--lx-surface-1)",
          boxShadow: [
            "inset 0 1px 0 rgb(255 255 255 / 10%)",
            "inset 0 0 0 1px rgb(255 255 255 / 8%)",
            "0 1px 2px rgb(0 0 0 / 40%)",
            "0 28px 64px -24px rgb(0 0 0 / 75%)",
            "0 8px 24px -12px rgb(0 0 0 / 60%)",
          ].join(", "),
          color: "var(--lx-ink)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div
              className="lx-cap"
              style={{ color: "var(--lx-ink-muted)", letterSpacing: "0.09em", textTransform: "uppercase" }}
            >
              Member
            </div>
            <div
              style={{
                fontFamily: "var(--lx-font-display)",
                fontSize: "clamp(2.5rem, 1.6rem + 2.4vw, 3.25rem)",
                fontWeight: 600,
                letterSpacing: "-0.03em",
                lineHeight: 1,
                marginTop: 6,
                backgroundImage: "linear-gradient(180deg, #ffffff 0%, #e4e7ef 60%, #b9bfcd 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              #{String(data.memberNumber).padStart(4, "0")}
            </div>
          </div>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              height: 30,
              padding: "0 14px",
              borderRadius: "var(--lx-r-pill)",
              fontSize: "0.8125rem",
              fontWeight: 500,
              color: "var(--lx-ink)",
              background: `linear-gradient(180deg, rgb(255 255 255 / 9%), rgb(255 255 255 / 2%))`,
              boxShadow: `inset 0 1px 0 rgb(255 255 255 / 14%), inset 0 0 0 1px ${tierRing[tier]}`,
            }}
          >
            {tier}
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "var(--lx-s-4)" }}>
          <Stat label="Paid cycles" value={String(data.paidCycles)} />
          <Stat label="Vault balance" value={`${ada(data.balanceLovelace)} ₳`} />
          <Stat label="Next fee" value={`${ada(feeFor(data.paidCycles + 1))} ₳`} />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingTop: "var(--lx-s-4)",
            borderTop: "1px solid rgb(255 255 255 / 9%)",
          }}
        >
          <div className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
            Next charge in
          </div>
          <div
            style={{
              fontSize: "1.375rem",
              fontWeight: 600,
              fontFamily: "var(--lx-font-display)",
              padding: "4px 12px",
              borderRadius: "var(--lx-r-control)",
              background: "rgb(255 255 255 / 5%)",
              boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 7%)",
            }}
          >
            <Countdown deadlineMs={data.nextChargeMs} />
          </div>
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
      <div
        style={{
          fontSize: "1.1875rem",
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
