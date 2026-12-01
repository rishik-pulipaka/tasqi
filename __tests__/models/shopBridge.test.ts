import { ACCESSORIES } from "../../src/components/accessories/catalog";
import { ACCESSORY_PRICES, shop as appShop } from "../../src/data/shopCatalog";
import {
  Accessory,
  buyItem,
  emptyWardrobe,
  equipItem,
  itemStatus,
  Pet,
  restoreWardrobe,
  Shop,
  unequipItem,
  type PetData,
  type Wardrobe,
} from "../../src/models";

const petWith = (coins: number): PetData => ({ ...new Pet("p1", "Tasqi").toData(), coins });

const makeShop = () => {
  const shop = new Shop("s1");
  shop.addItemToCatalog(new Accessory("cap", "Cap", 50, "head"));
  shop.addItemToCatalog(new Accessory("crown", "Crown", 100, "head"));
  shop.addItemToCatalog(new Accessory("scarf", "Scarf", 30, "neck"));
  return shop;
};

// Same data after a trip through storage / the server
const roundTrip = <T>(data: T): T => JSON.parse(JSON.stringify(data));

describe("buyItem", () => {
  it("deducts the price and adds the item to owned", () => {
    const { result, pet, wardrobe } = buyItem(makeShop(), petWith(80), emptyWardrobe, "cap");
    expect(result).toBe("SUCCESS");
    expect(pet.coins).toBe(30);
    expect(wardrobe.owned).toEqual(["cap"]);
    expect(wardrobe.equipped).toEqual([]);
  });

  it("allows spending exactly every coin", () => {
    const { result, pet } = buyItem(makeShop(), petWith(50), emptyWardrobe, "cap");
    expect(result).toBe("SUCCESS");
    expect(pet.coins).toBe(0);
  });

  it("fails with insufficient coins and changes nothing", () => {
    const pet = petWith(49);
    const out = buyItem(makeShop(), pet, emptyWardrobe, "cap");
    expect(out.result).toBe("INSUFFICIENT_COINS");
    expect(out.pet).toBe(pet);
    expect(out.pet.coins).toBe(49);
    expect(out.wardrobe).toBe(emptyWardrobe);
  });

  it("can't buy the same item twice", () => {
    const shop = makeShop();
    const first = buyItem(shop, petWith(200), emptyWardrobe, "cap");
    const second = buyItem(shop, first.pet, first.wardrobe, "cap");
    expect(second.result).toBe("ALREADY_OWNED");
    expect(second.pet.coins).toBe(150);
    expect(second.wardrobe.owned).toEqual(["cap"]);
  });

  it("rejects items that aren't in the shop", () => {
    const out = buyItem(makeShop(), petWith(500), emptyWardrobe, "jetpack");
    expect(out.result).toBe("NOT_IN_CATALOG");
    expect(out.pet.coins).toBe(500);
  });

  it("does not change its inputs", () => {
    const pet = petWith(80);
    const wardrobe: Wardrobe = { owned: [], equipped: [] };
    buyItem(makeShop(), pet, wardrobe, "cap");
    expect(pet.coins).toBe(80);
    expect(wardrobe).toEqual({ owned: [], equipped: [] });
  });

  it("keeps the pet's health and streak", () => {
    const pet = { ...petWith(80), currentHealth: 42, recoveryStreakDays: 2 };
    const out = buyItem(makeShop(), pet, emptyWardrobe, "cap");
    expect(out.pet).toEqual({ ...pet, coins: 30 });
  });
});

describe("equipItem", () => {
  it("won't equip an item that isn't owned", () => {
    const out = equipItem(makeShop(), emptyWardrobe, "cap");
    expect(out.result).toBe("NOT_OWNED");
    expect(out.wardrobe).toBe(emptyWardrobe);
  });

  it("rejects items that aren't in the shop", () => {
    expect(equipItem(makeShop(), emptyWardrobe, "jetpack").result).toBe("NOT_IN_CATALOG");
  });

  it("equips an owned item", () => {
    const out = equipItem(makeShop(), { owned: ["cap"], equipped: [] }, "cap");
    expect(out.result).toBe("SUCCESS");
    expect(out.wardrobe.equipped).toEqual(["cap"]);
  });

  it("replaces the item already in the same slot", () => {
    const start: Wardrobe = { owned: ["cap", "crown", "scarf"], equipped: ["cap", "scarf"] };
    const out = equipItem(makeShop(), start, "crown");
    expect(out.wardrobe.equipped).toHaveLength(2);
    expect(out.wardrobe.equipped).toEqual(expect.arrayContaining(["crown", "scarf"]));
    expect(out.wardrobe.owned).toEqual(start.owned);
  });
});

describe("unequipItem", () => {
  it("takes off an equipped item and keeps it owned", () => {
    const out = unequipItem(makeShop(), { owned: ["cap", "scarf"], equipped: ["cap", "scarf"] }, "cap");
    expect(out.result).toBe("SUCCESS");
    expect(out.wardrobe).toEqual({ owned: ["cap", "scarf"], equipped: ["scarf"] });
  });

  it("does nothing if the item isn't being worn", () => {
    const start: Wardrobe = { owned: ["cap", "crown"], equipped: ["crown"] };
    const out = unequipItem(makeShop(), start, "cap");
    expect(out.result).toBe("NOT_EQUIPPED");
    expect(out.wardrobe).toBe(start);
  });
});

describe("itemStatus", () => {
  const shop = makeShop();
  const wardrobe: Wardrobe = { owned: ["cap", "scarf"], equipped: ["scarf"] };

  it.each([
    ["crown", 99, "LOCKED"],
    ["crown", 100, "AFFORDABLE"],
    ["cap", 0, "OWNED"],
    ["scarf", 0, "EQUIPPED"],
    ["jetpack", 9999, "LOCKED"],
  ])("%s with %i coins is %s", (id, coins, status) => {
    expect(itemStatus(shop, petWith(coins), wardrobe, id)).toBe(status);
  });
});

describe("saving and loading", () => {
  it("keeps owned and equipped items through a save -> load round trip", () => {
    const shop = makeShop();
    let pet = petWith(200);
    let wardrobe = emptyWardrobe;
    ({ pet, wardrobe } = buyItem(shop, pet, wardrobe, "cap"));
    ({ pet, wardrobe } = buyItem(shop, pet, wardrobe, "scarf"));
    ({ wardrobe } = equipItem(shop, wardrobe, "cap"));

    const loaded = restoreWardrobe(shop, roundTrip(wardrobe));
    expect(loaded).toEqual({ owned: ["cap", "scarf"], equipped: ["cap"] });

    // Still owned after loading, so it can't be bought again
    const again = buyItem(shop, roundTrip(pet), loaded, "cap");
    expect(again.result).toBe("ALREADY_OWNED");
    expect(again.pet.coins).toBe(120);
  });

  it("ignores unknown ids in saved data", () => {
    const loaded = restoreWardrobe(makeShop(), { owned: ["cap", "jetpack"], equipped: ["jetpack", "cap"] });
    expect(loaded).toEqual({ owned: ["cap"], equipped: ["cap"] });
  });

  it("drops equipped items that aren't owned, duplicates, and extra items in a slot", () => {
    const loaded = restoreWardrobe(makeShop(), {
      owned: ["cap", "cap", "crown"],
      equipped: ["scarf", "cap", "crown"],
    });
    expect(loaded).toEqual({ owned: ["cap", "crown"], equipped: ["crown"] });
  });

  it("handles missing data", () => {
    expect(restoreWardrobe(makeShop(), null)).toEqual(emptyWardrobe);
    expect(restoreWardrobe(makeShop(), {})).toEqual(emptyWardrobe);
  });
});

describe("app shop catalog", () => {
  it("sells every accessory in catalog.ts, at its listed price and slot", () => {
    expect(appShop.getCatalog()).toHaveLength(ACCESSORIES.length);
    for (const { id, slot } of ACCESSORIES) {
      const item = appShop.getItemById(id);
      expect(item).toBeInstanceOf(Accessory);
      expect(item!.getPriceInCoins()).toBe(ACCESSORY_PRICES[id]);
      expect((item as Accessory).getSlot()).toBe(slot);
    }
  });

  it("has no prices for accessories that don't exist", () => {
    const ids = new Set(ACCESSORIES.map((a) => a.id));
    expect(Object.keys(ACCESSORY_PRICES).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("prices every item above zero", () => {
    for (const item of appShop.getCatalog()) expect(item.getPriceInCoins()).toBeGreaterThan(0);
  });
});
