"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  CYCLE_INTERVAL_MS,
  CIP68_REF_LABEL,
  CIP68_USER_LABEL,
  feeFor,
  tierOf,
  canCollect,
  VAULT_MIN_LOVELACE,
  type Tier,
} from "@/lib/constants";
import { POLICY_ID } from "@/lib/script-ids";
import { LxButton } from "@/shared/ui/lx-button";

export type MembershipData = {
  memberNumber: number;
  paidCycles: number;
  balanceLovelace: number;
  nextChargeMs: number;
  tokenBody: string;
};

const ada = (lovelace: number) =>
  (lovelace / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 });

const serial = (n: number) => String(n).padStart(6, "0");
const short = (hex: string) => (hex.length > 14 ? `${hex.slice(0, 8)}…${hex.slice(-4)}` : hex);

/** Tier ladder: [tier, first cycle it applies from]. */
const LADDER: Array<[Tier, number]> = [
  ["Bronze", 1],
  ["Silver", 3],
  ["Gold", 6],
];

/** Live "now", ticking once a second after mount (null on the server). */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** getlayers' opt-ring: track + arc on a 100-unit path, value in the middle. */
function Ring({
  fraction,
  value,
  tone,
  size,
  label,
}: {
  fraction: number;
  value: ReactNode;
  tone?: "due";
  size?: string;
  label: string;
}) {
  const target = Math.max(0, Math.min(1, fraction));
  // Start empty and fill on the next frame, so every arrival of data reads as
  // a ring filling forward — never a full ring unwinding to a smaller value.
  const [f, setF] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setF(target));
    return () => cancelAnimationFrame(id);
  }, [target]);
  // A clock reads "mm:ss" — five glyphs need a smaller face than a score.
  const long = typeof value === "string" && value.length > 3;
  const vars = { ...(size ? { "--ring": size } : {}), ...(long ? { "--value-scale": 0.2 } : {}) } as React.CSSProperties;
  return (
    <span className="mb-ring" data-tone={tone} role="img" aria-label={label} style={vars}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="mb-ring__track" cx="50" cy="50" r="46" pathLength={100} />
        <circle className="mb-ring__arc" cx="50" cy="50" r="46" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - f * 100} />
        <circle className="mb-ring__scan" cx="50" cy="50" r="46" pathLength={100} strokeDasharray="18 82" />
      </svg>
      <span className="mb-ring__value" aria-hidden>
        {value}
      </span>
    </span>
  );
}

function Card({
  icon,
  title,
  text,
  tone,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  text: ReactNode;
  tone?: "periwinkle" | "lilac";
  children: ReactNode;
}) {
  return (
    <article className={`mb-card${tone ? ` mb-card--${tone}` : ""}`}>
      <div className="mb-copy">
        <span className="mb-icon" aria-hidden>
          {icon}
        </span>
        <div className="mb-copy__body">
          <h3 className="mb-card__title">{title}</h3>
          <p className="mb-card__text">{text}</p>
        </div>
      </div>
      <div className="mb-media">{children}</div>
    </article>
  );
}

const Check = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <path d="M3.5 8.4 6.6 11.4 12.5 4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Dot = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

const IconGauge = (
  <svg viewBox="0 0 16 16" fill="none">
    <path d="M2.2 11.6a6 6 0 1 1 11.6 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M8 10.2 10.9 6.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="8" cy="10.4" r="1.1" fill="currentColor" />
  </svg>
);
const IconStairs = (
  <svg viewBox="0 0 16 16" fill="none">
    <path d="M2 13.5h3.5V10H9V6.5h3.5V3H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const IconCard = (
  <svg viewBox="0 0 16 16" fill="none">
    <rect x="2" y="3.5" width="12" height="9" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4.8 9.6h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
const IconVault = (
  <svg viewBox="0 0 16 16" fill="none">
    <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export function MembershipBento({
  data,
  live,
  loading = false,
  empty = false,
  connected,
  busy,
  onSubscribe,
  onTopUp,
  onCancel,
}: {
  data: MembershipData;
  live: boolean;
  /** Wallet connected (or restoring) but its vault not read yet: skeletons, empty rings. */
  loading?: boolean;
  /** Wallet connected, no vault: an empty card, never the demo numbers. */
  empty?: boolean;
  connected: boolean;
  /** Label of the action awaiting a signature ("Subscribe" | "Top up" | "Cancel"). */
  busy: string | null;
  onSubscribe: () => void;
  onTopUp: () => void;
  onCancel: () => void;
}) {
  const now = useNow();
  const tier = tierOf(data.paidCycles);
  const nextFee = feeFor(data.paidCycles + 1);
  const funded = canCollect(data.balanceLovelace, data.paidCycles);

  const remaining = now === null ? CYCLE_INTERVAL_MS : Math.max(0, data.nextChargeMs - now);
  const due = now !== null && remaining <= 0;
  const s = Math.floor(remaining / 1000);
  const clock = now === null ? "--:--" : due ? "Due" : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  // Progress toward the next tier (Gold is the top: full ring).
  const nextRung = LADDER.find(([, from]) => from > data.paidCycles);
  const rungFrom = [...LADDER].reverse().find(([, from]) => from <= data.paidCycles)?.[1] ?? 1;
  const tierFraction = nextRung ? (data.paidCycles - rungFrom + 1) / (nextRung[1] - rungFrom + 1) : 1;

  const ref = CIP68_REF_LABEL + data.tokenBody;
  const user = CIP68_USER_LABEL + data.tokenBody;

  return (
    <div className="mb" data-loading={loading ? "" : undefined} data-empty={empty && !loading ? "" : undefined} aria-busy={loading}>
      <div className="mb-head">
        <div>
          <span className="mb-eyebrow">Your membership</span>
          <h2 className="mb-title">One vault. Every cycle paid on-chain.</h2>
        </div>
        <p className="mb-head__note">
          {loading ? "Reading your vault from Preprod…" : live ? "Live vault — read from Preprod." : connected ? "No vault yet — subscribe to mint one." : "Preview — connect a wallet to see your own vault."}
        </p>
      </div>

      <div className="mb-grid">
        <Card
          icon={IconGauge}
          title={loading ? "Reading your vault…" : empty ? "No vault yet" : !funded ? "Top up to stay active" : due ? "This cycle is due" : "Next pull, on schedule"}
          text={
            empty && !loading
              ? "Subscribe to lock ADA and pay cycle one. After that the provider can pull exactly one fee per 10-minute cycle — never early, never twice."
              : !loading && !funded
              ? `The next ${ada(nextFee)} ₳ fee would leave less than Cardano's ${ada(VAULT_MIN_LOVELACE)} ₳ minimum in the vault. Top up and the provider can collect again.`
              : "The provider can only charge once the deadline passes — exactly one cycle, never more, however late."
          }
        >
          <div className="mb-pull">
            <div className="mb-rings">
              <div className="mb-ring-wrap">
                <Ring fraction={loading ? 0 : due ? 1 : remaining / CYCLE_INTERVAL_MS} value={clock} tone={due ? "due" : undefined} label={`Next pull: ${clock}`} />
                <span className="mb-ring-label">Next pull</span>
              </div>
              <div className="mb-ring-wrap">
                <Ring fraction={loading ? 0 : tierFraction} value={data.paidCycles} label={`${data.paidCycles} cycles paid`} />
                <span className="mb-ring-label">Cycles paid</span>
              </div>
            </div>
            <dl className="mb-floor">
              <div>
                <dt>Balance</dt>
                <dd>{ada(data.balanceLovelace)} ₳</dd>
              </div>
              <div>
                <dt>Next fee</dt>
                <dd>{ada(nextFee)} ₳</dd>
              </div>
              <div>
                <dt>Cycle</dt>
                <dd>10 min</dd>
              </div>
              <div>
                <dt>Tier</dt>
                <dd>{tier}</dd>
              </div>
            </dl>
          </div>
        </Card>

        <Card
          tone="periwinkle"
          icon={IconStairs}
          title={loading || empty ? "Your tier" : `${tier} tier, ${ada(nextFee)} ₳ a cycle`}
          text={loading ? "Your discount is read straight from your on-chain cycle count." : empty ? "Everyone starts at Bronze (10 ₳). Stay 3 cycles for Silver (9 ₳), 6 for Gold (8 ₳) — read from your on-chain count." : nextRung ? `${nextRung[1] - data.paidCycles} more cycle${nextRung[1] - data.paidCycles === 1 ? "" : "s"} to ${nextRung[0]}. The discount is read straight from your on-chain count.` : "Top tier reached — every cycle from here bills at the lowest rate."}
        >
          <div className="mb-tier">
            <Ring fraction={loading ? 0 : tierFraction} value={`${ada(nextFee)}₳`} size="4.5rem" label={`${tier} tier`} />
            <ul className="mb-chips">
              {LADDER.map(([t, from]) => {
                const reached = data.paidCycles >= from;
                return (
                  <li key={t} className="mb-chip" data-pending={reached ? undefined : ""}>
                    {reached ? <Check /> : <Dot />}
                    {t.toLowerCase()} · {ada(feeFor(from))} ₳
                  </li>
                );
              })}
              <li className="mb-chip"><Check />cycle-{data.paidCycles}</li>
              <li className="mb-chip"><Check />one-charge-per-cycle</li>
              <li className="mb-chip"><Check />tier-from-datum</li>
              <li className="mb-chip"><Check />overdue-safe</li>
            </ul>
          </div>
        </Card>

        <Card
          tone="lilac"
          icon={IconCard}
          title={loading || empty ? "Your CIP-68 card" : `CIP-68 card #${serial(data.memberNumber)}`}
          text="The reference token stays locked in the vault with your datum; the user token lives in your wallet. Cancel burns both."
        >
          <ul className="mb-tree">
            <li className="mb-tree__root">
              <span>policy/{short(POLICY_ID)}</span>
              <span className="mb-tree__note">vault script</span>
            </li>
            <li>
              <span><span className="mb-tree__branch">├ </span>(100) {short(ref)}</span>
              <span className="mb-tree__note">in vault</span>
            </li>
            <li>
              <span><span className="mb-tree__branch">└ </span>(222) {short(user)}</span>
              <span className="mb-tree__note">your wallet</span>
            </li>
            <li>
              <span><span className="mb-tree__branch">  datum </span>member {data.memberNumber} · cycles {data.paidCycles}</span>
              <span className="mb-tree__note">inline</span>
            </li>
            <li className="mb-tree__foot">
              <span>Aiken · Plutus V3</span>
              <span>4 script purposes</span>
            </li>
          </ul>
        </Card>

        <Card
          icon={IconVault}
          title="Manage your vault"
          text="Subscribe mints your card and pays cycle one. Top up whenever the balance runs low. Cancel to burn and refund the rest."
        >
          <div className="mb-actions">
            <LxButton variant="glass" size="sm" onClick={onSubscribe} pending={busy === "Subscribe"}>
              {connected ? "Subscribe — 10 ₳" : "Connect wallet to subscribe"}
            </LxButton>
            <LxButton variant="secondary" size="sm" onClick={onTopUp} pending={busy === "Top up"}>
              Top up 5 ₳
            </LxButton>
            <LxButton variant="ghost" size="sm" onClick={onCancel} pending={busy === "Cancel"}>
              Cancel &amp; refund
            </LxButton>
            <span className="mb-actions__note">signed in your wallet · settles on Preprod</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
