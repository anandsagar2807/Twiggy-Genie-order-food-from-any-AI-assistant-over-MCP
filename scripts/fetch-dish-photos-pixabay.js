
/**
 * Fills the gaps Unsplash's search missed: fetches real photos from Pixabay (CC0,
 * no attribution required, 100 req/min free tier \u2014 far more headroom than Unsplash's
 * 50/hour demo limit) for the 20 dish names and 4 cuisines that came back empty/errored
 * from fetch-dish-photos.js / retry-dish-photos.js, and merges them into the existing
 * packages/db/data/dish_photos.json rather than overwriting what's already there.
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

const PIXABAY_KEY = loadEnvValue("PIXABAY_ACCESS_KEY");
if (!PIXABAY_KEY) {
  console.error("PIXABAY_ACCESS_KEY not found in .env");
  process.exit(1);
}

// Still-missing dish names (20) and cuisines (4) from the Unsplash pass, with simplified
// query terms where the exact dish name is unlikely to match stock photo tags.
const MISSING_DISH_QUERIES = {
  "Aloo Paratha": "paratha indian bread",
  "Chettinad Chicken": "chicken curry indian",
  "Chicken Kathi Roll": "kathi roll wrap",
  "Chocolate Brownie": "chocolate brownie",
  "Chole Bhature": "chole bhature",
  "Dabeli": "indian sandwich street food",
  "Fruit Custard": "fruit custard dessert",
  "Hyderabadi Chicken Biryani": "hyderabadi biryani",
  "Kadai Paneer": "paneer curry indian",
  "Kung Pao Chicken": "kung pao chicken",
  "Medu Vada": "vada indian snack",
  "Paneer Tikka Salad": "paneer tikka",
  "Pani Puri": "pani puri golgappa",
  "Peanut Chikki": "peanut brittle",
  "Rasmalai": "rasmalai indian sweet",
  "Rogan Josh": "mutton curry indian",
  "Schezwan Fried Rice": "fried rice chinese",
  "Vada Pav": "vada pav indian",
  "Veg Hakka Noodles": "hakka noodles",
  "Veg Thali (Coastal)": "indian thali plate",
};

const MISSING_CUISINE_QUERIES = {
  "North Indian": "north indian curry food",
  Seafood: "seafood curry indian",
  "South Indian": "dosa south indian food",
  "Street Food": "indian street food",
};

async function searchPixabay(query) {
  const url = `https://pixabay.com/api/?${new URLSearchParams({
    key: PIXABAY_KEY,
    q: query,
    image_type: "photo",
    category: "food",
    safesearch: "true",
    per_page: "3",
  })}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    return { error: `HTTP ${resp.status}` };
  }
  const data = await resp.json();
  const hit = data.hits && data.hits[0];
  if (!hit) return null;
  return {
    url: hit.webformatURL,
    alt: hit.tags || query,
    photographer: hit.user,
    photographer_url: `https://pixabay.com/users/${hit.user}-${hit.user_id}/`,
  };
}

async function main() {
  const dataPath = path.join(__dirname, "..", "packages", "db", "data", "dish_photos.json");
  const existing = JSON.parse(fs.readFileSync(dataPath, "utf-8"));

  let dishesFilled = 0;
  for (const [name, query] of Object.entries(MISSING_DISH_QUERIES)) {
    const result = await searchPixabay(query);
    if (result && !result.error) {
      existing.dishes[name] = result;
      dishesFilled++;
    } else {
      console.log("Still missing:", name, result);
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  let cuisinesFilled = 0;
  for (const [name, query] of Object.entries(MISSING_CUISINE_QUERIES)) {
    const result = await searchPixabay(query);
    if (result && !result.error) {
      existing.cuisines[name] = result;
      cuisinesFilled++;
    } else {
      console.log("Still missing cuisine:", name, result);
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  fs.writeFileSync(dataPath, JSON.stringify(existing, null, 2));

  console.log(`Dishes filled via Pixabay: ${dishesFilled} / ${Object.keys(MISSING_DISH_QUERIES).length}`);
  console.log(`Cuisines filled via Pixabay: ${cuisinesFilled} / ${Object.keys(MISSING_CUISINE_QUERIES).length}`);

  const stillMissingDishes = Object.keys(existing.dishes).filter((k) => !existing.dishes[k] || existing.dishes[k].error);
  const stillMissingCuisines = Object.keys(existing.cuisines).filter((k) => !existing.cuisines[k] || existing.cuisines[k].error);
  console.log("Total dishes with a photo now:", 46 - stillMissingDishes.length, "/ 46");
  console.log("Total cuisines with a photo now:", 8 - stillMissingCuisines.length, "/ 8");
  console.log("Saved to", dataPath);
}

main().catch((err) => {
  console.error("FAILED:", err.message);
  process.exit(1);
});
