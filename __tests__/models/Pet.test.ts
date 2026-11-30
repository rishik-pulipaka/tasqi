import {
  Accessory,
  Pet,
  PetState,
  RECOVERY_DAYS_REQUIRED,
  Task,
} from "../../src/models";

// Task is abstract, so observer tests use a minimal subclass.
class TestTask extends Task {}

const NOW = new Date("2026-03-15T12:00:00Z");
const HOUR = 60 * 60 * 1000;
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * HOUR);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

/** A pet that has passed out (0 health). */
const passedOutPet = () => {
  const pet = new Pet("p1", "Mochi");
  pet.applyHealthChange(-100);
  return pet;
};

describe("Pet", () => {
  describe("constructor and getters", () => {
    it("stores the values passed in", () => {
      const pet = new Pet("p1", "Mochi", 200);

      expect(pet.getPetId()).toBe("p1");
      expect(pet.getName()).toBe("Mochi");
      expect(pet.getMaxHealth()).toBe(200);
    });

    it("starts at full health, HYPED, with no coins, streak or accessories", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.getMaxHealth()).toBe(100);
      expect(pet.getCurrentHealth()).toBe(100);
      expect(pet.getHealthPercentage()).toBe(100);
      expect(pet.getState()).toBe(PetState.HYPED);
      expect(pet.isPassedOut()).toBe(false);
      expect(pet.getCoins()).toBe(0);
      expect(pet.getRecoveryStreakDays()).toBe(0);
      expect(pet.getEquippedAccessories().size).toBe(0);
    });

    it.each([0])("rejects maxHealth %p", (max) => {
      expect(() => new Pet("p1", "Mochi", max)).toThrow(RangeError);
    });
  });

  describe("applyHealthChange", () => {

    it("clamps at 0 and passes the pet out", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.applyHealthChange(-500)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(0);
      expect(pet.isPassedOut()).toBe(true);
    });

    it.each([NaN])("ignores %p", (amount) => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-50);

      expect(pet.applyHealthChange(amount)).toBe(false);
      expect(pet.getCurrentHealth()).toBe(50);
    });

    it("does nothing while the pet is passed out", () => {
      const pet = passedOutPet();

      expect(pet.applyHealthChange(50)).toBe(false);
      expect(pet.getCurrentHealth()).toBe(0);
      expect(pet.isPassedOut()).toBe(true);
    });
  });

  describe("state transitions", () => {
    // Thresholds from PetState: HYPED >= 95, REGULAR >= 66, SAD >= 40, DYING > 0.
    it.each([
      [95, PetState.HYPED],
      [94, PetState.REGULAR],
      [65, PetState.SAD],
      [39, PetState.DYING],
      [0, PetState.DEAD_PASSED_OUT],
    ])("health %p -> %s", (health, state) => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(health - 100);

      expect(pet.getState()).toBe(state);
      expect(pet.isPassedOut()).toBe(state === PetState.DEAD_PASSED_OUT);
    });

  });

  describe("coins", () => {


    it("deducts up to the current balance", () => {
      const pet = new Pet("p1", "Mochi");
      pet.addCoins(50);

      expect(pet.deductCoins(20)).toBe(true);
      expect(pet.getCoins()).toBe(30);
      expect(pet.deductCoins(30)).toBe(true);
      expect(pet.getCoins()).toBe(0);
    });

    it.each([51])("deductCoins rejects %p", (amount) => {
      const pet = new Pet("p1", "Mochi");
      pet.addCoins(50);

      expect(pet.deductCoins(amount)).toBe(false);
      expect(pet.getCoins()).toBe(50);
    });
  });

  describe("accessories", () => {
    const hat = () => new Accessory("a1", "Party Hat", 100, "head");
    const crown = () => new Accessory("a2", "Crown", 300, "head");

    it("replaces whatever was already in the slot", () => {
      const pet = new Pet("p1", "Mochi");
      const c = crown();
      pet.equipAccessory(hat());
      pet.equipAccessory(c);

      expect(pet.getAccessory("head")).toBe(c);
      expect(pet.getEquippedAccessories().size).toBe(1);
    });

    it("unequips a slot, returning whether anything was there", () => {
      const pet = new Pet("p1", "Mochi");
      pet.equipAccessory(hat());

      expect(pet.unequipAccessory("head")).toBe(true);
      expect(pet.getAccessory("head")).toBeUndefined();
      expect(pet.unequipAccessory("head")).toBe(false);
      expect(pet.unequipAccessory("tail")).toBe(false);
    });

  });

  describe("recovery", () => {
    it("recordRecoveryDay does nothing unless the pet is passed out", () => {
      const pet = new Pet("p1", "Mochi");
      pet.recordRecoveryDay();

      expect(pet.getRecoveryStreakDays()).toBe(0);
    });

    it("resetRecoveryStreak starts the count over", () => {
      const pet = passedOutPet();
      pet.recordRecoveryDay();
      pet.recordRecoveryDay();
      pet.resetRecoveryStreak();

      expect(pet.getRecoveryStreakDays()).toBe(0);
    });

    it("does not revive a pet that is not passed out", () => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-80);

      expect(pet.recoverFromPassOut()).toBe(false);
      expect(pet.getCurrentHealth()).toBe(20);
    });

    it("revives at 50% health and resets the streak", () => {
      const pet = passedOutPet();
      for (let i = 0; i < RECOVERY_DAYS_REQUIRED; i++) pet.recordRecoveryDay();

      expect(pet.recoverFromPassOut()).toBe(true);
      expect(pet.getCurrentHealth()).toBe(50);
      expect(pet.getState()).toBe(PetState.SAD);
      expect(pet.isPassedOut()).toBe(false);
      expect(pet.getRecoveryStreakDays()).toBe(0);
    });

  });

  describe("toData / restoreState", () => {

    it("round-trips through a new pet", () => {
      const original = new Pet("p1", "Mochi");
      original.applyHealthChange(-45);
      original.addCoins(120);

      const restored = new Pet("p1", "Mochi");
      restored.restoreState(original.toData());

      expect(restored.toData()).toEqual(original.toData());
      expect(restored.getState()).toBe(original.getState());
    });

    it("ignores invalid values", () => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-20);
      pet.addCoins(10);

      pet.restoreState({
        currentHealth: NaN,
        coins: -5,
        recoveryStreakDays: 1.5,
      });
      expect(pet.toData()).toEqual({
        currentHealth: 80,
        coins: 10,
        recoveryStreakDays: 0,
      });

      pet.restoreState({ coins: 2.5, recoveryStreakDays: -1 });
      expect(pet.getCoins()).toBe(10);
      expect(pet.getRecoveryStreakDays()).toBe(0);
    });
  });

  describe("as a task observer", () => {

    it("onTaskCompleted still pays coins to a passed-out pet, but no health", () => {
      const pet = passedOutPet();
      pet.onTaskCompleted(new TestTask("t1", "Task", hoursFromNow(2), 20));

      expect(pet.getCoins()).toBe(20);
      expect(pet.getCurrentHealth()).toBe(0);
    });

    it("onTaskCompleted pays no coins for a zero-reward task", () => {
      const pet = new Pet("p1", "Mochi");
      pet.onTaskCompleted(new TestTask("t1", "Task", hoursFromNow(2), 0));

      expect(pet.getCoins()).toBe(0);
    });

    it("onTaskExpired takes the task's health penalty", () => {
      const pet = new Pet("p1", "Mochi");
      const task = new TestTask("t1", "Task", hoursFromNow(2));

      pet.onTaskExpired(task);

      expect(pet.getCurrentHealth()).toBe(100 - task.getHealthPenalty());
      expect(pet.getCoins()).toBe(0);
    });

    it("onTaskExtended takes the given health cost", () => {
      const pet = new Pet("p1", "Mochi");
      pet.onTaskExtended(new TestTask("t1", "Task", hoursFromNow(2)), 7);

      expect(pet.getCurrentHealth()).toBe(93);
    });

  });
});
