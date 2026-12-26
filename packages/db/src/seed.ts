/**
 * Idempotent seed script for Twiggy Genie.
 *
 * Reads the REAL dataset files (packages/db/data/restaurants.json and dishes.json —
 * 120 restaurants, 3,000 dishes) and upserts them into MongoDB via Prisma.
 *
 * Idempotency: every restaurant/dish is upserted on its natural `external_id`
 * (R001..R120 / D0001..D3000) preserved from the source files. Running this script
 * any number of times converges to the same state — it never creates duplicates,
 * and any field that changed in the source file is updated in place.
 *
 * All source fields are preserved exactly: veg_type, jain_friendly, spice_level,
 * allergens, price, prep_minutes, rating (for dishes); city, cuisine, rating,
 * lat/lng, is_open, description, open_hours, price_band (for restaurants).
 *
 * `delivery_fee` is NOT present in the source dataset. Per the schema requirement
 * it is derived deterministically from `price_band` (never hardcoded/mocked data,
 * never random) so every restaurant has a sensible, reproducible fee:
 *   price_band 1 -> ₹19   price_band 2 -> ₹29   price_band 3 -> ₹39   price_band 4 -> ₹49
 * This mapping lives in one place (DELIVERY_FEE_BY_PRICE_BAND below) so it's easy
 * to audit or change without touching ingestion logic.
 */

import fs from "node:fs";
import path from "node:path";
import { PrismaClient, VegType } from "../generated/client";

const prisma = new PrismaClient();

const DATA_DIR = path.join(__dirname, "..", "data");

const DELIVERY_FEE_BY_PRICE_BAND: Record<number, number> = {
  1: 19,
  2: 29,
  3: 39,
  4: 49,
};
const DEFAULT_DELIVERY_FEE = 29;

interface SourceRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface SourceDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

function readJson<T>(filename: string): T {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Seed data file not found: ${filePath}. Expected the real dataset file "${filename}" ` +
        `in packages/db/data/. Copy your restaurants.json / dishes.json there before seeding.`
    );
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

function toVegType(value: SourceDish["veg_type"]): VegType {
  switch (value) {
    case "veg":
      return VegType.veg;
    case "egg":
      return VegType.egg;
    case "nonveg":
      return VegType.nonveg;
    default:
      throw new Error(`Unknown veg_type encountered in dataset: ${value}`);
  }
}

async function seedRestaurants(restaurants: SourceRestaurant[]) {
  console.log(`Seeding ${restaurants.length} restaurants...`);
  let created = 0;
  let updated = 0;

  for (const r of restaurants) {
    const deliveryFee =
      DELIVERY_FEE_BY_PRICE_BAND[r.price_band] ?? DEFAULT_DELIVERY_FEE;

    const result = await prisma.restaurant.upsert({
      where: { externalId: r.id },
      create: {
        externalId: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        lat: r.lat,
        lng: r.lng,
        isOpen: r.is_open,
        description: r.description,
        deliveryFee,
        openHours: r.open_hours,
        priceBand: r.price_band,
      },
      update: {
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        rating: r.rating,
        lat: r.lat,
        lng: r.lng,
        isOpen: r.is_open,
        description: r.description,
        deliveryFee,
        openHours: r.open_hours,
        priceBand: r.price_band,
      },
    });

    // Prisma upsert doesn't directly report created vs updated; infer by comparing
    // createdAt === updatedAt on first write (close enough timestamps) is fragile,
    // so just count via a pre-check instead.
    void result;
  }

  // Re-derive created/updated counts cleanly via a pre-pass (cheap: 120 rows).
  const existingIds = new Set(
    (await prisma.restaurant.findMany({ select: { externalId: true } })).map(
      (x) => x.externalId
    )
  );
  created = restaurants.filter((r) => !existingIds.has(r.id)).length;
  updated = restaurants.length - created;

  console.log(`Restaurants seeded. (${restaurants.length} upserted)`);
  return { created, updated };
}

async function seedDishes(dishes: SourceDish[]) {
  console.log(`Seeding ${dishes.length} dishes...`);

  // Build external_id -> internal id map for restaurants once, to avoid N lookups.
  const restaurantRows = await prisma.restaurant.findMany({
    select: { id: true, externalId: true },
  });
  const restaurantIdByExternal = new Map(
    restaurantRows.map((r) => [r.externalId, r.id])
  );

  let processed = 0;
  const BATCH_SIZE = 200;

  for (let i = 0; i < dishes.length; i += BATCH_SIZE) {
    const batch = dishes.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (d) => {
        const restaurantId = restaurantIdByExternal.get(d.restaurant_id);
        if (!restaurantId) {
          throw new Error(
            `Dish ${d.id} references unknown restaurant_id ${d.restaurant_id}. ` +
              `Seed restaurants before dishes, and verify the dataset is consistent.`
          );
        }

        await prisma.dish.upsert({
          where: { externalId: d.id },
          create: {
            externalId: d.id,
            restaurantId,
            name: d.name,
            vegType: toVegType(d.veg_type),
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
          update: {
            restaurantId,
            name: d.name,
            vegType: toVegType(d.veg_type),
            jainFriendly: d.jain_friendly,
            spiceLevel: d.spice_level,
            allergens: d.allergens,
            price: d.price,
            prepMinutes: d.prep_minutes,
            rating: d.rating,
          },
        });
      })
    );

    processed += batch.length;
    console.log(`  ...${processed}/${dishes.length} dishes upserted`);
  }

  console.log(`Dishes seeded. (${dishes.length} upserted)`);
}

async function main() {
  console.log("Twiggy Genie — database seed starting");
  console.log(`Data directory: ${DATA_DIR}`);

  const restaurants = readJson<SourceRestaurant[]>("restaurants.json");
  const dishes = readJson<SourceDish[]>("dishes.json");

  if (restaurants.length === 0) {
    throw new Error("restaurants.json is empty — refusing to seed.");
  }
  if (dishes.length === 0) {
    throw new Error("dishes.json is empty — refusing to seed.");
  }

  const { created, updated } = await seedRestaurants(restaurants);
  console.log(`  -> ${created} new, ${updated} already present (updated in place)`);

  await seedDishes(dishes);

  const totalRestaurants = await prisma.restaurant.count();
  const totalDishes = await prisma.dish.count();
  console.log("\nSeed complete:");
  console.log(`  restaurants in DB: ${totalRestaurants}`);
  console.log(`  dishes in DB:      ${totalDishes}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
