/** Bahasa Melayu names and everyday search words for the PriceCatcher groups
 *  (scripts/update_prices.py). The price file has only the English name and
 *  the official item names, so search needs these as well. Client-safe. */
export const MARKET_SEARCH_WORDS: Record<string, string[]> = {
  chicken: ["Ayam"],
  eggs: ["Telur"],
  prawns: ["Udang"],
  anchovies: ["Ikan bilis"],
  tofu: ["Tauhu"],
  tempe: ["Tempe"],
  rice: ["Beras"],
  yellow_noodles: ["Mee kuning", "Mi kuning"],
  kuey_teow: ["Kuetiau", "Kuey teow"],
  red_onion: ["Bawang merah", "Bawang kecil"],
  onion: ["Bawang besar", "Bawang Holland"],
  garlic: ["Bawang putih"],
  ginger: ["Halia"],
  red_chilli: ["Cili merah", "Chili"],
  dried_chilli: ["Cili kering", "Chili"],
  cucumber: ["Timun"],
  bean_sprouts: ["Tauge", "Taugeh"],
  kangkung: ["Kangkung"],
  potato: ["Ubi kentang"],
  lime: ["Limau kasturi"],
  peanuts: ["Kacang tanah"],
  // No "susu" here: in BM it means dairy-type milk, not santan. English "milk"
  // still finds santan through its name, Coconut Milk.
  coconut_milk: ["Santan"],
  soy_sauce: ["Kicap manis", "Soya"],
  curry_powder: ["Serbuk kari"],
  sugar: ["Gula putih"],
  cooking_oil_bottled: ["Minyak masak botol"],
  cooking_oil_polybag: ["Minyak masak paket", "Subsidi"],
  tea: ["Teh uncang"],
  milo: ["Milo"],
  evaporated: ["Susu sejat", "Krimer sejat"],
  condensed: ["Susu pekat manis"],
  krimer_manis: ["Krimer manis", "Susu pekat", "Sweetened condensed milk"],
};
