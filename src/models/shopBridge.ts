import { Location } from "./Location";
import { Accessory, type PurchaseResult, type Shop } from "./Item";
import { Pet, type PetData } from "./Pet";
import { User } from "./User";

// ----------------------------------------------------------------------------
// UI <-> MODEL BRIDGE FOR THE SHOP
// The shop rules already live in the models (Shop.purchaseItem, User.equipAccessory,
// Pet.deductCoins). These pure functions run them on the plain data kept in
// React state: they build the models, apply one action, and hand back new
// data. The inputs are never changed.
// ----------------------------------------------------------------------------

/**
 * Which accessories the user owns and which the pet is wearing (by item id).
 * Plain data so it can be kept in React state and sent to the server.
 */
export type Wardrobe = { owned: string[]; equipped: string[] };

export const emptyWardrobe: Wardrobe = { owned: [], equipped: [] };

/** What equipItem() / unequipItem() did, so the UI can show a message. */
export type EquipResult = "SUCCESS" | "NOT_IN_CATALOG" | "NOT_OWNED" | "NOT_EQUIPPED";

/** How a shop item should look: can't afford, can buy, bought, or being worn. */
export type ItemStatus = "LOCKED" | "AFFORDABLE" | "OWNED" | "EQUIPPED";

/**
 * Buys `itemId` with the pet's coins. On anything but "SUCCESS" the pet and
 * wardrobe come back unchanged.
 */
export function buyItem(
  shop: Shop,
  pet: PetData,
  wardrobe: Wardrobe,
  itemId: string
): { result: PurchaseResult; pet: PetData; wardrobe: Wardrobe } {
  const models = load(shop, pet, wardrobe);
  const result = shop.purchaseItem(models.user, itemId);
  if (result !== "SUCCESS") return { result, pet, wardrobe };
  return { result, pet: models.pet.toData(), wardrobe: save(models) };
}

/**
 * Puts an owned accessory on the pet, replacing whatever is in its slot.
 * On anything but "SUCCESS" the wardrobe comes back unchanged.
 */
export function equipItem(
  shop: Shop,
  wardrobe: Wardrobe,
  itemId: string
): { result: EquipResult; wardrobe: Wardrobe } {
  if (!(shop.getItemById(itemId) instanceof Accessory)) {
    return { result: "NOT_IN_CATALOG", wardrobe };
  }
  const models = load(shop, null, wardrobe);
  if (!models.user.equipAccessory(itemId)) return { result: "NOT_OWNED", wardrobe };
  return { result: "SUCCESS", wardrobe: save(models) };
}

/** Takes the accessory off the pet if it is wearing it. */
export function unequipItem(
  shop: Shop,
  wardrobe: Wardrobe,
  itemId: string
): { result: EquipResult; wardrobe: Wardrobe } {
  const item = shop.getItemById(itemId);
  if (!(item instanceof Accessory)) return { result: "NOT_IN_CATALOG", wardrobe };
  const models = load(shop, null, wardrobe);
  if (models.pet.getAccessory(item.getSlot()) !== item) {
    return { result: "NOT_EQUIPPED", wardrobe };
  }
  models.user.unequipAccessory(item.getSlot());
  return { result: "SUCCESS", wardrobe: save(models) };
}

export function itemStatus(
  shop: Shop,
  pet: PetData,
  wardrobe: Wardrobe,
  itemId: string
): ItemStatus {
  if (wardrobe.equipped.includes(itemId)) return "EQUIPPED";
  if (wardrobe.owned.includes(itemId)) return "OWNED";
  const price = shop.getItemById(itemId)?.getPriceInCoins() ?? Infinity;
  return pet.coins >= price ? "AFFORDABLE" : "LOCKED";
}

/**
 * Cleans wardrobe data loaded from storage or the server: drops ids that
 * aren't in the shop, duplicates, equipped items that aren't owned, and
 * extra items in the same slot.
 */
export function restoreWardrobe(shop: Shop, data: Partial<Wardrobe> | null | undefined): Wardrobe {
  return save(load(shop, null, { owned: data?.owned ?? [], equipped: data?.equipped ?? [] }));
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

type Models = { pet: Pet; user: User };

// Plain data -> models. Unknown ids and unowned equipped items are skipped
// by the models themselves (addItemToInventory / equipAccessory).
function load(shop: Shop, petData: PetData | null, wardrobe: Wardrobe): Models {
  const pet = new Pet("pet-1", "Tasqi");
  if (petData) pet.restoreState(petData);
  const user = new User("me", "me", "", pet, new Location(0, 0));
  for (const id of wardrobe.owned) {
    const item = shop.getItemById(id);
    if (item) user.addItemToInventory(item);
  }
  for (const id of wardrobe.equipped) user.equipAccessory(id);
  return { pet, user };
}

// Models -> plain data
function save({ pet, user }: Models): Wardrobe {
  return {
    owned: user.getInventory().map((i) => i.getItemId()),
    equipped: [...pet.getEquippedAccessories().values()].map((a) => a.getItemId()),
  };
}
