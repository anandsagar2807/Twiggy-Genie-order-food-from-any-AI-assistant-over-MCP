"use client";

/**
 * TwiggyMark — Twiggy Genie's custom brand mark.
 *
 * Deliberately NOT a stock/Lucide icon (no generic sparkle, star, or bot glyph —
 * the exact "looks AI-generated" tell). This is a bespoke SVG built from the brand's
 * own shapes: a genie lamp silhouette whose rising smoke resolves into a delivery
 * route/pin, rendered in the Burnished Saffron -> Roasted Cardamom gradient already
 * defined in tailwind.config.js. The two motifs (genie + delivery) are literally
 * fused into one continuous line, so the mark reads as "this specific product",
 * not "AI assistant #4213".
 *
 * v2: the rising stroke was redesigned bolder and straighter after user feedback that
 * the original thin, curled S-curve read as a bent pump handle/hose at small (header)
 * size rather than as "smoke becoming a delivery pin". Fix: a thicker (4.2 vs 2.6),
 * nearly-straight stem with a single gentle bend, topped by a larger, more solid pin
 * circle — unambiguous at 32px.
 *
 * v3: the base was redesigned after user feedback — wider, rounder serving-dome
 * proportions with a clearly defined flat rim (a thin rect along the top edge),
 * a rounder lamp-like handle loop, and a shorter, more confident spout taper.
 * Reads distinctly as a genie-lamp/serving-dish silhouette rather than a vague
 * flattened blob, at both large and small (header) sizes.
 *
 * `animated` adds a slow, subtle idle motion (the smoke wisp gently drifting) via
 * Framer Motion — intentionally understated, not a spinning/pulsing "AI loading" cue.
 */
import { motion } from "framer-motion";

export function TwiggyMark({
  className = "h-8 w-8",
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  const gradientId = "twiggy-mark-gradient";

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Twiggy Genie"
    >
      <defs>
        <linearGradient id={gradientId} x1="4" y1="6" x2="44" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E37C40" />
          <stop offset="55%" stopColor="#D95D24" />
          <stop offset="100%" stopColor="#2D3A31" />
        </linearGradient>
      </defs>

      {/* Lamp base (v3): a wider, rounder serving-dome with a defined flat rim —
          nods to a serving dish / tiffin as much as a genie lamp. */}
      <path
        d="M6 30.5c0-1.4 1.1-2.5 2.5-2.5h31c1.4 0 2.5 1.1 2.5 2.5 0 6.2-8.1 10.5-18 10.5s-18-4.3-18-10.5z"
        fill={`url(#${gradientId})`}
      />
      <rect x="6" y="28" width="36" height="3" rx="1.5" fill={`url(#${gradientId})`} />
      <ellipse cx="24" cy="30.5" rx="18" ry="2.6" fill="#FAF8F5" fillOpacity="0.22" />

      {/* Lamp handle — rounder, more pronounced loop */}
      <path
        d="M36 28c4.4-0.8 7.5-3.4 7.5-7 0-3-2.3-5.3-5.4-6.2"
        stroke={`url(#${gradientId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
        fill="none"
      />

      {/* Spout — shorter, more confident taper */}
      <path
        d="M8 28 2 25.5c-1-0.5-1-1.9 0.1-2.3L10 20"
        stroke={`url(#${gradientId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* The signature fusion stroke: a bold, mostly-straight stem rising off the lamp,
          resolving into a solid-ringed delivery pin. Thickened and straightened (v2) so
          it reads unambiguously even at 32px — the original thin S-curve read as a bent
          pump handle, not "smoke becoming delivery". */}
      <motion.path
        d="M20 22.5c-1.2-4.2 1.2-8.2 0-13"
        stroke={`url(#${gradientId})`}
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
        animate={animated ? { d: [
          "M20 22.5c-1.2-4.2 1.2-8.2 0-13",
          "M20 22.5c-1.5-4 1.5-8 0.3-12.8",
          "M20 22.5c-1.2-4.2 1.2-8.2 0-13",
        ] } : undefined}
        transition={animated ? { duration: 5.5, repeat: Infinity, ease: "easeInOut" } : undefined}
      />
      {/* Delivery pin head, fused at the top of the smoke line */}
      <circle cx="20.3" cy="6.3" r="4.6" fill="#FAF8F5" stroke={`url(#${gradientId})`} strokeWidth="3.2" />
      <circle cx="20.3" cy="6.3" r="1.5" fill={`url(#${gradientId})`} />
    </svg>
  );
}
