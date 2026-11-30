import {
  Accessory,
  FreeBeDay,
  ItemType,
  Location,
  Pet,
  Shop,
  Theme,
  User,
} from "../../src/models";

const makeUser = (coins = 0) => {
  const pet = new Pet("p1", "Mochi");
  if (coins > 0) pet.addCoins(coins);
  const user = new User("u1", "christian", "christian@example.com", pet, new Location(0, 0));
  return { user, pet };
};

const hat = () => new Accessory("a1", "Party Hat", 100, "head");
const scarf = () => new Accessory("a2", "Scarf", 100, "neck");
const pass = () => new FreeBeDay("f1", "Day Off", 50);
const darkTheme = () => new Theme("t1", "Midnight", 200, "dark");

const stockedShop = () => {
  const shop = new Shop("s1");
  shop.addItemToCatalog(hat());
  shop.addItemToCatalog(scarf());
  shop.addItemToCatalog(pass());
  shop.addItemToCatalog(darkTheme());
  return shop;
};

// ----------------------------------------------------------------------------
// Items
// ----------------------------------------------------------------------------
describe("Item validation", () => {
  it.each([
    ["an empty id", () => new Accessory("", "Hat", 10, "head")],
    ["an empty name", () => new Accessory("a1", " ", 10, "head")],
    ["a negative price", () => new Accessory("a1", "Hat", -10, "head")],
    ["an empty accessory slot", () => new Accessory("a1", "Hat", 10, "")],
    ["a FreeBeDay protecting 0 days", () => new FreeBeDay("f1", "Pass", 10, 0)],
    ["an empty theme key", () => new Theme("t1", "Theme", 10, "")],
  ])("rejects %s", (_label, build) => {
    expect(build).toThrow();
  });

});

describe("Accessory", () => {
  it("stores its values, is an ACCESSORY, and is not consumable", () => {
    const item = hat();

    expect(item.getItemId()).toBe("a1");
    expect(item.getName()).toBe("Party Hat");
    expect(item.getPriceInCoins()).toBe(100);
    expect(item.getSlot()).toBe("head");
    expect(item.getItemType()).toBe(ItemType.ACCESSORY);
    expect(item.isConsumable()).toBe(false);
  });
});

describe("FreeBeDay", () => {
  it("stores its values, is a FREEBE_DAY, and is consumable", () => {
    const item = new FreeBeDay("f1", "Weekend Pass", 120, 2);

    expect(item.getItemType()).toBe(ItemType.FREEBE_DAY);
    expect(item.getInactiveDaysProtected()).toBe(2);
    expect(item.isConsumable()).toBe(true);
  });

});

describe("Theme", () => {
  it("stores its key, is a THEME, and is not consumable", () => {
    const item = darkTheme();

    expect(item.getThemeKey()).toBe("dark");
    expect(item.getItemType()).toBe(ItemType.THEME);
    expect(item.isConsumable()).toBe(false);
  });
});

// ----------------------------------------------------------------------------
// Shop
// ----------------------------------------------------------------------------
describe("Shop", () => {
  describe("catalog", () => {

    it("rejects a second item with the same id", () => {
      const shop = new Shop("s1");
      expect(shop.addItemToCatalog(hat())).toBe(true);
      expect(shop.addItemToCatalog(new Accessory("a1", "Other Hat", 5, "head"))).toBe(false);
      expect(shop.getCatalog()).toHaveLength(1);
    });

    it("finds items by id and by type", () => {
      const shop = stockedShop();

      expect(shop.getItemById("a2")?.getName()).toBe("Scarf");
      expect(shop.getItemById("missing")).toBeUndefined();
      expect(shop.getCatalogByType(ItemType.ACCESSORY).map((i) => i.getItemId())).toEqual([
        "a1",
        "a2",
      ]);
    });

    it("removes items by id", () => {
      const shop = stockedShop();

      expect(shop.removeItemFromCatalog("a1")).toBe(true);
      expect(shop.getItemById("a1")).toBeUndefined();
      expect(shop.removeItemFromCatalog("a1")).toBe(false);
    });
  });

  describe("purchaseItem", () => {

    it("succeeds with exactly enough coins", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(100);

      expect(shop.purchaseItem(user, "a1")).toBe("SUCCESS");
      expect(pet.getCoins()).toBe(0);
    });

    it("reports INSUFFICIENT_COINS and changes nothing", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(99);

      expect(shop.purchaseItem(user, "a1")).toBe("INSUFFICIENT_COINS");
      expect(pet.getCoins()).toBe(99);
      expect(user.getInventory()).toEqual([]);
    });

    it("reports NOT_IN_CATALOG for an item the shop doesn't sell", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(500);

      expect(shop.purchaseItem(user, "not-sold")).toBe("NOT_IN_CATALOG");
      expect(pet.getCoins()).toBe(500);
    });

    it("reports ALREADY_OWNED for an accessory the user has", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(500);
      shop.purchaseItem(user, "a1");

      expect(shop.purchaseItem(user, "a1")).toBe("ALREADY_OWNED");
      expect(pet.getCoins()).toBe(400);
      expect(user.countItem("a1")).toBe(1);
    });

    it("deducts across several purchases until coins run out", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(250);

      expect(shop.purchaseItem(user, "a1")).toBe("SUCCESS");
      expect(shop.purchaseItem(user, "a2")).toBe("SUCCESS");
      expect(shop.purchaseItem(user, "t1")).toBe("INSUFFICIENT_COINS");

      expect(pet.getCoins()).toBe(50);
      expect(user.getInventory().map((i) => i.getItemId())).toEqual(["a1", "a2"]);
    });
  });

  describe("canPurchase", () => {
  });
});
