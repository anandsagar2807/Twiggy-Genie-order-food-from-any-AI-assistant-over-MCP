/**
 * Real dish/cuisine photography, sourced from Unsplash (free to use under the Unsplash
 * License) and baked in at build time rather than called live — the app never depends on
 * a live Unsplash request or its rate limit at demo/grading time.
 *
 * This file is generated from packages/db/data/dish_photos.json by
 * scripts/fetch-dish-photos.js / scripts/retry-dish-photos.js — do not hand-edit entries;
 * re-run those scripts and regenerate this file instead. A dish/cuisine not yet covered
 * here simply falls back to the existing colored-initial badge treatment (see
 * ExploreDrawer.tsx's ExploreRestaurantRow / ExploreDishRow) — never a broken image.
 */

export interface DishPhoto {
  url: string;
  alt: string;
}

export const DISH_PHOTOS: Record<string, DishPhoto> = {
  // User-provided real photo (apps/web/public/hyderabadi-chicken-biryani.jpg), not an
  // Unsplash fetch \u2014 Unsplash's search returned no result for this exact dish name, and
  // the user asked for this specific photo to be used as the first/representative
  // Hyderabadi Chicken Biryani image.
  "Hyderabadi Chicken Biryani": { url: "/hyderabadi-chicken-biryani.jpg", alt: "Hyderabadi Chicken Biryani" },
  // The remaining 19 dish names Unsplash's search had no results for, filled via Pixabay
  // (CC0, no attribution required) so all 46 dish names now have a real photo.
  "Aloo Paratha": { url: "https://pixabay.com/get/g1c1f46719fa9ba9e32f495ba2cba5dd74de9bffc6a4dd90f96f9c01e49d0bb2de6251afa81fdd40611dc00ac095e37ca34d82956a062a1eb92fee4eb5ef6ce4b_640.jpg", alt: "Aloo Paratha" },
  "Chettinad Chicken": { url: "https://pixabay.com/get/g22f8803924682ea91bddd727002576c2c8f6891e42cbc6edcdc5b780bd9dbe7d400924d7fe730db271715752c7a65f0bcb8f0a1cb6fd335ff5c746f889e8099d_640.jpg", alt: "Chettinad Chicken" },
  "Chicken Kathi Roll": { url: "https://pixabay.com/get/g1bb32762b8edd847765b0da0b2fb8c1dba54db0428d1411dbebad0bb0fc20a3f4495e6485107d4c05591578965c7744ad927d81bfd3db038e66922c952be47b7_640.jpg", alt: "Chicken Kathi Roll" },
  "Chocolate Brownie": { url: "https://pixabay.com/get/g39fece875fc804f208b9badd8b65884bda44459a557b7ca7fa486f9ab166dd1687e3656220053974eefab950d0c2b40b_640.jpg", alt: "Chocolate Brownie" },
  "Chole Bhature": { url: "https://pixabay.com/get/g5d2cb89d458e43b43cebac0f67f3479f0520e3eabccdabb315151e8ff516c86d21427bf655722f2b5272978f82d67681c8645d7698cf1033b4b1ce09c81a0acf_640.jpg", alt: "Chole Bhature" },
  "Dabeli": { url: "https://pixabay.com/get/gf3b1ae7599d9b2c7aca2ebe6cf6e8ae170e41cd267b4ab68091c04f6c69ae25604eda0b75d0ea8f4f04e8f462c40e3674178ee774655bc12b129fb495ecaeb7c_640.jpg", alt: "Dabeli" },
  "Fruit Custard": { url: "https://pixabay.com/get/g77d62f6105d630231c1544581afc7beb2731b787a8d5b2f5fed39eef05a4604c9839b50219c969f9255459899430274a05c54dee13a6ebb58781f1f64c22974a_640.jpg", alt: "Fruit Custard" },
  "Kadai Paneer": { url: "https://pixabay.com/get/gca5bb633c1dfacc86ea78b533eb0a147e9067ffa8d746983ce7b9ab8f85b093ef52f7023010a96c37d5945e4472396c7c22a6bb25650d0fed73ca071bcb5ab4e_640.jpg", alt: "Kadai Paneer" },
  "Kung Pao Chicken": { url: "https://pixabay.com/get/g2f47e76cca94dda8a1af6adc99ffdc9b26d498ffbf74571ffaa330745e04bfd3fd92db624ab9e6c4ce53e433d866ddaa333ac806de486ec14799e319eaaf0954_640.jpg", alt: "Kung Pao Chicken" },
  "Medu Vada": { url: "https://pixabay.com/get/g96f66d17a280075489e04b70fea8229f660defb71bbc540d85bce55ce4605a1020a6a5fb6dd0bf41c904536aeca4a2694b64240518c245a0e86145a03340ea43_640.jpg", alt: "Medu Vada" },
  "Paneer Tikka Salad": { url: "https://pixabay.com/get/gf85d77bdf588297a40d5dbe95404b044609d6ffdfcaf758a604ee9a79fb238905282f9b14a8b5c7cd26dc3ae90bf3079cf4bd3963b65093d6b41f56cd8155d6e_640.jpg", alt: "Paneer Tikka Salad" },
  "Pani Puri": { url: "https://pixabay.com/get/g108d82c0b4712374f166daabf543e7f8911703c62d70e2b9cfb00e93287b9389dbee775a7f553808785307cafd8e5780_640.jpg", alt: "Pani Puri" },
  "Peanut Chikki": { url: "https://pixabay.com/get/gb401a06de1cf9c3275b92b0f3dfa0cb244d372b2c893bdcc5d0e1fd0a9d9cf9e5e1aebf3d22b0c49e4fe6886524d68724d1bd764201b93e7c77dcd6ba12a1494_640.jpg", alt: "Peanut Chikki" },
  "Rasmalai": { url: "https://pixabay.com/get/g62e52ee53c21bac382b89a1bd77e042d9db79151930d052755278ee4ec1f45835d4808b086f08bba492600275b997ae00c540613170844919796ede8e95c965b_640.jpg", alt: "Rasmalai" },
  "Rogan Josh": { url: "https://pixabay.com/get/gba27b17f6c326f6cc080af1a81dab50366b4a7e315dd9b48b657dd72ccfb68c46360eb4cee4047ad7486b471a2965758b61a73e07e5db354bd516c68adbc614a_640.jpg", alt: "Rogan Josh" },
  "Schezwan Fried Rice": { url: "https://pixabay.com/get/gc0eb4867883b095ad6564ad7e6a3bacd9583d62395f19d96e361675c164e0b14ba24d48bbd9c263a4f0266b745783c9e5a224453f1c1343dccdc2e3038db3447_640.jpg", alt: "Schezwan Fried Rice" },
  "Vada Pav": { url: "https://pixabay.com/get/g3cc60ec1b0a38d4770d5b3a0084090852fd0c77ee909029b9cba37b985691e571d4c6fa9e7dd5def1b852e8073cdfa59a0b6d4a908db5f6fdf454868332a1df3_640.jpg", alt: "Vada Pav" },
  "Veg Hakka Noodles": { url: "https://pixabay.com/get/gcc1e33adfef01a45019ba21d0caba23cedccc2cf243593224f8460f9eb8626921e18132bea2b0f3c0741702b1b0c05ee513407eb01e7d6b16e27e259f2cf843f_640.jpg", alt: "Veg Hakka Noodles" },
  "Veg Thali (Coastal)": { url: "https://pixabay.com/get/g7f9ae7ff4ef683bd742b9d959d93f5cb5787662ed857805cb12270f4af3aea7e7a9265a939a80751af889c7f2668ff6e_640.jpg", alt: "Veg Thali (Coastal)" },
  "Bhel Puri": { url: "https://images.unsplash.com/photo-1717587052948-fb9825de50f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Bhel Puri" },
  "Butter Chicken": { url: "https://images.unsplash.com/photo-1728910107534-e04e261768ae?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Butter Chicken" },
  "Chilli Paneer": { url: "https://images.unsplash.com/photo-1728910107534-e04e261768ae?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Chilli Paneer" },
  "Crab Masala": { url: "https://images.unsplash.com/photo-1631292784640-2b24be784d5d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Crab Masala" },
  "Dal Makhani": { url: "https://images.unsplash.com/photo-1736680056444-02b10f16a245?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Dal Makhani" },
  "Egg Biryani": { url: "https://images.unsplash.com/photo-1681546898018-961e2a05c6fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Egg Biryani" },
  "Egg Fried Rice": { url: "https://images.unsplash.com/photo-1795791052041-8e4087607ac6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Egg Fried Rice" },
  "Fish Fry": { url: "https://images.unsplash.com/photo-1786222084052-fb6f27bfb135?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Fish Fry" },
  "Grilled Chicken Bowl": { url: "https://images.unsplash.com/photo-1728910107534-e04e261768ae?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Grilled Chicken Bowl" },
  "Gulab Jamun": { url: "https://images.unsplash.com/photo-1778448806228-36ce0660a8ef?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Gulab Jamun" },
  "Idli Sambar": { url: "https://images.unsplash.com/photo-1632104667384-06f58cb7ad44?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Idli Sambar" },
  "Jeera Rice": { url: "https://images.unsplash.com/photo-1723879683042-8e72c359ec2e?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Jeera Rice" },
  "Lemon Rice": { url: "https://images.unsplash.com/photo-1733415316395-43859f2ba0f6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Lemon Rice" },
  "Masala Dosa": { url: "https://images.unsplash.com/photo-1606888476625-ddf0393a172d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Masala Dosa" },
  "Millet Khichdi": { url: "https://images.unsplash.com/photo-1728910758653-7e990e489cac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Millet Khichdi" },
  "Mutton Biryani": { url: "https://images.unsplash.com/photo-1681546898018-961e2a05c6fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Mutton Biryani" },
  "Mysore Masala Dosa": { url: "https://images.unsplash.com/photo-1606888476625-ddf0393a172d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Mysore Masala Dosa" },
  "Paneer Biryani": { url: "https://images.unsplash.com/photo-1736680056325-ba2ade6250a3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Paneer Biryani" },
  "Paneer Butter Masala": { url: "https://images.unsplash.com/photo-1708782341807-ed35fc16b4ea?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Paneer Butter Masala" },
  "Pav Bhaji": { url: "https://images.unsplash.com/photo-1714298927751-8490e19750e3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Pav Bhaji" },
  "Prawn Curry": { url: "https://images.unsplash.com/photo-1786222084052-fb6f27bfb135?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Prawn Curry" },
  "Quinoa Salad": { url: "https://images.unsplash.com/photo-1728910758653-7e990e489cac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Quinoa Salad" },
  "Rava Upma": { url: "https://images.unsplash.com/photo-1632104667384-06f58cb7ad44?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Rava Upma" },
  "Sprouts Chaat": { url: "https://images.unsplash.com/photo-1643892548578-d0a056dd2ee5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Sprouts Chaat" },
  "Veg Dum Biryani": { url: "https://images.unsplash.com/photo-1728910758653-7e990e489cac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Veg Dum Biryani" },
  "Veg Manchurian": { url: "https://images.unsplash.com/photo-1696950168808-0ccf6ae6882d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Veg Manchurian" },
};

export const CUISINE_PHOTOS: Record<string, DishPhoto> = {
  Biryani: { url: "https://images.unsplash.com/photo-1736680056325-ba2ade6250a3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Biryani" },
  Chinese: { url: "https://images.unsplash.com/photo-1728910156510-77488f19b152?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Chinese" },
  Desserts: { url: "https://images.unsplash.com/photo-1728910156510-77488f19b152?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Desserts" },
  Healthy: { url: "https://images.unsplash.com/photo-1728910156510-77488f19b152?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=400", alt: "Healthy" },
  // Filled via Pixabay \u2014 Unsplash's demo-tier rate limit was exhausted before these 4
  // could be fetched in the original pass.
  "North Indian": { url: "https://pixabay.com/get/gd8f67b97e6d59d906c2e64d94eee693407b0ceeb6e9b86c75002f8de4ecf4444ae9bb26c36d9aa66cc5eb957caa373ba89f8d8c6636e529238786834a65463e5_640.jpg", alt: "North Indian" },
  Seafood: { url: "https://pixabay.com/get/gc5e095ff1c730b9535a834b680a919e3c0444e0348ceb32a086378f3ca1f5490a595faa0593fe64e0a3e8b963ad7864e7447864e6fd49b186f5321f0f18254eb_640.jpg", alt: "Seafood" },
  "South Indian": { url: "https://pixabay.com/get/g31d98df740b50e41cd8455a419f2e9e867cd195672b2b40f86e9efd66b183bc8fef605c7689506b4dc22e0106ecf957ab37e7c3960c6c7faa598d978f867cccc_640.jpg", alt: "South Indian" },
  "Street Food": { url: "https://pixabay.com/get/g1eb033617b9019a0318b589f8d2f4b777595ac0699f9c4e982ea4e6a0d5fc403a85d3e1f09a72858c1f43d0092480cc1e9193c691307d16db7001482b0546003_640.jpg", alt: "Street Food" },
};

/** The onboarding/signup page's hero image \u2014 the user's own supplied Hyderabadi Chicken
 * Biryani photo (Hyderabad's signature dish, now the default city), not a generic
 * Unsplash stock photo. */
export const SIGNUP_HERO_PHOTO = DISH_PHOTOS["Hyderabadi Chicken Biryani"];

/** Strips the size-variant suffix dishes.json adds ("(Combo)", "(Large)", "(Regular)",
 * "(Special)") so e.g. "Butter Chicken (Large)" matches the same photo as "Butter Chicken". */
function baseDishName(name: string): string {
  return name.replace(/\s*\((Combo|Large|Regular|Special)\)\s*$/i, "").trim();
}

/** Looks up a real photo for a dish name. Returns undefined (never a broken URL) when this
 * dish hasn't been fetched yet — callers should fall back to the existing icon/initial
 * treatment in that case, exactly as ExploreDrawer.tsx already does. */
export function getDishPhoto(dishName: string): DishPhoto | undefined {
  return DISH_PHOTOS[baseDishName(dishName)];
}

export function getCuisinePhoto(cuisine: string): DishPhoto | undefined {
  return CUISINE_PHOTOS[cuisine];
}
