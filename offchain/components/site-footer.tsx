import Link from "next/link";
import { VaughnWordmark } from "./vaughn-wordmark";
import { LxWordmark3D } from "@/shared/ui/site-chrome/lx-wordmark-3d";

const columns = [
  {
    label: "Product",
    links: [
      { label: "Portal", href: "/" },
      { label: "Provider", href: "/provider" },
      { label: "How it works", href: "/#how-it-works" },
    ],
  },
  {
    label: "Protocol",
    links: [
      { label: "Tier discounts", href: "/#how-it-works" },
      { label: "CIP-68 NFT", href: "/#membership" },
      { label: "Batch Collect", href: "/provider" },
    ],
  },
  {
    label: "Links",
    links: [
      { label: "GitHub ↗", href: "https://github.com/vumotions/aiken-subscription-vault", external: true },
      { label: "Cardano Preprod ↗", href: "https://docs.cardano.org/", external: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer__panel">
        <div className="site-footer__top">
          <div>
            <VaughnWordmark size="sm" />
            <p className="site-footer__tagline">
              A decentralized subscription protocol on Cardano — pull-payments,
              dynamic CIP-68 membership, built with Aiken + MeshJS.
            </p>
          </div>

          <div className="site-footer__cols">
            {columns.map((col) => (
              <div key={col.label}>
                <p className="site-footer__label">{col.label}</p>
                <ul className="site-footer__list">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      {"external" in link && link.external ? (
                        <a className="site-footer__link" href={link.href} target="_blank" rel="noreferrer">
                          {link.label}
                        </a>
                      ) : (
                        <Link className="site-footer__link" href={link.href}>
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <hr className="site-footer__rule" />
        <div className="site-footer__copy">
          <span>© 2026 Vaughn · Built on Cardano with Aiken + MeshJS</span>
          <span>Preprod · Testnet</span>
        </div>

        <div className="site-footer__wordmark" aria-hidden>
          <LxWordmark3D />
        </div>
      </div>
    </footer>
  );
}
