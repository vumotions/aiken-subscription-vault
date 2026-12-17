"use client"

import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import Link from "next/link"
import { Spark } from "@/shared/ui/spark"
import { LxMegaMenu, type MegaCategory } from "./lx-mega-menu"
import { LxSearchDialog, type SearchEntry } from "./lx-search-dialog"
import { useEffect, useRef, useState } from "react"
import { springs } from "@/shared/lib/motion/spring-presets"

type NavEntry = { label: string; href: string; mega?: MegaCategory[] }

const appStoreHref = "https://apps.shopify.com/partners/aweapps"
const docsHref = "https://awecommerce.gitbook.io/awe-color-swatches"

const PEACH = "#ffa582"
const PERI = "#a2b7f5"
const SILVER = "#d4d9e4"

const appCategories: MegaCategory[] = [
  {
    label: "Color Swatches",
    href: "/color-swatches",
    glyph: "◍",
    cards: [
      {
        title: "Variant swatches",
        href: "/color-swatches",
        badge: "Live",
        tone: [PEACH, PERI],
        art: "/awe-products/chore-jacket-persimmon.png",
      },
      {
        title: "Grouped listings",
        href: "/color-swatches",
        tone: [PERI, SILVER],
        art: "/awe-products/chore-jacket-cobalt.png",
      },
      {
        title: "Collection page",
        href: "/color-swatches",
        tone: [SILVER, PEACH],
        art: "/awe-products/chore-jacket-sage.png",
      },
    ],
  },
  {
    label: "Seasonal Effects",
    href: "/seasonal-effects",
    glyph: "✶",
    cards: [
      { title: "Halloween", href: "/seasonal-effects", badge: "New", tone: ["#ff9a5c", PEACH] },
      { title: "Black Friday", href: "/seasonal-effects", tone: [SILVER, PERI] },
      { title: "Christmas", href: "/seasonal-effects", tone: [PERI, "#9ad7ff"] },
    ],
  },
  {
    label: "Combined Listings",
    href: "/color-swatches",
    glyph: "▦",
    cards: [
      {
        title: "One page per product",
        href: "/color-swatches",
        tone: [PERI, PEACH],
        art: "/swatches/chair-coral.jpg",
      },
      {
        title: "Colourway switching",
        href: "/color-swatches",
        tone: [PEACH, SILVER],
        art: "/swatches/chair-sage.jpg",
      },
      {
        title: "No duplicate SKUs",
        href: "/color-swatches",
        tone: [SILVER, PERI],
        art: "/swatches/chair-lavender.jpg",
      },
    ],
  },
  {
    label: "All apps",
    href: "/apps",
    glyph: "♡",
    cards: [
      { title: "On the App Store", href: "/apps", tone: [PEACH, PERI] },
      { title: "Demo stores", href: "/demo", badge: "New", tone: [PERI, SILVER] },
      { title: "Documentation", href: "/docs", tone: [SILVER, PEACH] },
    ],
  },
]

const nav: NavEntry[] = [
  { label: "Apps", href: "/apps", mega: appCategories },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/contact" },
]

const twoRowPreviewCategories = appCategories.map((category, index) => ({
  ...category,
  cards: [
    ...category.cards,
    ...appCategories[(index + 1) % appCategories.length]!.cards,
  ],
}))

/**
 * The floating header.
 *
 * Measured off the reference rather than designed from scratch, because the
 * details are the whole effect: three separate glass pills rather than one bar,
 * 49px tall, fully round, and scrolling changes nothing but the tint opacity —
 * the header never hides, shrinks or slides. A header that reacts to scroll
 * pulls attention every time the page moves; one that only deepens stays put
 * and stops being noticed, which is what it is for.
 *
 * The mega panel belongs to the header, not to a nav item. Moving between two
 * items with menus swaps the panel's contents instead of closing one and
 * opening another, so the panel geometry stays still under the pointer.
 */
export function LxHeader({
  current,
  searchEntries,
  previewTwoRows = false,
}: {
  current?: string
  searchEntries: SearchEntry[]
  previewTwoRows?: boolean
}) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const reduced = useReducedMotion()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.clearTimeout(closeTimer.current)
    }
  }, [])

  // A menu that closes the instant the pointer leaves the trigger is unusable:
  // the gap between the pill and the panel is dead space the pointer must cross.
  const scheduleClose = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(null), 160)
  }
  const cancelClose = () => window.clearTimeout(closeTimer.current)

  const active = nav.find((entry) => entry.label === open && entry.mega)

  return (
    <>
      <header className="lx-header" data-scrolled={scrolled}>
        {/* The tinted strip and its blur cascade, mirroring the reference's own
            structure: one absolutely-positioned bar carrying the gradient and
            the overhang, with the four blur bands as its children at inset 0.
            The overhang lives on the bar alone — the bands do not repeat it.
            Four separate elements because each band needs its own
            backdrop-filter under its own mask, and an element has only one. */}
        <div className="lx-header__bar" aria-hidden>
          <div className="lx-header__blur" data-band="1" />
          <div className="lx-header__blur" data-band="2" />
          <div className="lx-header__blur" data-band="3" />
          <div className="lx-header__blur" data-band="4" />
        </div>

        <Link className="lx-header__brand" href="/">
          <span aria-hidden className="lx-footer__tile">
            A
          </span>
          AWE
        </Link>

        <div className="lx-header__groups" onMouseLeave={scheduleClose}>
          <div className="lx-header__search-group">
            <LxSearchDialog
              entries={searchEntries}
              onOpen={() => {
                cancelClose()
                setOpen(null)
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
                  cancelClose()
                  setOpen(entry.mega ? entry.label : null)
                }}
                onFocus={() => setOpen(entry.mega ? entry.label : null)}
              >
                {entry.label}
              </Link>
            ))}
          </nav>
          {/* A highlighted pill of its own, the way the reference separates the
              thing it is currently pushing from the ordinary navigation. */}
          <div className="lx-pill-group">
            <Link href="/demo" className="lx-nav-item lx-nav-item--feature">
              <span aria-hidden className="lx-nav-item__glyph">
                <Spark />
              </span>
              Demo store
              <span className="lx-badge">New</span>
            </Link>
          </div>

          {/* Outbound destinations, kept apart from the site's own pages. */}
          <div className="lx-pill-group">
            <a className="lx-nav-item" href={appStoreHref} target="_blank" rel="noreferrer">
              App Store
            </a>
            <a className="lx-nav-item" href={docsHref} target="_blank" rel="noreferrer">
              Docs
            </a>
          </div>
        </div>

        <div className="lx-header__actions">
          <Link href="/contact" className="lx-account">
            Talk to us
          </Link>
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
                  categories={previewTwoRows ? twoRowPreviewCategories : (active.mega ?? [])}
                  tagline="Everything AWE ships for Shopify storefronts."
                  cta={{ label: "Browse the App Store", href: appStoreHref }}
                />
              </motion.div>
            </div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  )
}
