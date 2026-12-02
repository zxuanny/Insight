import type { CostingState, Ingredient, Product } from "./types";

/**
 * Starting menu for a small Malaysian bakery-café.
 *
 * Ingredients linked to a market group start at the PriceCatcher national
 * median and pack size (24 Nov 2026), so the Ingredients tab shows them as
 * "Using market price"; the user's own prices never get overwritten by later
 * market data. Unlinked prices are typical supplier/retail prices.
 *
 * Portions are per batch and give realistic costs per item, e.g. kaya toast
 * ~RM 1.15, egg tart ~RM 0.90, cheese bun ~RM 1.30. With the default 65%
 * target, five products are healthy and two (Kaya Toast, Cheese Bun) sit a
 * little below it (~59-61%).
 */
const ingredients: Ingredient[] = [
  { id: "ing-flour", name: "Wheat flour", purchasePrice: 3.4, packSize: 1, packUnit: "kg", marketGroup: "flour" },
  { id: "ing-sugar", name: "White sugar", purchasePrice: 2.85, packSize: 1, packUnit: "kg", marketGroup: "sugar" },
  { id: "ing-butter", name: "Butter (salted)", purchasePrice: 15.6, packSize: 227, packUnit: "g", marketGroup: "butter" },
  { id: "ing-margarine", name: "Margarine", purchasePrice: 9.9, packSize: 480, packUnit: "g", marketGroup: "margarine" },
  { id: "ing-eggs", name: "Eggs (Grade A)", purchasePrice: 14.8, packSize: 30, packUnit: "biji", marketGroup: "eggs" },
  { id: "ing-chicken", name: "Chicken (standard)", purchasePrice: 8.49, packSize: 1, packUnit: "kg", marketGroup: "chicken" },
  { id: "ing-cheese", name: "Cheese slices", purchasePrice: 12.6, packSize: 250, packUnit: "g", marketGroup: "cheese" },
  { id: "ing-krimer", name: "Krimer manis", purchasePrice: 3.6, packSize: 500, packUnit: "g", marketGroup: "krimer_manis" },
  { id: "ing-bp", name: "Baking powder", purchasePrice: 6.6, packSize: 113, packUnit: "g", marketGroup: "baking_powder" },
  { id: "ing-oil", name: "Cooking oil", purchasePrice: 6.9, packSize: 1, packUnit: "kg", marketGroup: "cooking_oil_bottled" },
  { id: "ing-milk", name: "Fresh milk", purchasePrice: 8.5, packSize: 1, packUnit: "l", marketGroup: "fresh_milk" },
  { id: "ing-yeast", name: "Instant yeast", purchasePrice: 11.0, packSize: 500, packUnit: "g" },
  { id: "ing-cocoa", name: "Cocoa powder", purchasePrice: 12.0, packSize: 500, packUnit: "g" },
  { id: "ing-chocchips", name: "Chocolate chips", purchasePrice: 22.0, packSize: 1, packUnit: "kg" },
  { id: "ing-bread", name: "White bread loaf", purchasePrice: 4.8, packSize: 600, packUnit: "g" },
  { id: "ing-kaya", name: "Kaya", purchasePrice: 8.5, packSize: 480, packUnit: "g" },
  { id: "ing-curry", name: "Curry powder", purchasePrice: 5.0, packSize: 250, packUnit: "g" },
  { id: "ing-onion", name: "Onion", purchasePrice: 5.0, packSize: 1, packUnit: "kg" },
  { id: "ing-tea", name: "Tea dust", purchasePrice: 14.0, packSize: 500, packUnit: "g" },
  // Packaging
  { id: "pkg-bag", name: "Paper bag", purchasePrice: 10.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-box", name: "Pastry box (6 pcs)", purchasePrice: 45.0, packSize: 50, packUnit: "pcs", isPackaging: true },
  { id: "pkg-foil", name: "Egg tart foil cup", purchasePrice: 15.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-muffin", name: "Muffin paper cup", purchasePrice: 8.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-cup", name: "Takeaway cup + lid", purchasePrice: 20.0, packSize: 50, packUnit: "pcs", isPackaging: true },
];

const products: Product[] = [
  {
    id: "prd-croissant", category: "bakery", name: "Butter Croissant", sellingPrice: 6.5, batchYield: 12,
    recipe: [
      { ingredientId: "ing-flour", quantity: 500, unit: "g" },
      { ingredientId: "ing-butter", quantity: 300, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 55, unit: "g" },
      { ingredientId: "ing-yeast", quantity: 10, unit: "g" },
      { ingredientId: "ing-milk", quantity: 150, unit: "ml" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "pkg-bag", quantity: 12, unit: "pcs" },
    ],
  },
  {
    // Shortcrust with margarine, as many kopitiam-style egg tarts are made.
    id: "prd-eggtart", category: "bakery", name: "Egg Tart", sellingPrice: 3.0, batchYield: 12,
    recipe: [
      { ingredientId: "ing-flour", quantity: 200, unit: "g" },
      { ingredientId: "ing-margarine", quantity: 120, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 90, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 5, unit: "biji" },
      { ingredientId: "ing-milk", quantity: 150, unit: "ml" },
      { ingredientId: "pkg-foil", quantity: 12, unit: "pcs" },
      { ingredientId: "pkg-box", quantity: 2, unit: "pcs" },
    ],
  },
  {
    id: "prd-muffin", category: "bakery", name: "Chocolate Muffin", sellingPrice: 4.5, batchYield: 12,
    recipe: [
      { ingredientId: "ing-flour", quantity: 250, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 150, unit: "g" },
      { ingredientId: "ing-cocoa", quantity: 40, unit: "g" },
      { ingredientId: "ing-chocchips", quantity: 100, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 2, unit: "biji" },
      { ingredientId: "ing-oil", quantity: 110, unit: "g" },
      { ingredientId: "ing-milk", quantity: 240, unit: "ml" },
      { ingredientId: "ing-bp", quantity: 10, unit: "g" },
      { ingredientId: "pkg-muffin", quantity: 12, unit: "pcs" },
      { ingredientId: "pkg-bag", quantity: 12, unit: "pcs" },
    ],
  },
  {
    // Two slices, a thin spread of kaya and a slab of butter.
    id: "prd-kayatoast", category: "sides", name: "Kaya Toast", sellingPrice: 3.0, batchYield: 1,
    recipe: [
      { ingredientId: "ing-bread", quantity: 50, unit: "g" },
      { ingredientId: "ing-kaya", quantity: 18, unit: "g" },
      { ingredientId: "ing-butter", quantity: 5, unit: "g" },
      { ingredientId: "pkg-bag", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "prd-chickenpuff", category: "sides", name: "Chicken Puff", sellingPrice: 3.5, batchYield: 10,
    recipe: [
      { ingredientId: "ing-flour", quantity: 250, unit: "g" },
      { ingredientId: "ing-margarine", quantity: 180, unit: "g" },
      { ingredientId: "ing-chicken", quantity: 300, unit: "g" },
      { ingredientId: "ing-onion", quantity: 100, unit: "g" },
      { ingredientId: "ing-curry", quantity: 15, unit: "g" },
      { ingredientId: "ing-oil", quantity: 30, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "pkg-bag", quantity: 10, unit: "pcs" },
    ],
  },
  {
    // Half a cheese slice (12.5 g) per bun.
    id: "prd-cheesebun", category: "bakery", name: "Cheese Bun", sellingPrice: 3.2, batchYield: 10,
    recipe: [
      { ingredientId: "ing-flour", quantity: 400, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 50, unit: "g" },
      { ingredientId: "ing-yeast", quantity: 6, unit: "g" },
      { ingredientId: "ing-butter", quantity: 30, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-milk", quantity: 200, unit: "ml" },
      { ingredientId: "ing-cheese", quantity: 125, unit: "g" },
      { ingredientId: "pkg-bag", quantity: 10, unit: "pcs" },
    ],
  },
  {
    id: "prd-tehtarik", category: "drinks", name: "Teh Tarik", sellingPrice: 3.2, batchYield: 1,
    recipe: [
      { ingredientId: "ing-tea", quantity: 8, unit: "g" },
      { ingredientId: "ing-krimer", quantity: 45, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 5, unit: "g" },
      { ingredientId: "pkg-cup", quantity: 1, unit: "pcs" },
    ],
  },
];

export function demoState(): CostingState {
  return {
    version: 1,
    ingredients: ingredients.map((i) => ({ ...i, demo: true })),
    products: products.map((p) => ({ ...p, demo: true, recipe: p.recipe.map((l) => ({ ...l })) })),
  };
}

/**
 * Starting menu for a franchise sandwich-and-coffee kiosk. HQ supply prices
 * are made up for the example: most are a little above the PriceCatcher
 * median (butter about +12%, fresh milk +8%), cheese slightly below. HQ
 * recommended prices are recommendations only. The six products cover every
 * "Can I raise my price?" result: no change, room to raise, raise carefully,
 * and talk to HQ about supply costs first. Egg Mayo Sandwich is priced above
 * HQ's recommendation.
 */
const franchiseIngredients: Ingredient[] = [
  { id: "fr-bread", name: "Sandwich bread", purchasePrice: 6.5, hqSupplyPrice: 7.2, packSize: 600, packUnit: "g" },
  { id: "fr-butter", name: "Butter (salted)", purchasePrice: 15.6, hqSupplyPrice: 17.5, packSize: 227, packUnit: "g", marketGroup: "butter" },
  { id: "fr-eggs", name: "Eggs (Grade A)", purchasePrice: 14.6, hqSupplyPrice: 15.9, packSize: 30, packUnit: "biji", marketGroup: "eggs" },
  { id: "fr-chicken", name: "Chicken (standard)", purchasePrice: 8.8, hqSupplyPrice: 10.2, packSize: 1, packUnit: "kg", marketGroup: "chicken" },
  { id: "fr-cheese", name: "Cheese slices", purchasePrice: 12.6, hqSupplyPrice: 12.2, packSize: 250, packUnit: "g", marketGroup: "cheese" },
  { id: "fr-milk", name: "Fresh milk", purchasePrice: 8.5, hqSupplyPrice: 9.2, packSize: 1, packUnit: "l", marketGroup: "fresh_milk" },
  { id: "fr-coffee", name: "Coffee beans (HQ blend)", purchasePrice: 78, hqSupplyPrice: 78, packSize: 1, packUnit: "kg" },
  { id: "fr-kaya", name: "Kaya", purchasePrice: 8.5, hqSupplyPrice: 9.5, packSize: 480, packUnit: "g" },
  // Bought locally (no HQ price): the outlet pays its own purchase price.
  { id: "fr-sugar", name: "White sugar", purchasePrice: 2.85, packSize: 1, packUnit: "kg", marketGroup: "sugar" },
  { id: "fr-mayo", name: "Mayonnaise", purchasePrice: 12.0, packSize: 1, packUnit: "kg" },
  { id: "fr-lettuce", name: "Lettuce", purchasePrice: 8.0, packSize: 1, packUnit: "kg" },
  // Packaging
  { id: "fr-box", name: "Sandwich box", purchasePrice: 30.0, hqSupplyPrice: 35.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "fr-cup", name: "Coffee cup + lid", purchasePrice: 22.0, hqSupplyPrice: 25.0, packSize: 50, packUnit: "pcs", isPackaging: true },
];

const franchiseProducts: Product[] = [
  {
    id: "fr-p-chicken", category: "sides", name: "Chicken Sandwich", sellingPrice: 9.9, hqRecommendedPrice: 9.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-bread", quantity: 80, unit: "g" },
      { ingredientId: "fr-chicken", quantity: 90, unit: "g" },
      { ingredientId: "fr-mayo", quantity: 15, unit: "g" },
      { ingredientId: "fr-lettuce", quantity: 15, unit: "g" },
      { ingredientId: "fr-cheese", quantity: 12.5, unit: "g" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-eggmayo", category: "sides", name: "Egg Mayo Sandwich", sellingPrice: 7.5, hqRecommendedPrice: 6.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-bread", quantity: 80, unit: "g" },
      { ingredientId: "fr-eggs", quantity: 2, unit: "biji" },
      { ingredientId: "fr-mayo", quantity: 25, unit: "g" },
      { ingredientId: "fr-lettuce", quantity: 10, unit: "g" },
      { ingredientId: "fr-butter", quantity: 8, unit: "g" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-cheesetoast", category: "sides", name: "Cheese Toast", sellingPrice: 5.9, hqRecommendedPrice: 5.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-bread", quantity: 80, unit: "g" },
      { ingredientId: "fr-cheese", quantity: 20, unit: "g" },
      { ingredientId: "fr-butter", quantity: 10, unit: "g" },
      { ingredientId: "fr-box", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-kayatoast", category: "sides", name: "Kaya Butter Toast", sellingPrice: 4.5, hqRecommendedPrice: 5.2, batchYield: 1,
    recipe: [
      { ingredientId: "fr-bread", quantity: 60, unit: "g" },
      { ingredientId: "fr-kaya", quantity: 20, unit: "g" },
      { ingredientId: "fr-butter", quantity: 8, unit: "g" },
    ],
  },
  {
    id: "fr-p-latte", category: "drinks", name: "Latte", sellingPrice: 9.5, hqRecommendedPrice: 9.5, batchYield: 1,
    recipe: [
      { ingredientId: "fr-coffee", quantity: 18, unit: "g" },
      { ingredientId: "fr-milk", quantity: 200, unit: "ml" },
      { ingredientId: "fr-sugar", quantity: 5, unit: "g" },
      { ingredientId: "fr-cup", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "fr-p-icedwhite", category: "drinks", name: "Iced White Coffee", sellingPrice: 7.5, hqRecommendedPrice: 8.9, batchYield: 1,
    recipe: [
      { ingredientId: "fr-coffee", quantity: 18, unit: "g" },
      { ingredientId: "fr-milk", quantity: 120, unit: "ml" },
      { ingredientId: "fr-sugar", quantity: 15, unit: "g" },
      { ingredientId: "fr-cup", quantity: 1, unit: "pcs" },
    ],
  },
];

/** Sample franchise outlet (sandwich-and-coffee kiosk), business type set. */
export function franchiseDemoState(): CostingState {
  return {
    version: 1,
    businessType: "franchise",
    ingredients: franchiseIngredients.map((i) => ({ ...i, demo: true })),
    products: franchiseProducts.map((p) => ({ ...p, demo: true, recipe: p.recipe.map((l) => ({ ...l })) })),
  };
}
