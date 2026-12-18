"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { springs } from "@/shared/lib/motion/spring-presets";
import { Spark } from "@/shared/ui/spark";
import { WalletConnect, WalletModal } from "@/components/wallet-connect";
import { Toaster } from "@/components/toaster";
import { VaughnWordmark } from "@/components/vaughn-wordmark";
import { LxMegaMenu, type MegaCategory } from "./lx-mega-menu";
import { megaPreviews } from "@/components/mega-previews";
import { LxSearchDialog, type SearchEntry } from "./lx-search-dialog";

type NavEntry = { label: string; href: string; mega?: MegaCategory[] };

const PEACH = "#ffa582";
const PERI = "#a2b7f5";
const SILVER = "#d4d9e4";

const protocolCategories: MegaCategory[] = [
  {
    label: "For subscribers",
    href: "/",
    glyph: "◍",
    cards: [
      { title: "Subscribe once", href: "/#membership", badge: "10 ₳", tone: [PEACH, PERI] },
      { title: "Top up anytime", href: "/#membership", tone: [PERI, SILVER] },
      { title: "Cancel & refund", href: "/#membership", tone: [SILVER, PEACH] },
    ],
  },
  {
    label: "For providers",
    href: "/provider",
    glyph: "▦",
    cards: [
      { title: "Charge on deadline", href: "/provider", tone: [PERI, PEACH] },
      { title: "Batch Collect", href: "/provider", tone: [PEACH, SILVER] },
      { title: "Status dashboard", href: "/provider", tone: [SILVER, PERI] },
    ],
  },
  {
    label: "Protocol",
    href: "/",
    glyph: "✶",
    cards: [
      { title: "Tier discounts", href: "/#how-it-works", tone: ["#ff9a5c", PEACH] },
      { title: "CIP-68 member NFT", href: "/#membership", badge: "Dynamic", tone: [PERI, "#9ad7ff"] },
      { title: "Aiken · Plutus V3", href: "/#how-it-works", tone: [SILVER, PERI] },
    ],
  },
];

// Every card shows the feature it links to.
for (const cat of protocolCategories) for (const card of cat.cards) card.preview = megaPreviews[card.title];

const nav: NavEntry[] = [
  { label: "Portal", href: "/" },
  { label: "Provider", href: "/provider" },
  { label: "How it works", href: "/#how-it-works", mega: protocolCategories },
];

/** Vault chrome — the getlayers floating header, adapted: three glass pills,
 *  mega panel on "How it works", wallet connect in the actions slot. */
export function VaultHeader({
  current,
  searchEntries,
}: {
  current?: string;
  searchEntries: SearchEntry[];
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const reduced = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(closeTimer.current);
    };
  }, []);

  const scheduleClose = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), 160);
  };
  const cancelClose = () => window.clearTimeout(closeTimer.current);

  const active = nav.find((entry) => entry.label === open && entry.mega);

  return (
    <>
      <header className="lx-header" data-scrolled={scrolled}>
        <div className="lx-header__bar" aria-hidden>
          <div className="lx-header__blur" data-band="1" />
          <div className="lx-header__blur" data-band="2" />
          <div className="lx-header__blur" data-band="3" />
          <div className="lx-header__blur" data-band="4" />
        </div>

        <Link className="lx-header__brand" href="/" aria-label="Vaughn home">
          <VaughnWordmark size="sm" />
        </Link>

        <div className="lx-header__groups" onMouseLeave={scheduleClose}>
          <div className="lx-header__search-group">
            <LxSearchDialog
              entries={searchEntries}
              onOpen={() => {
                cancelClose();
                setOpen(null);
              }}
            />
          </div>

          <nav className="lx-pill-group" aria-label="Main">
            {nav.map((entry) => (
              <Link
                key={entry.label}
                href={entry.href}
                className="lx-nav-item"
                aria-current={current === entry.label ? "page" : undefined}
                data-open={open === entry.label ? "true" : undefined}
                onMouseEnter={() => {
                  cancelClose();
                  setOpen(entry.mega ? entry.label : null);
                }}
                onFocus={() => setOpen(entry.mega ? entry.label : null)}
              >
                {entry.label}
              </Link>
            ))}
          </nav>

          <div className="lx-pill-group">
            <span className="lx-nav-item lx-nav-item--feature">
              <span aria-hidden className="lx-nav-item__glyph">
                <Spark />
              </span>
              Preprod
              <span className="lx-badge">Testnet</span>
            </span>
          </div>
        </div>

        <div className="lx-header__actions">
          <WalletConnect />
          <WalletModal />
          <Toaster />
        </div>
      </header>

      <AnimatePresence>
        {active ? (
          <div className="lx-mega-anchor">
            <div
              className="lx-mega-hit-area"
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
            >
              <motion.div
                initial={reduced ? false : { opacity: 1, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
                transition={reduced ? { duration: 0 } : springs.brisk}
              >
                <LxMegaMenu
                  categories={active.mega ?? []}
                  tagline="A decentralized subscription protocol on Cardano."
                  cta={{ label: "Open the Portal", href: "/" }}
                />
              </motion.div>
            </div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
