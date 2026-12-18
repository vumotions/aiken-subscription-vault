import type { ReactNode } from "react";

/** Mini feature previews for the "How it works" mega menu cards — each card
 *  shows the actual thing it links to, built from the same ring / chip /
 *  tree pieces as the membership bento so the menu reads as one product. */

const Check = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d="M3.5 8.4 6.6 11.4 12.5 4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function Ring({ f, v, size = "3.6rem" }: { f: number; v: ReactNode; size?: string }) {
  return (
    <span className="mb-ring" style={{ "--ring": size, "--value-scale": 0.26 } as React.CSSProperties}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="mb-ring__track" cx="50" cy="50" r="46" pathLength={100} />
        <circle className="mb-ring__arc" cx="50" cy="50" r="46" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - f * 100} />
      </svg>
      <span className="mb-ring__value">{v}</span>
    </span>
  );
}

const Row = ({ l, r, dim }: { l: ReactNode; r: ReactNode; dim?: boolean }) => (
  <div className="mp-row" data-dim={dim ? "" : undefined}>
    <span>{l}</span>
    <span>{r}</span>
  </div>
);

export const megaPreviews: Record<string, ReactNode> = {
  "Subscribe once": (
    <div className="mp mp-col">
      <div className="mp-pair">
        <span className="mb-chip"><Check />(100) → vault</span>
        <span className="mb-chip"><Check />(222) → you</span>
      </div>
      <span className="mp-cap">mint pair · pay cycle 1</span>
    </div>
  ),
  "Top up anytime": (
    <div className="mp mp-col">
      <div className="mp-big">41 <em>₳</em> <span className="mp-delta">+5</span></div>
      <div className="mp-bar"><span style={{ width: "72%" }} /></div>
      <span className="mp-cap">value grows · datum kept</span>
    </div>
  ),
  "Cancel & refund": (
    <div className="mp mp-col">
      <div className="mp-pair">
        <span className="mb-chip" data-pending="">(100) burn</span>
        <span className="mb-chip" data-pending="">(222) burn</span>
      </div>
      <span className="mp-cap">rest of the ₳ → you</span>
    </div>
  ),
  "Charge on deadline": (
    <div className="mp mp-rowx">
      <Ring f={0.62} v="06:12" size="3rem" />
      <div className="mp-list">
        <Row l="now ≥ next" r="✓" />
        <Row l="1 cycle only" r="✓" />
        <Row l="fee → provider" r="9 ₳" />
      </div>
    </div>
  ),
  "Batch Collect": (
    <div className="mp mp-col">
      <div className="mp-list mp-list--wide">
        <Row l="#0004 · due" r="9 ₳" />
        <Row l="#0005 · due" r="9 ₳" />
        <Row l="#0006 · due" r="9 ₳" />
      </div>
      <span className="mp-cap">1 tx · withdraw-zero · 27 ₳</span>
    </div>
  ),
  "Status dashboard": (
    <div className="mp mp-col">
      <div className="mp-list mp-list--wide">
        <Row l="#0001 Silver" r="Due · funded" />
        <Row l="#0003 Bronze" r="Due · funded" />
        <Row l="#0006 Bronze" r="Within" dim />
      </div>
    </div>
  ),
  "Tier discounts": (
    <div className="mp mp-col">
      <div className="mp-tiers">
        <span><b>10 ₳</b><i>bronze</i></span>
        <span><b>9 ₳</b><i>silver</i></span>
        <span><b>8 ₳</b><i>gold</i></span>
      </div>
      <span className="mp-cap">cycles 1–2 · 3–5 · 6+</span>
    </div>
  ),
  "CIP-68 member NFT": (
    <div className="mp mp-col mp-mono">
      <Row l="policy/96d0…ae7e" r="" />
      <Row l="├ (100) 000643b0…" r="vault" dim />
      <Row l="└ (222) 000de140…" r="wallet" dim />
    </div>
  ),
  "Aiken · Plutus V3": (
    <div className="mp mp-col mp-mono mp-code">
      <span><i>validator</i> subscription_vault {"{"}</span>
      <span>  spend · mint</span>
      <span>  withdraw · publish</span>
      <span>{"}"}</span>
    </div>
  ),
};
