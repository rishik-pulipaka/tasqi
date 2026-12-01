import type { User } from "./User";

// ----------------------------------------------------------------------------
// 5. SHOP & ITEM HIERARCHY
// ----------------------------------------------------------------------------
export enum ItemType {
  ACCESSORY = "ACCESSORY",
  FREEBE_DAY = "FREEBE_DAY",
  THEME = "THEME",
}

export abstract class Item {
  private itemId: string;
  private name: string;
  private priceInCoins: number;
  private itemType: ItemType;

  /** @throws Error on an empty id/name or a price that isn't a whole number >= 0. */
  constructor(
    itemId: string,
    name: string,
    priceInCoins: number,
    itemType: ItemType
  ) {
    if (!itemId || !itemId.trim()) throw new Error("itemId must not be empty");
    if (!name || !name.trim()) throw new Error("name must not be empty");
    if (!Number.isInteger(priceInCoins) || priceInCoins < 0) {
      throw new RangeError(`Invalid priceInCoins: ${priceInCoins}`);
    }
    this.itemId = itemId;
    this.name = name;
    this.priceInCoins = priceInCoins;
    this.itemType = itemType;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  // --- Getters --------------------------------------------------------------

  public getItemId(): string {
    return this.itemId;
  }
  public getName(): string {
    return this.name;
  }
  public getPriceInCoins(): number {
    return this.priceInCoins;
  }
  public getItemType(): ItemType {
    return this.itemType;
  }

  /**
   * Consumable items (FreeBeDay) can be bought many times and are used up.
   * Everything else is owned once, forever.
   */
  public abstract isConsumable(): boolean;
}

/** A cosmetic the pet wears in one slot ("head", "neck", ...). */
export class Accessory extends Item {
  private slot: string;

  constructor(
    itemId: string,
    name: string,
    priceInCoins: number,
    slot: string
  ) {
    super(itemId, name, priceInCoins, ItemType.ACCESSORY);
    if (!slot || !slot.trim()) throw new Error("slot must not be empty");
    this.slot = slot;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getSlot(): string {
    return this.slot;
  }

  public isConsumable(): boolean {
    return false;
  }
}

/**
 * A pass that protects the user's streak and pet for `inactiveDaysProtected`
 * days. It sits in the inventory until used with User.useFreeBeDay().
 */
export class FreeBeDay extends Item {
  private inactiveDaysProtected: number;

  constructor(
    itemId: string,
    name: string,
    priceInCoins: number,
    inactiveDaysProtected: number = 1
  ) {
    super(itemId, name, priceInCoins, ItemType.FREEBE_DAY);
    if (!Number.isInteger(inactiveDaysProtected) || inactiveDaysProtected < 1) {
      throw new RangeError(
        `Invalid inactiveDaysProtected: ${inactiveDaysProtected}`
      );
    }
    this.inactiveDaysProtected = inactiveDaysProtected;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getInactiveDaysProtected(): number {
    return this.inactiveDaysProtected;
  }

  public isConsumable(): boolean {
    return true;
  }
}

/** An app color theme. Activate with User.setActiveTheme(). */
export class Theme extends Item {
  private themeKey: string;

  /** @param themeKey the key the UI uses to look up the palette, e.g. "dark". */
  constructor(
    itemId: string,
    name: string,
    priceInCoins: number,
    themeKey: string
  ) {
    super(itemId, name, priceInCoins, ItemType.THEME);
    if (!themeKey || !themeKey.trim()) {
      throw new Error("themeKey must not be empty");
    }
    this.themeKey = themeKey;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getThemeKey(): string {
    return this.themeKey;
  }

  public isConsumable(): boolean {
    return false;
  }
}

// ----------------------------------------------------------------------------
// Shop
// ----------------------------------------------------------------------------

export class Shop {
  private shopId: string;
  private catalogItems: Item[];

  constructor(shopId: string) {
    this.shopId = shopId;
    this.catalogItems = [];
  }

  /** (Diagram: getItemsOffered) A copy of the catalog, in the order items were added. */
  public getCatalog(): Item[] {
    return [...this.catalogItems];
  }

  /**
   * Buys the catalog item with `itemId` for `user`, charging the catalog
   * price to the user's pet and adding it to their inventory. Nothing is
   * equipped or used automatically; call User.equipAccessory(),
   * User.useFreeBeDay() or User.setActiveTheme() afterwards.
   */
  public purchaseItem(user: User, itemId: string): PurchaseResult {
    const result = this.canPurchase(user, itemId);
    if (result !== "SUCCESS") return result;

    const item = this.getItemById(itemId)!;
    if (!user.getPet().deductCoins(item.getPriceInCoins())) {
      return "INSUFFICIENT_COINS";
    }
    user.addItemToInventory(item);
    return "SUCCESS";
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getShopId(): string {
    return this.shopId;
  }

  public getCatalogByType(type: ItemType): Item[] {
    return this.catalogItems.filter((i) => i.getItemType() === type);
  }

  public getItemById(itemId: string): Item | undefined {
    return this.catalogItems.find((i) => i.getItemId() === itemId);
  }

  /** @returns false if an item with the same id is already in the catalog. */
  public addItemToCatalog(item: Item): boolean {
    if (this.getItemById(item.getItemId())) return false;
    this.catalogItems.push(item);
    return true;
  }

  /** @returns false if no item has that id. */
  public removeItemFromCatalog(itemId: string): boolean {
    const index = this.catalogItems.findIndex((i) => i.getItemId() === itemId);
    if (index === -1) return false;
    this.catalogItems.splice(index, 1);
    return true;
  }

  /** What purchaseItem() would return, without buying anything. */
  public canPurchase(user: User, itemId: string): PurchaseResult {
    const item = this.getItemById(itemId);
    if (!item) return "NOT_IN_CATALOG";
    if (!item.isConsumable() && user.ownsItem(itemId)) return "ALREADY_OWNED";
    if (user.getPet().getCoins() < item.getPriceInCoins()) {
      return "INSUFFICIENT_COINS";
    }
    return "SUCCESS";
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the classes above)
// ============================================================================

/** Why a purchase did or didn't go through, so the UI can show a message. */
export type PurchaseResult =
  | "SUCCESS"
  | "NOT_IN_CATALOG"
  | "ALREADY_OWNED"
  | "INSUFFICIENT_COINS";
