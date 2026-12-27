"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Search, MapPin, ChevronDown } from "lucide-react";
import { TwiggyMark } from "@/components/TwiggyMark";
import { AuthGate } from "@/components/AuthGate";
import { DishShowcaseCard } from "@/components/DishShowcaseCard";
import { api, CITIES, type Dish, type Restaurant } from "@/lib/api";
import { getDishPhoto } from "@/lib/dishPhotos";

const MAX_PHOTO_REPEATS = 2;

/**
 * Per-city cuisine ordering: each city's regionally "famous" cuisine leads its homepage
 * section order, rather than one fixed order applied everywhere. Falls back to
 * DEFAULT_CUISINE_ORDER for a city not explicitly listed (keeps every city working even
 * if the dataset's city list ever grows beyond this map).
 */
const DEFAULT_CUISINE_ORDER = [
  "Biryani",
  "North Indian",
  "South Indian",
  "Chinese",
  "Street Food",
  "Seafood",
  "Desserts",
  "Healthy",
];

const CITY_CUISINE_ORDER: Record<string, string[]> = {
  Hyderabad: ["Biryani", "South Indian", "North Indian", "Seafood", "Chinese", "Street Food", "Desserts", "Healthy"],
  Bengaluru: ["South Indian", "North Indian", "Biryani", "Chinese", "Street Food", "Desserts", "Seafood", "Healthy"],
  Chennai: ["South Indian", "Seafood", "North Indian", "Biryani", "Street Food", "Desserts", "Chinese", "Healthy"],
  Mumbai: ["Street Food", "North Indian", "Biryani", "Seafood", "Chinese", "South Indian", "Desserts", "Healthy"],
  Delhi: ["North Indian", "Street Food", "Biryani", "Chinese", "South Indian", "Desserts", "Seafood", "Healthy"],
  Pune: ["Street Food", "North Indian", "South Indian", "Biryani", "Chinese", "Desserts", "Seafood", "Healthy"],
};

/** A specific dish name to pin as the very first card of the very first section, per city
 * \u2014 the city's single most iconic dish, shown before anything else even within its own
 * cuisine section. Cities not listed here just show their cuisine order's natural ranking. */
const CITY_SIGNATURE_DISH: Record<string, string> = {
  Hyderabad: "Hyderabadi Chicken Biryani",
};

type DishWithRestaurant = Dish & { restaurant: Restaurant };

/** Deterministic-seeded shuffle (Fisher-Yates with a simple string-hash seed) so the "mixed
 * up" order doesn't re-shuffle on every re-render (re-typing a search character, toggling
 * the city dropdown, etc.) \u2014 only when the underlying dish list itself actually changes
 * (new city, new search results). A plain Math.random() shuffle would re-order the whole
 * grid on every unrelated state update, which reads as broken/flickering, not "mixed up". */
function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const rand = () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return h / 0xffffffff;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function HomeBrowse() {
  const router = useRouter();
  const [city, setCity] = useState<string>(CITIES[0]);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dishes, setDishes] = useState<DishWithRestaurant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getProfile()
      .then(({ user }) => {
        if (typeof user.city === "string") setCity(user.city);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    api
      .searchDishes({ city })
      .then(({ dishes }) => setDishes(dishes))
      .catch(() => setDishes([]))
      .finally(() => setLoading(false));
  }, [city]);

  const filtered = query
    ? dishes.filter(
        (d) =>
          d.name.toLowerCase().includes(query.toLowerCase()) ||
          d.restaurant.name.toLowerCase().includes(query.toLowerCase())
      )
    : dishes;

  const signatureDishName = CITY_SIGNATURE_DISH[city];

  // One single mixed feed, not cuisine-grouped rows: every cuisine's dishes shuffled
  // together into one grid, EXCEPT the Biryani dishes, which are pulled out and placed
  // first \u2014 still themselves shuffled (not re-sorted by rating/price), so the "first row
  // is Biryani" rule holds without the rest of the page reading as sorted-by-category.
  // The city's signature dish (if any) leads even ahead of that Biryani shuffle.
  const shuffleSeed = `${city}:${query}:${filtered.length}`;
  // Only dishes with a real photo appear in the feed at all.
  const withPhoto = filtered.filter((d) => Boolean(getDishPhoto(d.name)));
  const biryaniDishes = seededShuffle(
    withPhoto.filter((d) => d.restaurant.cuisine === "Biryani"),
    `${shuffleSeed}:biryani`
  );
  const otherDishes = seededShuffle(
    withPhoto.filter((d) => d.restaurant.cuisine !== "Biryani"),
    `${shuffleSeed}:rest`
  );
  if (signatureDishName) {
    const signatureIndex = biryaniDishes.findIndex((d) => d.name.startsWith(signatureDishName));
    if (signatureIndex > 0) {
      const [signature] = biryaniDishes.splice(signatureIndex, 1);
      biryaniDishes.unshift(signature);
    }
  }
  // Interleave one Biryani, then one non-Biryani, so Biryani never stacks into a block.
  const mixedDishes: DishWithRestaurant[] = [];
  const maxLen = Math.max(biryaniDishes.length, otherDishes.length);
  for (let i = 0; i < maxLen; i++) {
    if (i < biryaniDishes.length) mixedDishes.push(biryaniDishes[i]);
    if (i < otherDishes.length) mixedDishes.push(otherDishes[i]);
  }

  // Cap each distinct photo URL to MAX_PHOTO_REPEATS appearances across the WHOLE page
  // \u2014 with only 46 unique dish names behind 3,000 dish rows, many rows share the exact
  // same fetched photo; past a couple of repeats the grid starts looking copy-pasted.
  // Dishes beyond the cap keep their real name/price/rating, they just render with the

  // Cap each photo URL's repeats; a dish beyond the cap is dropped from the feed entirely
  // (never rendered with a colored icon-tile fallback) \u2014 every rendered card always shows
  // a real photo.
  const photoUseCount = new Map<string, number>();
  const visibleDishes = mixedDishes.filter((dish) => {
    const photo = getDishPhoto(dish.name);
    if (!photo) return false;
    const used = photoUseCount.get(photo.url) ?? 0;
    if (used >= MAX_PHOTO_REPEATS) return false;
    photoUseCount.set(photo.url, used + 1);
    return true;
  });

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-alabaster/80 backdrop-blur-md">
        <div
          className="h-[3px] w-full"
          style={{
            background:
              "linear-gradient(90deg, #D95D24 0%, #EE9B63 25%, #2D3A31 50%, #EE9B63 75%, #D95D24 100%)",
          }}
        />
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-5">
          <div className="flex items-center gap-3">
            <TwiggyMark className="h-12 w-12" />
            <span className="font-display text-4xl font-bold italic text-cardamom-950">
              Twiggy
            </span>
          </div>

          <div className="relative">
            <button
              onClick={() => setCityMenuOpen((o) => !o)}
              className="btn-ghost gap-1 !px-2.5 text-sm"
            >
              <MapPin className="h-3.5 w-3.5 text-saffron-500" />
              {city}
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {cityMenuOpen && (
              <div className="card-elevated absolute left-0 top-full z-40 mt-1 w-40 overflow-hidden p-1">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setCity(c);
                      setCityMenuOpen(false);
                    }}
                    className={`block w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
                      c === city
                        ? "bg-saffron-50 text-saffron-700"
                        : "text-cardamom-700 hover:bg-alabaster"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cardamom-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search dishes or restaurants in ${city}`}
              className="input-field pl-9"
            />
          </div>

          {/* Orders and Cart as their own distinct header entries, separate from search and
              the Ask Genie CTA \u2014 mirrors the reference site's nav having its own dedicated
              Orders/Cart links rather than folding them into the chat experience. */}
          <button
            onClick={() => router.push("/orders")}
            className="btn-ghost text-sm"
          >
            Orders
          </button>
          <button
            onClick={() => router.push("/orders")}
            className="btn-ghost text-sm"
          >
            Cart
          </button>

          <button
            onClick={() => router.push("/genie")}
            className="relative inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-saffron-500 to-saffron-600 px-4 py-2.5 font-medium text-white shadow-elevated transition-all hover:shadow-lifted"
          >
            <Image src="/genie-concierge.png" alt="" width={18} height={18} className="h-[18px] w-[18px]" />
            Ask Genie
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6">
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl italic text-cardamom-900 sm:text-4xl">
            What are you craving in {city}?
          </h1>
          <p className="mt-2 text-sm text-cardamom-500">
            Browse real menus below, or let Genie ask you a few questions and order for you.
          </p>
        </div>

        {loading ? (
          <div className="space-y-8">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="skeleton h-6 w-40" />
                <div className="flex gap-4 overflow-hidden">
                  {Array.from({ length: 4 }).map((_, j) => (
                    <div key={j} className="skeleton h-64 w-56 shrink-0" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : visibleDishes.length === 0 ? (
          <p className="py-16 text-center text-sm text-cardamom-400">
            Nothing matches that search in {city} yet — try a different term, or just ask Genie.
          </p>
        ) : (
          // Single mixed feed, not cuisine-grouped rows \u2014 Biryani dishes occupy the first
          // slots (mixedDishes already orders them that way), everything else shuffled
          // together after. A responsive wrapping grid rather than a horizontal-scroll
          // row per cuisine, since there's only one "row concept" now.
          <div className="flex flex-wrap justify-center gap-5">
            {visibleDishes.slice(0, 60).map((dish) => (
              <DishActionCard
                key={dish.externalId}
                dish={dish}
                restaurant={dish.restaurant}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * Wraps DishShowcaseCard so clicking a dish shows exactly two options (never more, never
 * a bare "add to cart" with no alternative): add to cart manually right here, or hand it
 * to Genie to add automatically as part of a conversation. A small popover, not a full
 * navigation, so browsing isn't interrupted for the manual path.
 */
function DishActionCard({
  dish,
  restaurant,
  showPhoto = true,
}: {
  dish: Dish;
  restaurant: Restaurant;
  showPhoto?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  async function addManually() {
    setAdding(true);
    setAddError(null);
    try {
      await api.addToCart(dish.externalId, 1);
      router.push("/orders");
    } catch (err) {
      const e = err as Error & { status?: number; reason?: string };
      if (e.status === 400) {
        setAddError(e.reason || "Item couldn't be added. Please try again.");
      } else {
        setAddError("Couldn't add this to your cart. Please try again.");
      }
    } finally {
      setAdding(false);
    }
  }

  function addWithGenie() {
    router.push(
      `/genie?ask=${encodeURIComponent(
        `Add ${dish.name} from ${restaurant.name} to my cart if it works for my diet and budget.`
      )}`
    );
  }

  return (
    <div className="relative">
      <DishShowcaseCard
        dish={dish}
        restaurant={restaurant}
        onSelect={() => setOpen(true)}
        showPhoto={showPhoto}
      />
      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-cardamom-900/30 backdrop-blur-sm sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            className="card-elevated w-full max-w-sm rounded-t-2xl p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-display text-lg italic text-cardamom-900">{dish.name}</p>
            <p className="mb-4 text-xs text-cardamom-400">{restaurant.name} · ₹{dish.price.toFixed(0)}</p>
            {addError && <p className="mb-2 text-xs text-saffron-700">{addError}</p>}
            <div className="space-y-2">
              <button onClick={addManually} disabled={adding || added} className="btn-primary w-full">
                {added ? "Added to cart" : adding ? "Adding…" : "Add to cart myself"}
              </button>
              <button onClick={addWithGenie} className="btn-secondary w-full">
                Let Genie add it for me
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <AuthGate>
      <HomeBrowse />
    </AuthGate>
  );
}
