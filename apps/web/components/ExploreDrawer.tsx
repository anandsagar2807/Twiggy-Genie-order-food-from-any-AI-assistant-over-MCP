"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Search, Star, Clock, Leaf, Flame, ArrowLeft, Egg, Beef } from "lucide-react";
import { api, type Restaurant, type Dish } from "@/lib/api";

const CUISINES = [
  "South Indian",
  "North Indian",
  "Chinese",
  "Biryani",
  "Street Food",
  "Desserts",
  "Healthy",
  "Seafood",
];

interface Filters {
  cuisine: string | null;
  minRating: boolean;
  under30: boolean;
  jainOnly: boolean;
  maxSpice: number | null;
}

export function ExploreDrawer({
  open,
  onClose,
  city,
  onAskGenieAbout,
}: {
  open: boolean;
  onClose: () => void;
  city: string;
  /** Called when the user asks about a specific dish from within the drawer — the drawer
   * never adds to cart itself (that always flows through the Genie conversation), it just
   * hands the request back to the chat page to send as a message. */
  onAskGenieAbout: (message: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState<Filters>({
    cuisine: null,
    minRating: false,
    under30: false,
    jainOnly: false,
    maxSpice: null,
  });

  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .listRestaurants({ city, cuisine: filters.cuisine ?? undefined })
      .then(({ restaurants }) => setRestaurants(restaurants))
      .catch(() => setRestaurants([]))
      .finally(() => setLoading(false));
  }, [open, city, filters.cuisine]);

  useEffect(() => {
    if (!open) setSelectedRestaurant(null);
  }, [open]);

  function openMenu(r: Restaurant) {
    setSelectedRestaurant(r);
    setMenuLoading(true);
    api
      .getMenu(r.externalId)
      .then(({ dishes }) => setDishes(dishes))
      .catch(() => setDishes([]))
      .finally(() => setMenuLoading(false));
  }

  const filteredDishes = dishes.filter((d) => {
    if (filters.jainOnly && !d.jainFriendly) return false;
    if (filters.maxSpice !== null && d.spiceLevel > filters.maxSpice) return false;
    return true;
  });

  const filteredRestaurants = restaurants.filter((r) => {
    if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false;
    if (filters.minRating && r.rating < 4) return false;
    return true;
  });

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-cardamom-900/30 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 z-50 h-full w-full max-w-md overflow-y-auto border-l border-border bg-alabaster p-5 dark:border-border-dark dark:bg-alabaster-dark"
          >
            <div className="mb-4 flex items-center justify-between">
              {selectedRestaurant ? (
                <button
                  onClick={() => setSelectedRestaurant(null)}
                  className="flex items-center gap-1.5 font-display text-2xl italic text-cardamom-900 dark:text-cardamom-50"
                >
                  <ArrowLeft className="h-5 w-5 not-italic" />
                  {selectedRestaurant.name}
                </button>
              ) : (
                <h2 className="font-display text-2xl italic text-cardamom-900 dark:text-cardamom-50">Explore</h2>
              )}
              <button onClick={onClose} className="btn-ghost">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedRestaurant ? (
              <>
                <div className="mb-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => setFilters((f) => ({ ...f, jainOnly: !f.jainOnly }))}
                    className={filters.jainOnly ? "chip-active" : "chip"}
                  >
                    <Leaf className="h-3 w-3" /> Jain friendly
                  </button>
                  <button
                    onClick={() => setFilters((f) => ({ ...f, maxSpice: f.maxSpice === 2 ? null : 2 }))}
                    className={filters.maxSpice === 2 ? "chip-active" : "chip"}
                  >
                    <Flame className="h-3 w-3" /> Spice ≤ 2
                  </button>
                </div>

                {menuLoading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="skeleton h-16" />
                    ))}
                  </div>
                ) : filteredDishes.length === 0 ? (
                  <p className="py-8 text-center text-sm text-cardamom-400">No dishes match these filters.</p>
                ) : (
                  <div className="space-y-2">
                    {filteredDishes.map((d) => (
                      <ExploreDishRow
                        key={d.externalId}
                        dish={d}
                        onAsk={() =>
                          onAskGenieAbout(
                            `Tell me more about ${d.name} at ${selectedRestaurant.name} and add it to my cart if it works for me.`
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cardamom-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search restaurants in ${city}`}
                    className="input-field pl-9"
                  />
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => setFilters((f) => ({ ...f, minRating: !f.minRating }))}
                    className={filters.minRating ? "chip-active" : "chip"}
                  >
                    <Star className="h-3 w-3" /> Rating 4+
                  </button>
                  <button
                    onClick={() => setFilters((f) => ({ ...f, under30: !f.under30 }))}
                    className={filters.under30 ? "chip-active" : "chip"}
                  >
                    <Clock className="h-3 w-3" /> Under 30m
                  </button>
                  <button
                    onClick={() => setFilters((f) => ({ ...f, jainOnly: !f.jainOnly }))}
                    className={filters.jainOnly ? "chip-active" : "chip"}
                  >
                    <Leaf className="h-3 w-3" /> Jain friendly
                  </button>
                  <button
                    onClick={() => setFilters((f) => ({ ...f, maxSpice: f.maxSpice === 2 ? null : 2 }))}
                    className={filters.maxSpice === 2 ? "chip-active" : "chip"}
                  >
                    <Flame className="h-3 w-3" /> Spice ≤ 2
                  </button>
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  {CUISINES.map((c) => (
                    <button
                      key={c}
                      onClick={() => setFilters((f) => ({ ...f, cuisine: f.cuisine === c ? null : c }))}
                      className={filters.cuisine === c ? "chip-active" : "chip"}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {loading ? (
                  <div className="space-y-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="skeleton h-20" />
                    ))}
                  </div>
                ) : filteredRestaurants.length === 0 ? (
                  <p className="py-8 text-center text-sm text-cardamom-400">No restaurants match these filters.</p>
                ) : (
                  <div className="space-y-2">
                    {filteredRestaurants.map((r) => (
                      <ExploreRestaurantRow key={r.externalId} restaurant={r} onSelect={() => openMenu(r)} />
                    ))}
                  </div>
                )}
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function ExploreRestaurantRow({ restaurant, onSelect }: { restaurant: Restaurant; onSelect: () => void }) {
  return (
    <button onClick={onSelect} className="card-elevated flex w-full items-center justify-between p-3 text-left">
      <div>
        <p className="font-medium text-cardamom-800 dark:text-cardamom-100">{restaurant.name}</p>
        <p className="text-xs text-cardamom-400">
          {restaurant.cuisine} · {restaurant.isOpen ? "Open" : "Closed"}
        </p>
      </div>
      <span className="pill bg-saffron-50 text-saffron-700 dark:bg-saffron-900/30 dark:text-saffron-300">
        <Star className="h-3 w-3 fill-saffron-500 text-saffron-500" />
        {restaurant.rating.toFixed(1)}
      </span>
    </button>
  );
}

function ExploreDishRow({ dish, onAsk }: { dish: Dish; onAsk: () => void }) {
  const Icon = dish.vegType === "veg" ? Leaf : dish.vegType === "egg" ? Egg : Beef;
  return (
    <button onClick={onAsk} className="card-elevated flex w-full items-center justify-between p-3 text-left">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-cardamom-400" />
        <div>
          <p className="font-medium text-cardamom-800 dark:text-cardamom-100">{dish.name}</p>
          <p className="text-xs text-cardamom-400">
            ₹{dish.price.toFixed(0)}
            {dish.jainFriendly && " · Jain"}
            {dish.spiceLevel > 0 && (
              <span className="ml-1 inline-flex items-center gap-0.5">
                <Flame className="h-3 w-3 text-saffron-500" />
                {dish.spiceLevel}
              </span>
            )}
          </p>
        </div>
      </div>
    </button>
  );
}
