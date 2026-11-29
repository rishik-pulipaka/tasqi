import {
  Accessory,
  FreeBeDay,
  ItemType,
  Location,
  Pet,
  Shop,
  User,
} from "../../src/models";

const makeUser = (coins = 0) => {
  const pet = new Pet("p1", "Mochi");
  pet.addCoins(coins);
  const user = new User(
    "u1",
    "christian",
    "christian@example.com",
    pet,
    new Location(0, 0)
  );
  return { user, pet };
};

// User has no getter for its inventory, so read the private field directly.
const inventoryOf = (user: User) => user["inventory"];

// ----------------------------------------------------------------------------
// Accessory
// ----------------------------------------------------------------------------
describe("Accessory", () => {
  it("stores its values and is typed as an ACCESSORY", () => {
    const hat = new Accessory("a1", "Party Hat", 100, "head");

    expect(hat.getItemId()).toBe("a1");
    expect(hat.getName()).toBe("Party Hat");
    expect(hat.getPriceInCoins()).toBe(100);
    expect(hat.getSlot()).toBe("head");
    expect(hat.getItemType()).toBe(ItemType.ACCESSORY);
  });

  it("equips itself on the pet when its effect is applied", () => {
    const pet = new Pet("p1", "Mochi");
    const hat = new Accessory("a1", "Party Hat", 100, "head");
    const equipSpy = jest.spyOn(pet, "equipAccessory");

    hat.applyEffect(pet);

    expect(equipSpy).toHaveBeenCalledWith(hat);
    expect(pet["equippedAccessories"].get("head")).toBe(hat);
  });

  it("replaces an accessory already in the same slot", () => {
    const pet = new Pet("p1", "Mochi");
    const hat = new Accessory("a1", "Party Hat", 100, "head");
    const crown = new Accessory("a2", "Crown", 500, "head");

    hat.applyEffect(pet);
    crown.applyEffect(pet);

    expect(pet["equippedAccessories"].get("head")).toBe(crown);
    expect(pet["equippedAccessories"].size).toBe(1);
  });

  it("keeps accessories in different slots side by side", () => {
    const pet = new Pet("p1", "Mochi");
    const hat = new Accessory("a1", "Party Hat", 100, "head");
    const scarf = new Accessory("a2", "Scarf", 80, "neck");

    hat.applyEffect(pet);
    scarf.applyEffect(pet);

    expect(pet["equippedAccessories"].get("head")).toBe(hat);
    expect(pet["equippedAccessories"].get("neck")).toBe(scarf);
  });
});

// ----------------------------------------------------------------------------
// FreeBeDay
// ----------------------------------------------------------------------------
describe("FreeBeDay", () => {
  it("stores its values and is typed as a FREEBE_DAY", () => {
    const pass = new FreeBeDay("f1", "Day Off", 250, 2);

    expect(pass.getItemId()).toBe("f1");
    expect(pass.getName()).toBe("Day Off");
    expect(pass.getPriceInCoins()).toBe(250);
    expect(pass.getItemType()).toBe(ItemType.FREEBE_DAY);
    expect(pass["inactiveDaysProtected"]).toBe(2);
  });

  it("protects 1 inactive day by default", () => {
    const pass = new FreeBeDay("f1", "Day Off", 250);
    expect(pass["inactiveDaysProtected"]).toBe(1);
  });

  it("is consumed when its effect is applied", () => {
    const pass = new FreeBeDay("f1", "Day Off", 250);
    const consumeSpy = jest.spyOn(pass, "consume");

    pass.applyEffect(new Pet("p1", "Mochi"));

    expect(consumeSpy).toHaveBeenCalledTimes(1);
  });

  it("does not change the pet's health or coins when applied", () => {
    const pet = new Pet("p1", "Mochi");
    pet.addCoins(40);
    pet.applyHealthChange(-30);

    new FreeBeDay("f1", "Day Off", 250).applyEffect(pet);

    expect(pet.getCoins()).toBe(40);
    expect(pet.getCurrentHealth()).toBe(70);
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
      const hat = new Accessory("a1", "Party Hat", 100, "head");
      const pass = new FreeBeDay("f1", "Day Off", 250);

      shop.addItemToCatalog(hat);
      shop.addItemToCatalog(pass);

      expect(shop.getCatalog()).toEqual([hat, pass]);
    });
  });

  describe("purchaseItem", () => {
    it("succeeds when the pet has more coins than the price", () => {
      const shop = new Shop("s1");
      const { user, pet } = makeUser(150);
      const hat = new Accessory("a1", "Party Hat", 100, "head");

      expect(shop.purchaseItem(user, hat)).toBe(true);
      expect(pet.getCoins()).toBe(50);
      expect(inventoryOf(user)).toEqual([hat]);
    });

    it("succeeds when the pet has exactly the price", () => {
      const shop = new Shop("s1");
      const { user, pet } = makeUser(100);
      const hat = new Accessory("a1", "Party Hat", 100, "head");

      expect(shop.purchaseItem(user, hat)).toBe(true);
      expect(pet.getCoins()).toBe(0);
    });

    it("fails without changing anything when the pet cannot afford it", () => {
      const shop = new Shop("s1");
      const { user, pet } = makeUser(99);
      const hat = new Accessory("a1", "Party Hat", 100, "head");
      const effectSpy = jest.spyOn(hat, "applyEffect");

      expect(shop.purchaseItem(user, hat)).toBe(false);
      expect(pet.getCoins()).toBe(99);
      expect(inventoryOf(user)).toEqual([]);
      expect(effectSpy).not.toHaveBeenCalled();
    });

    it("lets a pet with no coins take a free item", () => {
      const shop = new Shop("s1");
      const { user } = makeUser(0);
      const freebie = new Accessory("a0", "Sticker", 0, "badge");

      expect(shop.purchaseItem(user, freebie)).toBe(true);
      expect(inventoryOf(user)).toEqual([freebie]);
    });

    it("applies the item's effect to the user's pet", () => {
      const shop = new Shop("s1");
      const { user, pet } = makeUser(100);
      const hat = new Accessory("a1", "Party Hat", 100, "head");
      const effectSpy = jest.spyOn(hat, "applyEffect");

      shop.purchaseItem(user, hat);

      expect(effectSpy).toHaveBeenCalledWith(pet);
      expect(pet["equippedAccessories"].get("head")).toBe(hat);
    });

    it("consumes a FreeBeDay when it is bought", () => {
      const shop = new Shop("s1");
      const { user } = makeUser(300);
      const pass = new FreeBeDay("f1", "Day Off", 250);
      const consumeSpy = jest.spyOn(pass, "consume");

      expect(shop.purchaseItem(user, pass)).toBe(true);
      expect(consumeSpy).toHaveBeenCalledTimes(1);
    });

    it("deducts coins across several purchases until the pet runs out", () => {
      const shop = new Shop("s1");
      const { user, pet } = makeUser(250);
      const hat = new Accessory("a1", "Party Hat", 100, "head");
      const scarf = new Accessory("a2", "Scarf", 100, "neck");
      const crown = new Accessory("a3", "Crown", 100, "head");

      expect(shop.purchaseItem(user, hat)).toBe(true);
      expect(shop.purchaseItem(user, scarf)).toBe(true);
      expect(shop.purchaseItem(user, crown)).toBe(false);

      expect(pet.getCoins()).toBe(50);
      expect(inventoryOf(user)).toEqual([hat, scarf]);
    });

    it("does not require the item to be in the catalog", () => {
      // Documents current behavior: purchaseItem never checks the catalog.
      const shop = new Shop("s1");
      const { user } = makeUser(100);
      const hat = new Accessory("a1", "Party Hat", 100, "head");

      expect(shop.getCatalog()).not.toContain(hat);
      expect(shop.purchaseItem(user, hat)).toBe(true);
    });
  });
});
