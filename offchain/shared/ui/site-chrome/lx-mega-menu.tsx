"use client"

import { AnimatePresence, motion } from "motion/react"
import Image from "next/image"
import Link from "next/link"
import { useRef, useState } from "react"
import { LxButton } from "@/shared/ui/lx-button"
import { BorderGlow } from "@/shared/ui/motion/border-glow"
import { SlidingThumb } from "@/shared/ui/motion/sliding-thumb"
import { useReducedMotionAfterMount } from "@/shared/lib/motion/use-reduced-motion-after-mount"

export type MegaCard = {
  title: string
  href: string
  badge?: string
  tone: [string, string]
  art?: string
  /** Live mini preview drawn over the aurora backdrop. */
  preview?: React.ReactNode
}
export type MegaCategory = { label: string; href: string; glyph: string; cards: MegaCard[] }

/**
 * Master and detail.
 *
 * The rail picks a category and the grid beside it swaps — the swap is the
 * whole point of the component, so it animates: the outgoing set leaves and the
 * incoming one arrives staggered, which reads as the panel answering rather
 * than as the page reloading inside a box.
 *
 * Cards take the pointer border glow. It is the only affordance saying which
 * card a click would open, since nothing here moves or scales on hover.
 */
export function LxMegaMenu({
  categories,
  tagline,
  cta,
}: {
  categories: MegaCategory[]
  tagline: string
  cta: { label: string; href: string }
}) {
  const [activeLabel, setActiveLabel] = useState(categories[0]?.label ?? "")
  const reduced = useReducedMotionAfterMount()
  const railRef = useRef<HTMLDivElement>(null)
  const active = categories.find((c) => c.label === activeLabel) ?? categories[0]

  return (
    <div className="lx-mega">
      <div className="lx-mega__rail" ref={railRef}>
        <SlidingThumb
          containerRef={railRef}
          activeSelector='[data-active="true"]'
          className="lx-mega__thumb"
          initiallyVisible={Boolean(active)}
        />
        {categories.map((category, index) => (
          <div key={category.label} style={{ display: "contents" }}>
            {index === categories.length - 1 ? <hr className="lx-mega__rail-divider" /> : null}
            <button
              type="button"
              className="lx-mega__rail-item"
              data-active={category.label === active?.label}
              onMouseEnter={() => setActiveLabel(category.label)}
              onFocus={() => setActiveLabel(category.label)}
              onClick={() => setActiveLabel(category.label)}
            >
              <span className="lx-mega__rail-tile" aria-hidden>
                {category.glyph}
              </span>
              {category.label}
            </button>
          </div>
        ))}
      </div>

      <div className="lx-mega__grid">
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={active?.label}
            className="lx-mega__cards"
            initial={reduced ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{
              opacity: 0,
              y: reduced ? 0 : -8,
              pointerEvents: "none",
              transition: {
                duration: reduced ? 0 : 0.14,
                ease: [0.36, 0, 0.22, 1],
                pointerEvents: { duration: 0 },
              },
            }}
            transition={
              reduced
                ? { duration: 0 }
                : {
                    y: { type: "spring", stiffness: 500, damping: 36, restDelta: 0.05 },
                    opacity: { duration: 0.16, ease: [0.22, 0.6, 0.32, 1] },
                  }
            }
          >
            {active?.cards.map((card, index) => (
              <motion.div
                key={card.title}
                data-card={card.title}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduced ? 0 : 0.48,
                  delay: reduced ? 0 : index * 0.024,
                  ease: [0.28, 0.12, 0.22, 1],
                }}
              >
                <Link className="lx-mega__card" href={card.href}>
                  <BorderGlow size={210} />
                  <span
                    className="lx-mega__art"
                    style={
                      {
                        "--lx-tone-a": card.tone[0],
                        "--lx-tone-b": card.tone[1],
                      } as React.CSSProperties
                    }
                  >
                    {card.art ? (
                      <Image
                        className="lx-mega__img"
                        src={card.art}
                        alt=""
                        width={380}
                        height={238}
                        loading="eager"
                      />
                    ) : (
                      <span className="lx-aurora" aria-hidden>
                        <span className="lx-aurora__layer lx-aurora__layer--a" />
                        <span className="lx-aurora__layer lx-aurora__layer--b" />
                      </span>
                    )}
                    {card.preview ? <span className="lx-mega__preview">{card.preview}</span> : null}
                    {card.badge ? <span className="lx-mega__badge">{card.badge}</span> : null}
                  </span>
                  <span className="lx-mega__caption">
                    <svg className="lx-mega__arrow" viewBox="0 0 12 12" fill="none" aria-hidden>
                      <path
                        d="M3 9 9 3M4.2 3H9v4.8"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {card.title}
                  </span>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="lx-mega__bar">
        <p className="lx-mega__bar-text">{tagline}</p>
        <LxButton href={cta.href} variant="secondary">
          {cta.label}
        </LxButton>
      </div>
    </div>
  )
}
