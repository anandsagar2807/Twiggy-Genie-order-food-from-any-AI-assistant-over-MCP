
/**
 * Retry script: re-fetches ONLY the dish names and cuisines that came back empty/errored
 * from the first run, using simplified/corrected query terms for names Unsplash's search
 * didn't match (e.g. "Hyderabadi Chicken Biryani" -> "chicken biryani"), and fetches
 * cuisines FIRST this time since they hit the demo rate limit last time (they ran after
 * all 46 dish queries had already used up the hourly quota).
 */
const fs = require("fs");
const path = require("path");

function loadEnvValue(key) {
  const envPath = path.join(__dirname, "..", ".env");
  const content = fs.readFileSync(envPath, "utf-8");
  const re = new RegExp(`^${key}\\s*=\\s*"?([^"\\n]*)"?`, "m");
  const match = content.match(re);
  return match ? match[1].trim() : undefined;
}

const ACCESS_KEY = loadEnvValue("UNSPLASH_ACCESS_KEY");
if (!ACCESS_KEY) {
  console.error("UNSPLASH_ACCESS_KEY not found in .env");
  process.exit(1);
}

// Simplified query override for names that returned zero results with "<name> indian food"
const DISH_QUERY_OVERRIDE = {
  "Aloo Paratha": "paratha bread",
  "Chettinad Chicken": "chicken curry",
  "Chicken Kathi Roll": "kathi roll wrap",
  "Chocolate Brownie": "chocolate brownie",
  "Chole Bhature": "chole bhature",
  "Dabeli": "indian street food sandwich",
  "Fruit Custard": "fruit custard dessert",
  "Hyderabadi Chicken Biryani": "chicken biryani",
  "Kadai Paneer": "paneer curry",
  "Kung Pao Chicken": "kung pao chicken",
  "Medu Vada": "vada indian",
  "Paneer Tikka Salad": "paneer tikka",
  "Pani Puri": "pani puri golgappa",
  "Peanut Chikki": "peanut brittle",
  "Rasmalai": "rasmalai indian dessert",
  "Rogan Josh": "mutton curry",
  "Schezwan Fried Rice": "fried rice",
  "Vada Pav": "vada pav",
  "Veg Hakka Noodles": "hakka noodles",
  "Veg Thali (Coastal)": "indian thali",
};

const CUISINE_QUERY_OVERRIDE = {
  "North Indian": "north indian curry",
  "Seafood": "seafood curry indian",
  "South Indian": "dosa south indian",
  "Street Food": "indian street food",
};

async function searchUnsplash(query) {
  const url = `https://api.unsplash.com/search/photos?${new URLSearchParams({
    query, per_page: "1", orientation: "squarish",
  })}`;
  const resp = await fetch(url, { headers: { Authorization: `Client-ID ${ACCESS_KEY}` } });
  if (!resp.ok) {
    return { error: `HTTP ${resp.status}` };
  }
  const data = await resp.json();
  const r = data.results && data.results[0];
  if (!r) return null;
  return {
    url: r.urls.small,
    alt: r.alt_description || query,
    photographer: r.user.name,
    photographer_url: r.user.links.html,
  };
}

async function main() {
  const existingPath = path.join(__dirname, "..", "packages", "db", "data", "dish_photos.json");
  const existing = JSON.parse(fs.readFileSync(existingPath, "utf-8"));

  // Cuisines FIRST this time (fewer of them, and they hit rate limit last time)
  for (const [c, query] of Object.entries(CUISINE_QUERY_OVERRIDE)) {
    existing.cuisines[c] = await searchUnsplash(query);
    await new Promise((r) => setTimeout(r, 1000));
  }

  for (const [name, query] of Object.entries(DISH_QUERY_OVERRIDE)) {
    existing.dishes[name] = await searchUnsplash(query);
    await new Promise((r) => setTimeout(r, 1000));
  }

  fs.writeFileSync(existingPath, JSON.stringify(existing, null, 2));

  const missingDishes = Object.entries(existing.dishes).filter(([, v]) => !v || v.error).map(([k]) => k);
  const missingCuisines = Object.entries(existing.cuisines).filter(([, v]) => !v || v.error).map(([k]) => k);
  console.log("Dishes fetched:", 46 - missingDishes.length, "/ 46");
  console.log("Dishes still missing:", missingDishes);
  console.log("Cuisines fetched:", 8 - missingCuisines.length, "/ 8");
  console.log("Cuisines still missing:", missingCuisines);
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exit(1);
});
