import type { CostingState, Ingredient, Product } from "./types";

/**
 * SAMPLE DATA: starting menu for a small Malaysian halal restaurant (kedai
 * makan / mamak style). Every row is marked `demo: true` so it is never
 * mistaken for the owner's own business data.
 *
 * Ingredients linked to a market group start at the PriceCatcher national
 * median and pack size (late Nov 2026), so the Ingredients tab shows them as
 * "Using market price" (the sweetened creamer keeps its supplier price of
 * RM 4.30, above the median); the user's own prices never get overwritten by
 * later market data. Unlinked prices (house sambal, tea dust, rose syrup, tauhu,
 * tempe...) are illustrative supplier prices, NOT verified market prices.
 *
 * Recipes are per serving (batchYield 1). Selling prices and weekly sales are
 * illustrative too. Costs, gross profit and margins are never stored: every
 * page works them out from these rows with lib/costing/calc.ts. With the
 * default 65% target most dishes are healthy; a few protein-heavy ones (Nasi
 * Lemak Ayam Goreng, Sambal Udang, Nasi Kandar Ayam, Nasi Lemak Biasa) sit
 * below it, so the AI Profit Advisor and What-if Simulator have real work.
 */
const ingredients: Ingredient[] = [
  // Rice, noodles and protein
  { id: "ing-rice", name: "White rice", purchasePrice: 31.9, packSize: 10, packUnit: "kg", marketGroup: "rice" },
  { id: "ing-chicken", name: "Chicken (standard, halal)", purchasePrice: 8.8, packSize: 1, packUnit: "kg", marketGroup: "chicken" },
  { id: "ing-prawns", name: "Prawns (medium)", purchasePrice: 32.99, packSize: 1, packUnit: "kg", marketGroup: "prawns" },
  { id: "ing-eggs", name: "Eggs (Grade A)", purchasePrice: 14.5, packSize: 30, packUnit: "biji", marketGroup: "eggs" },
  { id: "ing-anchovies", name: "Anchovies (Ikan Bilis)", purchasePrice: 30.0, packSize: 1, packUnit: "kg" },
  { id: "ing-tofu", name: "Tofu (tauhu keras)", purchasePrice: 8.0, packSize: 10, packUnit: "pcs" },
  { id: "ing-tempe", name: "Tempe", purchasePrice: 2.5, packSize: 250, packUnit: "g" },
  { id: "ing-noodles", name: "Yellow noodles (mee kuning)", purchasePrice: 1.8, packSize: 450, packUnit: "g", marketGroup: "yellow_noodles" },
  { id: "ing-kueyteow", name: "Kuey teow (fresh)", purchasePrice: 2.0, packSize: 450, packUnit: "g" },
  // Santan, sambal, sauces and spices
  { id: "ing-santan", name: "Coconut milk (santan)", purchasePrice: 3.9, packSize: 200, packUnit: "ml", marketGroup: "coconut_milk" },
  { id: "ing-sambal", name: "Sambal (house-made)", purchasePrice: 16.0, packSize: 1, packUnit: "kg" },
  { id: "ing-chillipaste", name: "Chilli paste (cili boh)", purchasePrice: 12.0, packSize: 1, packUnit: "kg" },
  { id: "ing-belacan", name: "Belacan", purchasePrice: 5.5, packSize: 250, packUnit: "g" },
  { id: "ing-soy", name: "Sweet soy sauce (kicap manis)", purchasePrice: 5.2, packSize: 340, packUnit: "ml", marketGroup: "soy_sauce" },
  { id: "ing-curry", name: "Curry powder", purchasePrice: 6.3, packSize: 250, packUnit: "g", marketGroup: "curry_powder" },
  { id: "ing-oil", name: "Cooking oil", purchasePrice: 6.9, packSize: 1, packUnit: "kg", marketGroup: "cooking_oil_bottled" },
  { id: "ing-sugar", name: "White sugar", purchasePrice: 2.85, packSize: 1, packUnit: "kg", marketGroup: "sugar" },
  // Vegetables and aromatics
  { id: "ing-shallot", name: "Red onion (bawang merah)", purchasePrice: 4.59, packSize: 1, packUnit: "kg", marketGroup: "red_onion" },
  { id: "ing-garlic", name: "Garlic", purchasePrice: 8.9, packSize: 1, packUnit: "kg", marketGroup: "garlic" },
  { id: "ing-ginger", name: "Ginger", purchasePrice: 7.49, packSize: 1, packUnit: "kg", marketGroup: "ginger" },
  { id: "ing-chilli", name: "Red chilli", purchasePrice: 12.9, packSize: 1, packUnit: "kg", marketGroup: "red_chilli" },
  { id: "ing-cucumber", name: "Cucumber", purchasePrice: 4.99, packSize: 1, packUnit: "kg", marketGroup: "cucumber" },
  { id: "ing-kangkung", name: "Kangkung", purchasePrice: 6.29, packSize: 1, packUnit: "kg", marketGroup: "kangkung" },
  { id: "ing-sprouts", name: "Bean sprouts (taugeh)", purchasePrice: 4.0, packSize: 1, packUnit: "kg" },
  { id: "ing-potato", name: "Potato", purchasePrice: 2.99, packSize: 1, packUnit: "kg", marketGroup: "potato" },
  { id: "ing-peanuts", name: "Peanuts", purchasePrice: 9.0, packSize: 1, packUnit: "kg", marketGroup: "peanuts" },
  { id: "ing-pandan", name: "Pandan leaves", purchasePrice: 1.5, packSize: 100, packUnit: "g" },
  { id: "ing-lime", name: "Lime (limau kasturi)", purchasePrice: 8.0, packSize: 1, packUnit: "kg", marketGroup: "lime" },
  // Drinks
  { id: "ing-tea", name: "Tea dust (teh serbuk)", purchasePrice: 14.0, packSize: 500, packUnit: "g" },
  { id: "ing-condensed", name: "Sweetened creamer (krimer manis)", purchasePrice: 4.3, packSize: 500, packUnit: "g", marketGroup: "krimer_manis" },
  { id: "ing-evaporated", name: "Evaporated milk", purchasePrice: 3.9, packSize: 390, packUnit: "g" },
  { id: "ing-rose", name: "Rose syrup (sirap ros)", purchasePrice: 9.9, packSize: 2, packUnit: "l" },
  { id: "ing-milo", name: "Milo powder", purchasePrice: 20.4, packSize: 900, packUnit: "g", marketGroup: "milo" },
  { id: "ing-water", name: "Filtered water", purchasePrice: 1.0, packSize: 20, packUnit: "l" },
  { id: "ing-ice", name: "Ice", purchasePrice: 2.5, packSize: 3, packUnit: "kg" },
  // Packaging
  { id: "pkg-wrap", name: "Banana leaf + paper wrap", purchasePrice: 9.0, packSize: 100, packUnit: "pcs", isPackaging: true },
];

const products: Product[] = [
  // ---- Rice dishes ----------------------------------------------------------
  {
    // Wrapped (bungkus): santan rice, sambal, ikan bilis, kacang, timun, half an egg.
    id: "prd-nlbiasa", category: "rice", name: "Nasi Lemak Biasa", sellingPrice: 4.5, batchYield: 1, weeklySales: 210,
    recipe: [
      { ingredientId: "ing-rice", quantity: 120, unit: "g" },
      { ingredientId: "ing-santan", quantity: 25, unit: "ml" },
      { ingredientId: "ing-pandan", quantity: 2, unit: "g" },
      { ingredientId: "ing-sambal", quantity: 30, unit: "g" },
      { ingredientId: "ing-anchovies", quantity: 8, unit: "g" },
      { ingredientId: "ing-peanuts", quantity: 8, unit: "g" },
      { ingredientId: "ing-cucumber", quantity: 15, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 0.5, unit: "biji" },
      { ingredientId: "pkg-wrap", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "prd-nlayam", category: "rice", name: "Nasi Lemak Ayam Goreng", sellingPrice: 10.9, batchYield: 1, weeklySales: 140,
    recipe: [
      { ingredientId: "ing-rice", quantity: 150, unit: "g" },
      { ingredientId: "ing-santan", quantity: 30, unit: "ml" },
      { ingredientId: "ing-pandan", quantity: 2, unit: "g" },
      { ingredientId: "ing-chicken", quantity: 220, unit: "g" },
      { ingredientId: "ing-curry", quantity: 8, unit: "g" },
      { ingredientId: "ing-oil", quantity: 50, unit: "g" },
      { ingredientId: "ing-sambal", quantity: 40, unit: "g" },
      { ingredientId: "ing-anchovies", quantity: 10, unit: "g" },
      { ingredientId: "ing-peanuts", quantity: 10, unit: "g" },
      { ingredientId: "ing-cucumber", quantity: 20, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
    ],
  },
  {
    // Smashed fried chicken, sambal penyet, tauhu, tempe, timun.
    id: "prd-penyet", category: "rice", name: "Nasi Ayam Penyet", sellingPrice: 13.9, batchYield: 1, weeklySales: 70,
    recipe: [
      { ingredientId: "ing-rice", quantity: 150, unit: "g" },
      { ingredientId: "ing-chicken", quantity: 220, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-ginger", quantity: 5, unit: "g" },
      { ingredientId: "ing-oil", quantity: 50, unit: "g" },
      { ingredientId: "ing-chilli", quantity: 25, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 10, unit: "g" },
      { ingredientId: "ing-belacan", quantity: 3, unit: "g" },
      { ingredientId: "ing-tofu", quantity: 0.5, unit: "pcs" },
      { ingredientId: "ing-tempe", quantity: 30, unit: "g" },
      { ingredientId: "ing-cucumber", quantity: 25, unit: "g" },
    ],
  },
  {
    id: "prd-ngkampung", category: "rice", name: "Nasi Goreng Kampung", sellingPrice: 9.5, batchYield: 1, weeklySales: 90,
    recipe: [
      { ingredientId: "ing-rice", quantity: 150, unit: "g" },
      { ingredientId: "ing-anchovies", quantity: 15, unit: "g" },
      { ingredientId: "ing-kangkung", quantity: 30, unit: "g" },
      { ingredientId: "ing-chilli", quantity: 15, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 15, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-belacan", quantity: 3, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  {
    id: "prd-ngcina", category: "rice", name: "Nasi Goreng Cina", sellingPrice: 8.5, batchYield: 1, weeklySales: 60,
    recipe: [
      { ingredientId: "ing-rice", quantity: 150, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-chicken", quantity: 40, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 10, unit: "g" },
      { ingredientId: "ing-soy", quantity: 10, unit: "ml" },
      { ingredientId: "ing-cucumber", quantity: 20, unit: "g" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  {
    // Rice with ayam kari, mixed curry gravy (kuah campur), egg and vegetables.
    id: "prd-kandar", category: "rice", name: "Nasi Kandar Ayam", sellingPrice: 12.9, batchYield: 1, weeklySales: 55,
    recipe: [
      { ingredientId: "ing-rice", quantity: 180, unit: "g" },
      { ingredientId: "ing-chicken", quantity: 250, unit: "g" },
      { ingredientId: "ing-curry", quantity: 15, unit: "g" },
      { ingredientId: "ing-santan", quantity: 50, unit: "ml" },
      { ingredientId: "ing-shallot", quantity: 20, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-ginger", quantity: 5, unit: "g" },
      { ingredientId: "ing-potato", quantity: 40, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-cucumber", quantity: 20, unit: "g" },
      { ingredientId: "ing-oil", quantity: 30, unit: "g" },
    ],
  },
  // ---- Noodles --------------------------------------------------------------
  {
    id: "prd-meegoreng", category: "noodles", name: "Mee Goreng Mamak", sellingPrice: 8.5, batchYield: 1, weeklySales: 85,
    recipe: [
      { ingredientId: "ing-noodles", quantity: 200, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-tofu", quantity: 0.5, unit: "pcs" },
      { ingredientId: "ing-potato", quantity: 40, unit: "g" },
      { ingredientId: "ing-sprouts", quantity: 40, unit: "g" },
      { ingredientId: "ing-chillipaste", quantity: 25, unit: "g" },
      { ingredientId: "ing-soy", quantity: 15, unit: "ml" },
      { ingredientId: "ing-shallot", quantity: 10, unit: "g" },
      { ingredientId: "ing-lime", quantity: 10, unit: "g" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  {
    // Sweet-spicy potato gravy over noodles, with egg, tauhu and taugeh.
    id: "prd-meerebus", category: "noodles", name: "Mee Rebus", sellingPrice: 8.0, batchYield: 1, weeklySales: 40,
    recipe: [
      { ingredientId: "ing-noodles", quantity: 180, unit: "g" },
      { ingredientId: "ing-potato", quantity: 80, unit: "g" },
      { ingredientId: "ing-chillipaste", quantity: 20, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 15, unit: "g" },
      { ingredientId: "ing-curry", quantity: 5, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 10, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 0.5, unit: "biji" },
      { ingredientId: "ing-tofu", quantity: 0.5, unit: "pcs" },
      { ingredientId: "ing-sprouts", quantity: 30, unit: "g" },
      { ingredientId: "ing-lime", quantity: 10, unit: "g" },
      { ingredientId: "ing-oil", quantity: 10, unit: "g" },
    ],
  },
  {
    id: "prd-kueyteow", category: "noodles", name: "Kuey Teow Goreng", sellingPrice: 9.5, batchYield: 1, weeklySales: 50,
    recipe: [
      { ingredientId: "ing-kueyteow", quantity: 220, unit: "g" },
      { ingredientId: "ing-prawns", quantity: 30, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-sprouts", quantity: 40, unit: "g" },
      { ingredientId: "ing-chillipaste", quantity: 20, unit: "g" },
      { ingredientId: "ing-soy", quantity: 15, unit: "ml" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  // ---- Lauk and sides -------------------------------------------------------
  {
    // One piece (about 180 g) marinated in spices and deep-fried.
    id: "prd-ayamberempah", category: "sides", name: "Ayam Goreng Berempah", sellingPrice: 6.5, batchYield: 1, weeklySales: 120,
    recipe: [
      { ingredientId: "ing-chicken", quantity: 180, unit: "g" },
      { ingredientId: "ing-curry", quantity: 8, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 10, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 5, unit: "g" },
      { ingredientId: "ing-ginger", quantity: 5, unit: "g" },
      { ingredientId: "ing-oil", quantity: 45, unit: "g" },
    ],
  },
  {
    id: "prd-sambaludang", category: "sides", name: "Sambal Udang", sellingPrice: 12.0, batchYield: 1, weeklySales: 35,
    recipe: [
      { ingredientId: "ing-prawns", quantity: 120, unit: "g" },
      { ingredientId: "ing-sambal", quantity: 60, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 20, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 5, unit: "g" },
      { ingredientId: "ing-lime", quantity: 5, unit: "g" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  {
    id: "prd-telurdadar", category: "sides", name: "Telur Dadar", sellingPrice: 3.5, batchYield: 1, weeklySales: 110,
    recipe: [
      { ingredientId: "ing-eggs", quantity: 2, unit: "biji" },
      { ingredientId: "ing-shallot", quantity: 10, unit: "g" },
      { ingredientId: "ing-chilli", quantity: 5, unit: "g" },
      { ingredientId: "ing-oil", quantity: 10, unit: "g" },
    ],
  },
  {
    id: "prd-kangkung", category: "sides", name: "Sayur Kangkung Belacan", sellingPrice: 7.0, batchYield: 1, weeklySales: 45,
    recipe: [
      { ingredientId: "ing-kangkung", quantity: 200, unit: "g" },
      { ingredientId: "ing-belacan", quantity: 8, unit: "g" },
      { ingredientId: "ing-chilli", quantity: 15, unit: "g" },
      { ingredientId: "ing-garlic", quantity: 8, unit: "g" },
      { ingredientId: "ing-shallot", quantity: 15, unit: "g" },
      { ingredientId: "ing-oil", quantity: 15, unit: "g" },
    ],
  },
  {
    id: "prd-tempe", category: "sides", name: "Tempe Goreng", sellingPrice: 3.0, batchYield: 1, weeklySales: 60,
    recipe: [
      { ingredientId: "ing-tempe", quantity: 80, unit: "g" },
      { ingredientId: "ing-curry", quantity: 2, unit: "g" },
      { ingredientId: "ing-oil", quantity: 20, unit: "g" },
    ],
  },
  // ---- Drinks ---------------------------------------------------------------
  {
    id: "prd-tehtarik", category: "drinks", name: "Teh Tarik", sellingPrice: 2.8, batchYield: 1, weeklySales: 380,
    recipe: [
      { ingredientId: "ing-tea", quantity: 8, unit: "g" },
      { ingredientId: "ing-condensed", quantity: 30, unit: "g" },
      { ingredientId: "ing-evaporated", quantity: 20, unit: "g" },
      { ingredientId: "ing-water", quantity: 250, unit: "ml" },
    ],
  },
  {
    id: "prd-bandung", category: "drinks", name: "Sirap Bandung", sellingPrice: 3.0, batchYield: 1, weeklySales: 150,
    recipe: [
      { ingredientId: "ing-rose", quantity: 35, unit: "ml" },
      { ingredientId: "ing-evaporated", quantity: 40, unit: "g" },
      { ingredientId: "ing-condensed", quantity: 10, unit: "g" },
      { ingredientId: "ing-water", quantity: 200, unit: "ml" },
      { ingredientId: "ing-ice", quantity: 150, unit: "g" },
    ],
  },
  {
    id: "prd-miloais", category: "drinks", name: "Milo Ais", sellingPrice: 4.5, batchYield: 1, weeklySales: 160,
    recipe: [
      { ingredientId: "ing-milo", quantity: 30, unit: "g" },
      { ingredientId: "ing-condensed", quantity: 20, unit: "g" },
      { ingredientId: "ing-evaporated", quantity: 15, unit: "g" },
      { ingredientId: "ing-water", quantity: 200, unit: "ml" },
      { ingredientId: "ing-ice", quantity: 150, unit: "g" },
    ],
  },
  {
    id: "prd-limauais", category: "drinks", name: "Limau Ais", sellingPrice: 2.8, batchYield: 1, weeklySales: 140,
    recipe: [
      { ingredientId: "ing-lime", quantity: 40, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 25, unit: "g" },
      { ingredientId: "ing-water", quantity: 250, unit: "ml" },
      { ingredientId: "ing-ice", quantity: 150, unit: "g" },
    ],
  },
];

/** The restaurant sample as first released, before the yellow noodles and the
 *  sweetened creamer were linked to market prices. lib/costing/store.ts uses it
 *  to recognise saved data that is still that sample, untouched. */
export function firstRestaurantSample(): CostingState {
  const s = demoState();
  return {
    ...s,
    ingredients: s.ingredients.map((i) => {
      if (i.id !== "ing-noodles" && i.id !== "ing-condensed") return i;
      const before = { ...i, name: i.id === "ing-condensed" ? "Condensed milk" : i.name };
      delete before.marketGroup;
      return before;
    }),
  };
}

export function demoState(): CostingState {
  return {
    version: 1,
    ingredients: ingredients.map((i) => ({ ...i, demo: true })),
    products: products.map((p) => ({ ...p, demo: true, recipe: p.recipe.map((l) => ({ ...l })) })),
  };
}

/**
 * SAMPLE DATA: a franchise outlet of a halal ayam penyet / nasi lemak chain.
 * HQ supply prices are made up for the example: marinated chicken is well
 * above the PriceCatcher median (about +19%), rice, eggs and santan a little
 * above it. HQ recommended prices are recommendations only. The six products
 * cover every "Can I raise my price?" result: no change, room to raise, raise
 * carefully, and talk to HQ about supply costs first. Tempe Penyet is priced
 * above HQ's recommendation.
 */
const franchiseIngredients: Ingredient[] = [
  { id: "fr-chicken", name: "Marinated chicken (HQ)", purchasePrice: 8.8, hqSupplyPrice: 10.5, packSize: 1, packUnit: "kg", marketGroup: "chicken" },
  { id: "fr-rice", name: "White rice", purchasePrice: 31.9, hqSupplyPrice: 33.5, packSize: 10, packUnit: "kg", marketGroup: "rice" },
  { id: "fr-eggs", name: "Eggs (Grade A)", purchasePrice: 14.5, hqSupplyPrice: 15.9, packSize: 30, packUnit: "biji", marketGroup: "eggs" },
  { id: "fr-santan", name: "Coconut milk (santan)", purchasePrice: 3.9, hqSupplyPrice: 4.2, packSize: 200, packUnit: "ml", marketGroup: "coconut_milk" },
  { id: "fr-sambal", name: "Sambal penyet (HQ)", purchasePrice: 16.0, hqSupplyPrice: 22.0, packSize: 1, packUnit: "kg" },
  { id: "fr-tea", name: "Teh tarik premix (HQ)", purchasePrice: 18.0, hqSupplyPrice: 18.0, packSize: 1, packUnit: "kg" },
  // Bought locally (no HQ price): the outlet pays its own purchase price.
  { id: "fr-oil", name: "Cooking oil", purchasePrice: 6.9, packSize: 1, packUnit: "kg", marketGroup: "cooking_oil_bottled" },
  { id: "fr-tempe", name: "Tempe", purchasePrice: 2.5, packSize: 250, packUnit: "g" },
  { id: "fr-tofu", name: "Tofu (tauhu keras)", purchasePrice: 8.0, packSize: 10, packUnit: "pcs" },
  { id: "fr-cucumber", name: "Cucumber", purchasePrice: 4.99, packSize: 1, packUnit: "kg", marketGroup: "cucumber" },
  { id: "fr-anchovies", name: "Anchovies (Ikan Bilis)", purchasePrice: 30.0, packSize: 1, packUnit: "kg" },
  { id: "fr-peanuts", name: "Peanuts", purchasePrice: 9.0, packSize: 1, packUnit: "kg", marketGroup: "peanuts" },
  // Packaging
  { id: "fr-box", name: "Takeaway box", purchasePrice: 30.0, hqSupplyPrice: 35.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "fr-cup", name: "Drink cup + lid", purchasePrice: 22.0, hqSupplyPrice: 25.0, packSize: 50, packUnit: "pcs", isPackaging: true },
];

const franchiseProducts: Product[] = [
  {
    id: "fr-p-penyet", category: "rice", name: "Nasi Ayam Penyet", sellingPrice: 14.9, hqRecommendedPrice: 14.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-rice", quantity: 150, unit: "g" },
      { ingredientId: "fr-chicken", quantity: 200, unit: "g" },
      { ingredientId: "fr-oil", quantity: 40, unit: "g" },
      { ingredientId: "fr-sambal", quantity: 40, unit: "g" },
      { ingredientId: "fr-tofu", quantity: 0.5, unit: "pcs" },
      { ingredientId: "fr-tempe", quantity: 30, unit: "g" },
      { ingredientId: "fr-cucumber", quantity: 25, unit: "g" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-nlayam", category: "rice", name: "Nasi Lemak Ayam Goreng", sellingPrice: 12.9, hqRecommendedPrice: 14.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-rice", quantity: 150, unit: "g" },
      { ingredientId: "fr-santan", quantity: 30, unit: "ml" },
      { ingredientId: "fr-chicken", quantity: 160, unit: "g" },
      { ingredientId: "fr-oil", quantity: 30, unit: "g" },
      { ingredientId: "fr-sambal", quantity: 30, unit: "g" },
      { ingredientId: "fr-anchovies", quantity: 10, unit: "g" },
      { ingredientId: "fr-peanuts", quantity: 10, unit: "g" },
      { ingredientId: "fr-cucumber", quantity: 20, unit: "g" },
      { ingredientId: "fr-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-nlbiasa", category: "rice", name: "Nasi Lemak Biasa", sellingPrice: 4.9, hqRecommendedPrice: 4.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-rice", quantity: 120, unit: "g" },
      { ingredientId: "fr-santan", quantity: 30, unit: "ml" },
      { ingredientId: "fr-sambal", quantity: 30, unit: "g" },
      { ingredientId: "fr-anchovies", quantity: 8, unit: "g" },
      { ingredientId: "fr-peanuts", quantity: 8, unit: "g" },
      { ingredientId: "fr-cucumber", quantity: 15, unit: "g" },
      { ingredientId: "fr-eggs", quantity: 1, unit: "biji" },
    ],
  },
  {
    id: "fr-p-ayam", category: "sides", name: "Ayam Penyet (ala carte)", sellingPrice: 9.9, hqRecommendedPrice: 9.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-chicken", quantity: 250, unit: "g" },
      { ingredientId: "fr-oil", quantity: 45, unit: "g" },
      { ingredientId: "fr-sambal", quantity: 30, unit: "g" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-tempe", category: "sides", name: "Tempe Penyet", sellingPrice: 4.5, hqRecommendedPrice: 3.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-tempe", quantity: 60, unit: "g" },
      { ingredientId: "fr-tofu", quantity: 0.5, unit: "pcs" },
      { ingredientId: "fr-sambal", quantity: 20, unit: "g" },
      { ingredientId: "fr-oil", quantity: 15, unit: "g" },
    ],
  },
  {
    id: "fr-p-tehtarik", category: "drinks", name: "Teh Tarik", sellingPrice: 3.5, hqRecommendedPrice: 3.5, batchYield: 1,
    recipe: [
      { ingredientId: "fr-tea", quantity: 40, unit: "g" },
      { ingredientId: "fr-cup", quantity: 1, unit: "pcs" },
    ],
  },
];

/** Sample franchise outlet (halal ayam penyet / nasi lemak chain), business type set. */
export function franchiseDemoState(): CostingState {
  return {
    version: 1,
    businessType: "franchise",
    ingredients: franchiseIngredients.map((i) => ({ ...i, demo: true })),
    products: franchiseProducts.map((p) => ({ ...p, demo: true, recipe: p.recipe.map((l) => ({ ...l })) })),
  };
}
