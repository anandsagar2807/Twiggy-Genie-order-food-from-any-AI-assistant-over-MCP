
/**
 * One-time script: fetches a real Unsplash photo for each of Twiggy Genie's 46 unique
 * dish names and 8 cuisines, and writes the results to packages/db/data/dish_photos.json.
 * Run manually (node scripts/fetch-dish-photos.js) \u2014 NOT part of the app's runtime request
 * path, so the app never depends on a live Unsplash call or rate limit at demo time.
 *
 * Parses .env manually instead of requiring the `dotenv` package, since this script lives
 * outside any single workspace package and shouldn't assume a particular package's
 * dependency is hoisted to somewhere Node can resolve it from here.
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

const DISH_NAMES = ["Aloo Paratha","Bhel Puri","Butter Chicken","Chettinad Chicken","Chicken Kathi Roll",
  "Chilli Paneer","Chocolate Brownie","Chole Bhature","Crab Masala","Dabeli","Dal Makhani","Egg Biryani",
  "Egg Fried Rice","Fish Fry","Fruit Custard","Grilled Chicken Bowl","Gulab Jamun",
  "Hyderabadi Chicken Biryani","Idli Sambar","Jeera Rice","Kadai Paneer","Kung Pao Chicken","Lemon Rice",
  "Masala Dosa","Medu Vada","Millet Khichdi","Mutton Biryani","Mysore Masala Dosa","Paneer Biryani",
  "Paneer Butter Masala","Paneer Tikka Salad","Pani Puri","Pav Bhaji","Peanut Chikki","Prawn Curry",
  "Quinoa Salad","Rasmalai","Rava Upma","Rogan Josh","Schezwan Fried Rice","Sprouts Chaat","Vada Pav",
  "Veg Dum Biryani","Veg Hakka Noodles","Veg Manchurian","Veg Thali (Coastal)"];

const CUISINES = ["Biryani","Chinese","Desserts","Healthy","North Indian","Seafood","South Indian","Street Food"];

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
  const out = { dishes: {}, cuisines: {} };

  for (const name of DISH_NAMES) {
    out.dishes[name] = await searchUnsplash(`${name} indian food`);
    await new Promise((r) => setTimeout(r, 300));
  }
  for (const c of CUISINES) {
    out.cuisines[c] = await searchUnsplash(`${c} indian food`);
    await new Promise((r) => setTimeout(r, 300));
  }

  const outPath = path.join(__dirname, "..", "packages", "db", "data", "dish_photos.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));

  const missingDishes = Object.entries(out.dishes).filter(([, v]) => !v || v.error).map(([k]) => k);
  const missingCuisines = Object.entries(out.cuisines).filter(([, v]) => !v || v.error).map(([k]) => k);
  console.log("Dishes fetched:", DISH_NAMES.length - missingDishes.length, "/", DISH_NAMES.length);
  console.log("Dishes missing:", missingDishes);
  console.log("Cuisines fetched:", CUISINES.length - missingCuisines.length, "/", CUISINES.length);
  console.log("Cuisines missing:", missingCuisines);
  console.log("Saved to", outPath);
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exit(1);
});
