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
    ["a fractional price", () => new Accessory("a1", "Hat", 9.99, "head")],
    ["an empty accessory slot", () => new Accessory("a1", "Hat", 10, "")],
    ["a FreeBeDay protecting 0 days", () => new FreeBeDay("f1", "Pass", 10, 0)],
    ["an empty theme key", () => new Theme("t1", "Theme", 10, "")],
  ])("rejects %s", (_label, build) => {
    expect(build).toThrow();
  });

  it("allows a free item", () => {
    expect(new Accessory("a0", "Sticker", 0, "badge").getPriceInCoins()).toBe(0);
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

  it("protects 1 day by default", () => {
    expect(pass().getInactiveDaysProtected()).toBe(1);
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
    it("starts empty", () => {
      expect(new Shop("s1").getCatalog()).toEqual([]);
    });

    it("lists items in the order they were added", () => {
      const shop = new Shop("s1");
      const a = hat();
      const b = pass();
      shop.addItemToCatalog(a);
      shop.addItemToCatalog(b);

      expect(shop.getCatalog()).toEqual([a, b]);
    });

    it("rejects a second item with the same id", () => {
      const shop = new Shop("s1");
      expect(shop.addItemToCatalog(hat())).toBe(true);
      expect(shop.addItemToCatalog(new Accessory("a1", "Other Hat", 5, "head"))).toBe(false);
      expect(shop.getCatalog()).toHaveLength(1);
    });

    it("getCatalog() returns a copy", () => {
      const shop = stockedShop();
      shop.getCatalog().length = 0;
      expect(shop.getCatalog()).toHaveLength(4);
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
    it("succeeds when the pet can afford it", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(150);

      expect(shop.purchaseItem(user, "a1")).toBe("SUCCESS");
      expect(pet.getCoins()).toBe(50);
      expect(user.ownsItem("a1")).toBe(true);
    });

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

    it("reports ALREADY_OWNED for a theme the user has", () => {
      const shop = stockedShop();
      const { user } = makeUser(500);
      shop.purchaseItem(user, "t1");

      expect(shop.purchaseItem(user, "t1")).toBe("ALREADY_OWNED");
    });

    it("lets FreeBeDays stack", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(150);

      expect(shop.purchaseItem(user, "f1")).toBe("SUCCESS");
      expect(shop.purchaseItem(user, "f1")).toBe("SUCCESS");
      expect(shop.purchaseItem(user, "f1")).toBe("SUCCESS");

      expect(user.countItem("f1")).toBe(3);
      expect(pet.getCoins()).toBe(0);
    });

    it("lets a pet with no coins take a free item", () => {
      const shop = new Shop("s1");
      shop.addItemToCatalog(new Accessory("a0", "Sticker", 0, "badge"));
      const { user } = makeUser(0);

      expect(shop.purchaseItem(user, "a0")).toBe("SUCCESS");
    });

    it("does not equip or use the item automatically", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(500);

      shop.purchaseItem(user, "a1");
      shop.purchaseItem(user, "f1");

      expect(pet.getAccessory("head")).toBeUndefined();
      expect(user.countItem("f1")).toBe(1);
      expect(user.getProtectedDays()).toEqual([]);
    });

    it("charges the catalog price", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(300);

      shop.purchaseItem(user, "t1");

      expect(pet.getCoins()).toBe(100);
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
    it("predicts the result without buying", () => {
      const shop = stockedShop();
      const { user, pet } = makeUser(100);

      expect(shop.canPurchase(user, "a1")).toBe("SUCCESS");
      expect(shop.canPurchase(user, "t1")).toBe("INSUFFICIENT_COINS");
      expect(shop.canPurchase(user, "zzz")).toBe("NOT_IN_CATALOG");
      expect(pet.getCoins()).toBe(100);
      expect(user.getInventory()).toEqual([]);
    });
  });
});
