"use client"

import Link from "next/link"
import { SlidingThumb } from "@/shared/ui/motion/sliding-thumb"
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"

export type SearchEntry = {
  title: string
  href: string
  section: string
  keywords?: string
}

const suggestions = ["Subscribe", "Provider", "Batch Collect", "Tiers", "CIP-68"]

function SearchIcon() {
  return (
    <svg className="lx-search__icon" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m11 11 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function SearchEmptyIcon() {
  const gradientId = useId()
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden>
      <defs>
        <linearGradient id={gradientId} x2="0" y2="1">
          <stop stopColor="#feccc0" stopOpacity="0.42" />
          <stop offset="1" stopColor="#c0cef2" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <circle
        cx="13.8"
        cy="13.8"
        r="8.6"
        fill={`url(#${gradientId})`}
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <g fill="#ffbea2">
        <rect x="9.6" y="15.4" width="2.1" height="3.4" rx="0.7" opacity="0.4" />
        <rect x="12.75" y="12.9" width="2.1" height="5.9" rx="0.7" opacity="0.7" />
        <rect x="15.9" y="10.2" width="2.1" height="8.6" rx="0.7" />
      </g>
      <path d="m20.4 20.4 6.2 6.2" stroke="#ffbea2" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function LxSearchDialog({
  entries,
  onOpen,
}: {
  entries: SearchEntry[]
  onOpen: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const resultList = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState(0)
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const results = terms.length
    ? entries
        .filter((entry) => {
          const text = [entry.title, entry.section, entry.keywords].join(" ").toLowerCase()
          return terms.every((term) => text.includes(term))
        })
        .slice(0, 12)
    : []

  const groups = [...new Set(results.map((entry) => entry.section))].map((section) => ({
    section,
    entries: results.filter((entry) => entry.section === section),
  }))

  function openSearch() {
    if (!dialog.current || dialog.current.open) return
    onOpen()
    setQuery("")
    setSelected(0)
    dialog.current.showModal()
    input.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return
      event.preventDefault()
      if (dialog.current?.open) dialog.current.close()
      else openSearch()
    }

    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  })

  function select(next: number) {
    setSelected(next)
    dialog.current
      ?.querySelector(`[data-search-result="${next}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }

  function handleInputKey(event: KeyboardEvent<HTMLInputElement>) {
    if (!results.length || event.nativeEvent.isComposing) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const direction = event.key === "ArrowDown" ? 1 : -1
      select((selected + direction + results.length) % results.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      dialog.current
        ?.querySelector<HTMLAnchorElement>(`[data-search-result="${selected}"]`)
        ?.click()
    }
  }

  function updateQuery(value: string) {
    setQuery(value)
    setSelected(0)
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="lx-search"
        aria-label="Search"
        aria-haspopup="dialog"
        onClick={openSearch}
      >
        <SearchIcon />
        <span className="lx-kbd">⌘K</span>
      </button>

      <dialog
        ref={dialog}
        className="lx-search-dialog"
        aria-label="Search AWE"
        onClose={() => trigger.current?.focus({ preventScroll: true })}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return
          event.preventDefault()
          event.currentTarget.close()
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
      >
        <div className="lx-search-dialog__panel">
          <div className="lx-search-dialog__input-row">
            <SearchIcon />
            <input
              ref={input}
              type="search"
              placeholder="Search apps, articles and resources…"
              aria-label="Search apps, articles and resources"
              autoComplete="off"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              onKeyDown={handleInputKey}
            />
            {query && (
              <button
                type="button"
                className="lx-search-dialog__clear"
                aria-label="Clear search"
                onClick={() => {
                  updateQuery("")
                  input.current?.focus()
                }}
              >
                ×
              </button>
            )}
            <button
              type="button"
              className="lx-kbd"
              aria-label="Close search"
              onClick={() => dialog.current?.close()}
            >
              Esc
            </button>
          </div>

          {results.length ? (
            <div className="lx-search-dialog__results" ref={resultList} aria-label="Search results">
              <SlidingThumb
                containerRef={resultList}
                activeSelector='[data-selected="true"]'
                className="lx-search-dialog__thumb"
              />
              {groups.map(({ section, entries }) => (
                <section key={section} aria-label={section}>
                  <h2>
                    {section} <small>{entries.length}</small>
                  </h2>
                  <ul>
                    {entries.map((entry) => {
                      const index = results.indexOf(entry)
                      return (
                        <li key={entry.href}>
                          <Link
                            href={entry.href}
                            data-search-result={index}
                            data-selected={index === selected}
                            onMouseEnter={() => setSelected(index)}
                            onFocus={() => setSelected(index)}
                            onClick={() => dialog.current?.close()}
                          >
                            <span>{entry.title}</span>
                            <span className="lx-search-dialog__result-arrow" aria-hidden>
                              ↗
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <div className="lx-search-dialog__empty">
              <span className="lx-search-dialog__empty-icon">
                <SearchEmptyIcon />
              </span>
              {terms.length ? (
                <p role="status">No results for “{query.trim()}”</p>
              ) : (
                <>
                  <p>Find a Shopify app or guide.</p>
                  <div className="lx-search-dialog__suggestions">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          updateQuery(suggestion)
                          input.current?.focus()
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="lx-search-dialog__footer">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> navigate
            </span>
            <span>
              <kbd>↵</kbd> open
            </span>
            <span>
              <kbd>Esc</kbd> close
            </span>
          </div>
        </div>
      </dialog>
    </>
  )
}
