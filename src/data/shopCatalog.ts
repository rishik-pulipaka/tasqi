import { ACCESSORIES } from "../components/accessories/catalog"
import { Accessory, Shop } from "../models"

/**
 * Price of every accessory, in coins. A completed task pays 20 coins
 * (ToDoTask in models/Task.ts), so the tiers are roughly:
 *   20-40   1-2 tasks    small extras
 *   60-80   3-4 tasks    everyday looks
 *   100-120 5-6 tasks    standouts
 *   150-200 8-10 tasks   showpieces and animated items
 */
export const ACCESSORY_PRICES: Record<string, number> = {
  // Head
  headphones: 60,
  "grad-cap": 80,
  "viking-helmet": 120,
  "wizard-hat": 120,
  "propeller-beanie": 150,
  // Eyes
  "nerd-glasses": 40,
  "pixel-shades": 60,
  "ski-goggles": 80,
  aviators: 80,
  "cyber-visor": 100,
  // Face
  "band-aid": 20,
  "face-paint": 40,
  "heart-stickers": 40,
  "vampire-fangs": 60,
  bubblegum: 120,
  // Neck
  lanyard: 40,
  lei: 60,
  camera: 80,
  "gold-chain": 150,
  cape: 200,
  // Shirt
  hoodie: 80,
  jersey: 80,
  "ucr-shirt": 100,
  "lab-coat": 100,
  tuxedo: 150,
  "hero-suit": 150,
}

/** The app's shop: every accessory in catalog.ts, at the price above. */
export const shop = new Shop("tasqi-shop")
for (const { id, name, slot } of ACCESSORIES) {
  const price = ACCESSORY_PRICES[id]
  // An accessory without a price isn't sold (the shop test catches this)
  if (price !== undefined) shop.addItemToCatalog(new Accessory(id, name, price, slot))
}
