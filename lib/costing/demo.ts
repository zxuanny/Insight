import type { CostingState, Ingredient, Product } from "./types";

/**
 * Demo data for a small Malaysian bakery. Purchase prices are illustrative
 * supplier prices, NOT market data. Ingredients linked to a market group show
 * the PriceCatcher median beside them, which never overwrites these values.
 */
const ingredients: Ingredient[] = [
  { id: "ing-flour", name: "Wheat flour", purchasePrice: 3.6, packSize: 1, packUnit: "kg", marketGroup: "flour" },
  { id: "ing-sugar", name: "White sugar", purchasePrice: 2.9, packSize: 1, packUnit: "kg", marketGroup: "sugar" },
  { id: "ing-butter", name: "Butter (salted)", purchasePrice: 16.5, packSize: 227, packUnit: "g", marketGroup: "butter" },
  { id: "ing-margarine", name: "Margarine", purchasePrice: 10.5, packSize: 480, packUnit: "g", marketGroup: "margarine" },
  { id: "ing-eggs", name: "Eggs (Grade A)", purchasePrice: 15.5, packSize: 30, packUnit: "biji", marketGroup: "eggs" },
  { id: "ing-chicken", name: "Chicken (standard)", purchasePrice: 9.0, packSize: 1, packUnit: "kg", marketGroup: "chicken" },
  { id: "ing-cheese", name: "Cheese slices", purchasePrice: 13.2, packSize: 250, packUnit: "g", marketGroup: "cheese" },
  { id: "ing-krimer", name: "Krimer manis", purchasePrice: 3.8, packSize: 500, packUnit: "g", marketGroup: "krimer_manis" },
  { id: "ing-bp", name: "Baking powder", purchasePrice: 6.9, packSize: 113, packUnit: "g", marketGroup: "baking_powder" },
  { id: "ing-oil", name: "Cooking oil", purchasePrice: 7.2, packSize: 1, packUnit: "kg", marketGroup: "cooking_oil_bottled" },
  { id: "ing-milk", name: "Fresh milk", purchasePrice: 8.5, packSize: 1, packUnit: "l" },
  { id: "ing-yeast", name: "Instant yeast", purchasePrice: 18.0, packSize: 500, packUnit: "g" },
  { id: "ing-cocoa", name: "Cocoa powder", purchasePrice: 12.0, packSize: 500, packUnit: "g" },
  { id: "ing-chocchips", name: "Chocolate chips", purchasePrice: 15.0, packSize: 1, packUnit: "kg" },
  { id: "ing-bread", name: "White bread loaf", purchasePrice: 4.2, packSize: 400, packUnit: "g" },
  { id: "ing-kaya", name: "Kaya", purchasePrice: 8.5, packSize: 480, packUnit: "g" },
  { id: "ing-curry", name: "Curry powder", purchasePrice: 5.0, packSize: 250, packUnit: "g" },
  { id: "ing-onion", name: "Onion", purchasePrice: 6.0, packSize: 1, packUnit: "kg" },
  { id: "ing-tea", name: "Tea dust", purchasePrice: 14.0, packSize: 500, packUnit: "g" },
  // Packaging
  { id: "pkg-bag", name: "Paper bag", purchasePrice: 12.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-box", name: "Pastry box (6 pcs)", purchasePrice: 45.0, packSize: 50, packUnit: "pcs", isPackaging: true },
  { id: "pkg-foil", name: "Egg tart foil cup", purchasePrice: 15.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-muffin", name: "Muffin paper cup", purchasePrice: 8.0, packSize: 100, packUnit: "pcs", isPackaging: true },
  { id: "pkg-cup", name: "Takeaway cup + lid", purchasePrice: 25.0, packSize: 50, packUnit: "pcs", isPackaging: true },
];

const products: Product[] = [
  {
    id: "prd-croissant", name: "Butter Croissant", sellingPrice: 4.5, batchYield: 12,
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
    id: "prd-eggtart", name: "Egg Tart", sellingPrice: 2.2, batchYield: 12,
    recipe: [
      { ingredientId: "ing-flour", quantity: 200, unit: "g" },
      { ingredientId: "ing-butter", quantity: 120, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 90, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 5, unit: "biji" },
      { ingredientId: "ing-milk", quantity: 150, unit: "ml" },
      { ingredientId: "pkg-foil", quantity: 12, unit: "pcs" },
      { ingredientId: "pkg-box", quantity: 2, unit: "pcs" },
    ],
  },
  {
    id: "prd-muffin", name: "Chocolate Muffin", sellingPrice: 4.0, batchYield: 12,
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
    id: "prd-kayatoast", name: "Kaya Toast", sellingPrice: 2.6, batchYield: 1,
    recipe: [
      { ingredientId: "ing-bread", quantity: 60, unit: "g" },
      { ingredientId: "ing-kaya", quantity: 25, unit: "g" },
      { ingredientId: "ing-butter", quantity: 10, unit: "g" },
      { ingredientId: "pkg-bag", quantity: 1, unit: "pcs" },
    ],
  },
  {
    id: "prd-chickenpuff", name: "Chicken Puff", sellingPrice: 3.0, batchYield: 10,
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
    id: "prd-cheesebun", name: "Cheese Bun", sellingPrice: 2.5, batchYield: 10,
    recipe: [
      { ingredientId: "ing-flour", quantity: 400, unit: "g" },
      { ingredientId: "ing-sugar", quantity: 50, unit: "g" },
      { ingredientId: "ing-yeast", quantity: 6, unit: "g" },
      { ingredientId: "ing-butter", quantity: 40, unit: "g" },
      { ingredientId: "ing-eggs", quantity: 1, unit: "biji" },
      { ingredientId: "ing-milk", quantity: 200, unit: "ml" },
      { ingredientId: "ing-cheese", quantity: 200, unit: "g" },
      { ingredientId: "pkg-bag", quantity: 10, unit: "pcs" },
    ],
  },
  {
    id: "prd-tehtarik", name: "Teh Tarik", sellingPrice: 2.8, batchYield: 1,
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
