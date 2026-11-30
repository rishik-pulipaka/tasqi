import {
  Accessory,
  Pet,
  PetState,
  RECOVERY_DAYS_REQUIRED,
  Task,
  TASK_COMPLETION_HEALTH,
  ToDoTask,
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

    it.each([0, -10, NaN, Infinity])("rejects maxHealth %p", (max) => {
      expect(() => new Pet("p1", "Mochi", max)).toThrow(RangeError);
    });
  });

  describe("applyHealthChange", () => {
    it("adds and subtracts health", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.applyHealthChange(-30)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(70);
      expect(pet.applyHealthChange(10)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(80);
    });

    it("clamps at maxHealth", () => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-10);

      expect(pet.applyHealthChange(50)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(100);
    });

    it("clamps at 0 and passes the pet out", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.applyHealthChange(-500)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(0);
      expect(pet.isPassedOut()).toBe(true);
    });

    it("returns false when health would not change", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.applyHealthChange(10)).toBe(false); // already full
      expect(pet.applyHealthChange(0)).toBe(false);
      expect(pet.getCurrentHealth()).toBe(100);
    });

    it.each([NaN, Infinity, -Infinity])("ignores %p", (amount) => {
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
      [100, PetState.HYPED],
      [95, PetState.HYPED],
      [94, PetState.REGULAR],
      [66, PetState.REGULAR],
      [65, PetState.SAD],
      [40, PetState.SAD],
      [39, PetState.DYING],
      [1, PetState.DYING],
      [0, PetState.DEAD_PASSED_OUT],
    ])("health %p -> %s", (health, state) => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(health - 100);

      expect(pet.getState()).toBe(state);
      expect(pet.isPassedOut()).toBe(state === PetState.DEAD_PASSED_OUT);
    });

    it("uses percentages, not raw health, when maxHealth is not 100", () => {
      const pet = new Pet("p1", "Mochi", 200);
      pet.applyHealthChange(-100); // 100/200 = 50%

      expect(pet.getHealthPercentage()).toBe(50);
      expect(pet.getState()).toBe(PetState.SAD);
    });

    it("rounds getHealthPercentage to a whole number", () => {
      const pet = new Pet("p1", "Mochi", 3);
      pet.applyHealthChange(-1); // 66.67%

      expect(pet.getHealthPercentage()).toBe(67);
    });
  });

  describe("coins", () => {
    it("adds positive whole amounts", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.addCoins(25)).toBe(true);
      expect(pet.addCoins(5)).toBe(true);
      expect(pet.getCoins()).toBe(30);
    });

    it.each([0, -5, 2.5, NaN, Infinity])("addCoins rejects %p", (amount) => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.addCoins(amount)).toBe(false);
      expect(pet.getCoins()).toBe(0);
    });

    it("deducts up to the current balance", () => {
      const pet = new Pet("p1", "Mochi");
      pet.addCoins(50);

      expect(pet.deductCoins(20)).toBe(true);
      expect(pet.getCoins()).toBe(30);
      expect(pet.deductCoins(30)).toBe(true);
      expect(pet.getCoins()).toBe(0);
    });

    it("allows deducting 0 (free items)", () => {
      const pet = new Pet("p1", "Mochi");

      expect(pet.deductCoins(0)).toBe(true);
      expect(pet.getCoins()).toBe(0);
    });

    it.each([51, -5, 2.5, NaN])("deductCoins rejects %p", (amount) => {
      const pet = new Pet("p1", "Mochi");
      pet.addCoins(50);

      expect(pet.deductCoins(amount)).toBe(false);
      expect(pet.getCoins()).toBe(50);
    });
  });

  describe("accessories", () => {
    const hat = () => new Accessory("a1", "Party Hat", 100, "head");
    const crown = () => new Accessory("a2", "Crown", 300, "head");
    const scarf = () => new Accessory("a3", "Scarf", 100, "neck");

    it("equips an accessory into its slot", () => {
      const pet = new Pet("p1", "Mochi");
      const h = hat();
      pet.equipAccessory(h);

      expect(pet.getAccessory("head")).toBe(h);
      expect(pet.getAccessory("neck")).toBeUndefined();
    });

    it("replaces whatever was already in the slot", () => {
      const pet = new Pet("p1", "Mochi");
      const c = crown();
      pet.equipAccessory(hat());
      pet.equipAccessory(c);

      expect(pet.getAccessory("head")).toBe(c);
      expect(pet.getEquippedAccessories().size).toBe(1);
    });

    it("keeps different slots separate", () => {
      const pet = new Pet("p1", "Mochi");
      pet.equipAccessory(hat());
      pet.equipAccessory(scarf());

      const equipped = pet.getEquippedAccessories();
      expect([...equipped.keys()].sort()).toEqual(["head", "neck"]);
    });

    it("unequips a slot, returning whether anything was there", () => {
      const pet = new Pet("p1", "Mochi");
      pet.equipAccessory(hat());

      expect(pet.unequipAccessory("head")).toBe(true);
      expect(pet.getAccessory("head")).toBeUndefined();
      expect(pet.unequipAccessory("head")).toBe(false);
      expect(pet.unequipAccessory("tail")).toBe(false);
    });

    it("getEquippedAccessories returns a copy", () => {
      const pet = new Pet("p1", "Mochi");
      pet.equipAccessory(hat());

      const copy = pet.getEquippedAccessories() as Map<string, Accessory>;
      copy.delete("head");
      copy.set("neck", scarf());

      expect(pet.getAccessory("head")).toBeDefined();
      expect(pet.getAccessory("neck")).toBeUndefined();
    });
  });

  describe("recovery", () => {
    it("recordRecoveryDay does nothing unless the pet is passed out", () => {
      const pet = new Pet("p1", "Mochi");
      pet.recordRecoveryDay();

      expect(pet.getRecoveryStreakDays()).toBe(0);
    });

    it("recordRecoveryDay counts days while passed out", () => {
      const pet = passedOutPet();
      pet.recordRecoveryDay();
      pet.recordRecoveryDay();

      expect(pet.getRecoveryStreakDays()).toBe(2);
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

    it("does not revive before the required streak", () => {
      const pet = passedOutPet();
      for (let i = 0; i < RECOVERY_DAYS_REQUIRED - 1; i++) pet.recordRecoveryDay();

      expect(pet.recoverFromPassOut()).toBe(false);
      expect(pet.isPassedOut()).toBe(true);
      expect(pet.getRecoveryStreakDays()).toBe(RECOVERY_DAYS_REQUIRED - 1);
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

    it("rounds revived health down for odd maxHealth", () => {
      const pet = new Pet("p1", "Mochi", 7);
      pet.applyHealthChange(-7);
      for (let i = 0; i < RECOVERY_DAYS_REQUIRED; i++) pet.recordRecoveryDay();

      pet.recoverFromPassOut();
      expect(pet.getCurrentHealth()).toBe(3);
    });

    it("can take health changes again once revived", () => {
      const pet = passedOutPet();
      for (let i = 0; i < RECOVERY_DAYS_REQUIRED; i++) pet.recordRecoveryDay();
      pet.recoverFromPassOut();

      expect(pet.applyHealthChange(10)).toBe(true);
      expect(pet.getCurrentHealth()).toBe(60);
    });
  });

  describe("toData / restoreState", () => {
    it("toData returns health, coins and streak", () => {
      const pet = passedOutPet();
      pet.addCoins(40);
      pet.recordRecoveryDay();

      expect(pet.toData()).toEqual({
        currentHealth: 0,
        coins: 40,
        recoveryStreakDays: 1,
      });
    });

    it("round-trips through a new pet", () => {
      const original = new Pet("p1", "Mochi");
      original.applyHealthChange(-45);
      original.addCoins(120);

      const restored = new Pet("p1", "Mochi");
      restored.restoreState(original.toData());

      expect(restored.toData()).toEqual(original.toData());
      expect(restored.getState()).toBe(original.getState());
    });

    it("updates state after restoring health", () => {
      const pet = new Pet("p1", "Mochi");
      pet.restoreState({ currentHealth: 0 });

      expect(pet.isPassedOut()).toBe(true);
    });

    it("leaves fields that are not provided unchanged", () => {
      const pet = new Pet("p1", "Mochi");
      pet.addCoins(10);
      pet.restoreState({ currentHealth: 70 });

      expect(pet.getCurrentHealth()).toBe(70);
      expect(pet.getCoins()).toBe(10);
    });

    it("clamps restored health to [0, maxHealth]", () => {
      const pet = new Pet("p1", "Mochi");

      pet.restoreState({ currentHealth: 500 });
      expect(pet.getCurrentHealth()).toBe(100);

      pet.restoreState({ currentHealth: -20 });
      expect(pet.getCurrentHealth()).toBe(0);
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
    it("onTaskCompleted adds the task's reward coins and health", () => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-50);
      const task = new TestTask("t1", "Task", hoursFromNow(2), 35);

      pet.onTaskCompleted(task);

      expect(pet.getCoins()).toBe(35);
      expect(pet.getCurrentHealth()).toBe(50 + TASK_COMPLETION_HEALTH);
    });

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

    it("is updated when an attached task is completed", () => {
      const pet = new Pet("p1", "Mochi");
      pet.applyHealthChange(-30);
      const task = new TestTask("t1", "Task", hoursFromNow(2), 20);
      task.attachObserver(pet);

      task.markAsCompleted();

      expect(pet.getCoins()).toBe(20);
      expect(pet.getCurrentHealth()).toBe(70 + TASK_COMPLETION_HEALTH);
    });

    it("is updated when an attached task expires", () => {
      const pet = new Pet("p1", "Mochi");
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      task.attachObserver(pet);

      task.checkExpiration(hoursFromNow(2));

      expect(pet.getCurrentHealth()).toBe(100 - task.getHealthPenalty());
    });

    it("is charged when an attached ToDoTask is extended", () => {
      const pet = new Pet("p1", "Mochi");
      const task = new ToDoTask("t1", "Essay", hoursFromNow(1), true, 5);
      task.attachObserver(pet);

      task.requestDeadlineExtension(24);

      expect(pet.getCurrentHealth()).toBe(95);
    });
  });
});
