import { VaultHeader } from "@/shared/ui/site-chrome/vault-header";
import { LxButton } from "@/shared/ui/lx-button";
import { searchEntries } from "@/lib/search-entries";
import { feeFor, tierOf } from "@/lib/constants";

type Row = {
  member: number;
  tokenBody: string;
  paidCycles: number;
  balanceLovelace: number;
  nextChargeMs: number;
};

// Demo rows until live reads are wired.
const now = Date.now();
const rows: Row[] = [
  { member: 42, tokenBody: "cafe01", paidCycles: 4, balanceLovelace: 41_000_000, nextChargeMs: now - 120_000 },
  { member: 7, tokenBody: "cafe02", paidCycles: 6, balanceLovelace: 3_000_000, nextChargeMs: now - 30_000 },
  { member: 88, tokenBody: "cafe03", paidCycles: 1, balanceLovelace: 20_000_000, nextChargeMs: now + 300_000 },
];

const ada = (l: number) => (l / 1_000_000).toFixed(2);

function status(r: Row): { label: string; tone: string } {
  const fee = feeFor(r.paidCycles + 1);
  if (r.nextChargeMs > now) return { label: "Within deadline", tone: "var(--lx-ink-muted)" };
  if (r.balanceLovelace >= fee) return { label: "Due · funded", tone: "var(--lx-success)" };
  return { label: "Due · insufficient", tone: "var(--lx-danger)" };
}

export default function ProviderPage() {
  const due = rows.filter((r) => r.nextChargeMs <= now && r.balanceLovelace >= feeFor(r.paidCycles + 1));
  return (
    <>
      <VaultHeader current="Provider" searchEntries={searchEntries} />
      <main className="lx-shell">
        <section className="lx-section">
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              borderRadius: "var(--lx-r-stage)",
              background:
                "radial-gradient(130% 150% at 50% -30%, color-mix(in srgb, var(--lx-periwinkle) 10%, transparent), transparent 56%), radial-gradient(90% 120% at 100% -10%, color-mix(in srgb, var(--lx-silver-1) 8%, transparent), transparent 50%), var(--lx-surface-1)",
              boxShadow: "inset 0 1px 0 rgb(255 255 255 / 6%), inset 0 0 0 1px var(--lx-line-soft)",
              padding: "clamp(1.25rem, 1rem + 2vw, 2.25rem)",
              marginBottom: "var(--lx-s-6)",
            }}
          >
            <span className="lx-eyebrow">Provider</span>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: "var(--lx-s-4)",
                marginTop: "var(--lx-s-2)",
              }}
            >
              <h1 className="lx-h1">Dashboard</h1>
              <LxButton variant="primary">Batch Collect ({due.length})</LxButton>
            </div>
          </div>

          <div className="lx-card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="lx-scroller">
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9375rem" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "var(--lx-ink-muted)" }}>
                    <Th>Member</Th>
                    <Th>Tier</Th>
                    <Th>Cycles</Th>
                    <Th>Balance</Th>
                    <Th>Next fee</Th>
                    <Th>Status</Th>
                    <Th></Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const s = status(r);
                    return (
                      <tr key={r.member} style={{ borderTop: "1px solid var(--lx-line-soft)" }}>
                        <Td><strong>#{String(r.member).padStart(4, "0")}</strong></Td>
                        <Td>{tierOf(r.paidCycles)}</Td>
                        <Td>{r.paidCycles}</Td>
                        <Td>{ada(r.balanceLovelace)} ₳</Td>
                        <Td>{ada(feeFor(r.paidCycles + 1))} ₳</Td>
                        <Td><span style={{ color: s.tone }}>{s.label}</span></Td>
                        <Td style={{ textAlign: "right" }}>
                          <button className="lx-btn lx-btn--secondary" disabled={r.nextChargeMs > now}>
                            <span className="lx-btn__label">Charge</span>
                          </button>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

function Th({ children }: { children?: React.ReactNode }) {
  return <th style={{ padding: "var(--lx-s-3) var(--lx-s-4)", fontWeight: 500 }}>{children}</th>;
}
function Td({ children, style }: { children?: React.ReactNode; style?: React.CSSProperties }) {
  return <td style={{ padding: "var(--lx-s-3) var(--lx-s-4)", ...style }}>{children}</td>;
}
