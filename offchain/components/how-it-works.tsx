import { LxButton } from "@/shared/ui/lx-button";

const STEPS = [
  {
    title: "Subscribe once",
    text: "Lock ADA in the vault and mint your numbered CIP-68 pair — the reference card stays in the vault, the user card comes to your wallet.",
    meta: "mint (100)+(222) · lock datum",
    icon: (
      <svg viewBox="0 0 16 16" fill="none">
        <rect x="3" y="2.5" width="10" height="11" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 6.5h4M6 9.5h2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    title: "The protocol pulls",
    text: "Every 10 minutes the provider charges exactly one cycle on-chain — never early, never twice, even when it's late.",
    meta: "spend · Charge · now ≥ next_charge",
    icon: (
      <svg viewBox="0 0 16 16" fill="none">
        <path d="M13 8a5 5 0 1 1-1.46-3.54" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M13 2.8v2.6h-2.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    title: "Your tier climbs",
    text: "Stay subscribed and the fee drops — Bronze → Silver → Gold, read straight from your on-chain cycle count. Cancel any time to burn and refund.",
    meta: "10 ₳ → 9 ₳ → 8 ₳ per cycle",
    icon: (
      <svg viewBox="0 0 16 16" fill="none">
        <path d="M2 13.5h3.5V10H9V6.5h3.5V3H14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

/** "How it works" — getlayers' affiliate steps section, ported verbatim in
 *  structure: pill + gradient title with an action on the right, then three
 *  glyph cards hung off a gradient rail by a glowing node each. */
export function HowItWorks() {
  return (
    <div className="hiw">
      <div className="mb-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="mb-eyebrow">How it works</span>
          <h2 className="mb-title">Three steps to a self-charging subscription</h2>
        </div>
        <LxButton variant="glass" href="#membership">
          Start subscribing
        </LxButton>
      </div>

      <ol className="hiw-grid">
        {STEPS.map((s, i) => (
          <li key={s.title} className="hiw-step">
            <span className="hiw-node" aria-hidden />
            <article className="hiw-card">
              <div className="hiw-card__head">
                <span className="mb-icon" aria-hidden>
                  {s.icon}
                </span>
                <span className="mb-eyebrow mb-eyebrow--sm">Step {i + 1}</span>
              </div>
              <h3 className="mb-card__title">{s.title}</h3>
              <p className="mb-card__text">{s.text}</p>
              <span className="hiw-card__meta">{s.meta}</span>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
