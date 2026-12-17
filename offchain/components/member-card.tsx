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

const tierColor: Record<Tier, string> = {
  Bronze: "#c08457",
  Silver: "#c7d4f6",
  Gold: "#ffd479",
};

const ada = (lovelace: number) => (lovelace / 1_000_000).toLocaleString(undefined, {
  maximumFractionDigits: 2,
});

/** The member card — a light `.lx-paper` island on the dark page, the way
 *  getlayers presents "product proof" surfaces. */
export function MemberCard({ data }: { data: MemberCardData }) {
  const tier = tierOf(data.paidCycles);
  return (
    <div
      className="lx-paper lx-card"
      style={{ padding: "var(--lx-s-6)", display: "grid", gap: "var(--lx-s-5)" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div className="lx-cap" style={{ color: "var(--lx-ink-muted)" }}>
            Member
          </div>
          <div
            className="lx-h1"
            style={{ fontFamily: "var(--lx-font-display)", letterSpacing: "-0.02em" }}
          >
            #{String(data.memberNumber).padStart(4, "0")}
          </div>
        </div>
        <span
          className="lx-pill"
          style={{
            background: `color-mix(in srgb, ${tierColor[tier]} 22%, transparent)`,
            color: "var(--lx-ink)",
            border: `1px solid color-mix(in srgb, ${tierColor[tier]} 50%, transparent)`,
          }}
        >
          {tier}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "var(--lx-s-4)",
        }}
      >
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
      <div style={{ fontSize: "1.125rem", fontWeight: 600, fontFamily: "var(--lx-font-display)" }}>
        {value}
      </div>
    </div>
  );
}
