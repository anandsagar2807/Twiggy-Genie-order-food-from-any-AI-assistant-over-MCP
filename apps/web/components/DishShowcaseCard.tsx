"use client";

import Image from "next/image";
import { Star, Leaf, Egg, Beef, Flame, MapPin } from "lucide-react";
import type { Dish, Restaurant } from "@/lib/api";
import { getDishPhoto } from "@/lib/dishPhotos";

/**
 * DishShowcaseCard \u2014 the homepage's dish tile, redesigned (v2) away from a plain
 * photo-on-top / text-below grid card into a single immersive photo surface: the name,
 * restaurant, price and rating sit as overlays directly on the photo (dark gradient
 * scrim for legibility) rather than in a separate text block underneath. A thin
 * spice-colored accent bar along the top edge replaces a text "Spice N/5" line, so the
 * whole card reads at a glance without needing to scan separate rows of text.
 *
 * Falls back to a colored veg/egg/nonveg icon tile (unchanged from v1) when this dish
 * name has no fetched photo yet \u2014 never a broken image.
 */
const SPICE_COLORS = ["bg-cardamom-200", "bg-saffron-300", "bg-saffron-400", "bg-saffron-500", "bg-rose-500", "bg-rose-700"];

export function DishShowcaseCard({
  dish,
  restaurant,
  onSelect,
  showPhoto = true,
}: {
  dish: Dish;
  restaurant: Restaurant;
  onSelect: () => void;
  /** When false, render the icon-tile fallback even though a real photo exists for this
   * dish name \u2014 used by the homepage to cap how many times any one fetched photo repeats
   * across the whole page (see app/page.tsx's MAX_PHOTO_REPEATS). */
  showPhoto?: boolean;
}) {
  const photo = showPhoto ? getDishPhoto(dish.name) : undefined;
  const Icon = dish.vegType === "veg" ? Leaf : dish.vegType === "egg" ? Egg : Beef;
  const vegColor =
    dish.vegType === "veg" ? "bg-emerald-500" : dish.vegType === "egg" ? "bg-amber-500" : "bg-rose-500";
  const spiceColor = SPICE_COLORS[Math.min(dish.spiceLevel, SPICE_COLORS.length - 1)];

  return (
    <button
      onClick={onSelect}
      className="group relative h-64 w-56 shrink-0 overflow-hidden rounded-2xl text-left shadow-subtle transition-all hover:-translate-y-1 hover:shadow-lifted"
    >
      {/* Spice-level accent bar along the top edge \u2014 replaces the old "Spice N/5" text row */}
      <span className={`absolute inset-x-0 top-0 z-10 h-1.5 ${spiceColor}`} />

      {photo ? (
        <Image
          src={photo.url}
          alt={photo.alt}
          fill
          sizes="224px"
          unoptimized
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className={`flex h-full w-full items-center justify-center ${vegColor}`}>
          <Icon className="h-10 w-10 text-white/90" />
        </div>
      )}

      {!restaurant.isOpen && (
        <span className="absolute inset-0 z-20 flex items-center justify-center bg-cardamom-900/70 text-sm font-medium text-white">
          Closed right now
        </span>
      )}

      {/* Rating badge floats on the photo itself, top-right \u2014 dark green pill per the
          reference design, unchanged color treatment from v1. */}
      <span className="pill absolute right-2.5 top-4 z-10 bg-emerald-900 text-white shadow-md">
        <Star className="h-3 w-3 fill-white text-white" />
        {dish.rating.toFixed(1)}
      </span>

      {/* Bottom content scrim: name, restaurant, price \u2014 all overlaid directly on the
          photo with a dark gradient for legibility, instead of a separate white panel. */}
      <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-10">
        <p className="truncate text-sm font-semibold text-white">{dish.name}</p>
        <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-white/80">
          <MapPin className="h-2.5 w-2.5 shrink-0" />
          {restaurant.name}
        </p>
        <p className="mt-1.5 font-display text-lg text-saffron-300">₹{dish.price.toFixed(0)}</p>
      </div>
    </button>
  );
}
