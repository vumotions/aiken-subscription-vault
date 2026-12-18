import type { SearchEntry } from "@/shared/ui/site-chrome/lx-search-dialog";

export const searchEntries: SearchEntry[] = [
  { title: "Subscriber Portal", href: "/", section: "Pages", keywords: "subscribe member card" },
  { title: "Provider Dashboard", href: "/provider", section: "Pages", keywords: "charge batch collect" },
  { title: "Subscribe", href: "/#membership", section: "Actions", keywords: "join mint nft 10 ada" },
  { title: "Top up", href: "/#membership", section: "Actions", keywords: "add ada deposit" },
  { title: "Cancel", href: "/#membership", section: "Actions", keywords: "refund burn" },
  { title: "Batch Collect", href: "/provider", section: "Provider", keywords: "withdraw zero trick" },
  { title: "Tier discounts", href: "/#how-it-works", section: "Protocol", keywords: "bronze silver gold fee" },
  { title: "CIP-68 member NFT", href: "/#membership", section: "Protocol", keywords: "reference user token" },
];
