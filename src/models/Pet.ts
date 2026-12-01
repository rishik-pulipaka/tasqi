import type { Accessory } from "./Item";
import type { Task } from "./Task";
import type { TaskObserver } from "./TaskObserver";

// ----------------------------------------------------------------------------
// 3. VIRTUAL PET MODEL (IMPLEMENTS OBSERVER)
// ----------------------------------------------------------------------------
export enum PetState {
  HYPED = "HYPED", // 95 - 100% Health
  REGULAR = "REGULAR", // 66 - 94% Health
  SAD = "SAD", // 40 - 65% Health
  DYING = "DYING", // 1 - 39% Health
  DEAD_PASSED_OUT = "DEAD_PASSED_OUT", // 0% Health
}

export class Pet implements TaskObserver {
  private petId: string;
  private name: string;
  private currentHealth: number;
  private maxHealth: number;
  private state: PetState;
  private coins: number;
  private recoveryStreakDays: number;
  private equippedAccessories: Map<string, Accessory>;

  /** @throws RangeError if maxHealth is not a positive finite number. */
  constructor(petId: string, name: string, maxHealth: number = 100) {
    if (!Number.isFinite(maxHealth) || maxHealth <= 0) {
      throw new RangeError(`Invalid maxHealth: ${maxHealth}`);
    }
    this.petId = petId;
    this.name = name;
    this.maxHealth = maxHealth;
    this.currentHealth = maxHealth;
    this.state = PetState.REGULAR;
    this.coins = 0;
    this.recoveryStreakDays = 0;
    this.equippedAccessories = new Map<string, Accessory>();
    this.checkStateTransition();
  }

  /**
   * (Diagram: updateHealth)
   * Changes health by `amount`, clamped to [0, maxHealth].
   * Does nothing while the pet is passed out (use recoverFromPassOut) or if
   * `amount` is not a finite number.
   * @returns true if health changed.
   */
  public applyHealthChange(amount: number): boolean {
    if (!Number.isFinite(amount) || this.isPassedOut()) return false;
    const next = Math.min(
      this.maxHealth,
      Math.max(0, this.currentHealth + amount)
    );
    if (next === this.currentHealth) return false;
    this.currentHealth = next;
    this.checkStateTransition();
    return true;
  }

  /** (Diagram: updatePetState) */
  public checkStateTransition(): void {
    const healthPercentage = (this.currentHealth / this.maxHealth) * 100;

    if (healthPercentage === 0) {
      this.state = PetState.DEAD_PASSED_OUT;
    } else if (healthPercentage < 40) {
      this.state = PetState.DYING;
    } else if (healthPercentage < 66) {
      this.state = PetState.SAD;
    } else if (healthPercentage < 95) {
      this.state = PetState.REGULAR;
    } else {
      this.state = PetState.HYPED;
    }
  }

  /**
   * (Diagram: incrementCoins)
   * @returns false (and changes nothing) unless amount is a positive integer.
   */
  public addCoins(amount: number): boolean {
    if (!isPositiveInt(amount)) return false;
    this.coins += amount;
    return true;
  }

  /**
   * Spends `amount` coins. 0 is allowed (free items).
   * @returns false (and changes nothing) if amount is negative, not an
   * integer, or more than the pet has.
   */
  public deductCoins(amount: number): boolean {
    if (!Number.isInteger(amount) || amount < 0 || amount > this.coins) {
      return false;
    }
    this.coins -= amount;
    return true;
  }

  /**
   * Puts the accessory in its slot, replacing whatever was there.
   * Does not check ownership; call User.equipAccessory() from the UI instead.
   */
  public equipAccessory(acc: Accessory): void {
    this.equippedAccessories.set(acc.getSlot(), acc);
  }

  /** @returns true if something was in that slot. */
  public unequipAccessory(slot: string): boolean {
    return this.equippedAccessories.delete(slot);
  }

  /**
   * Brings a passed-out pet back at 50% health once it has
   * RECOVERY_DAYS_REQUIRED successful days in a row.
   * @returns true if the pet was revived.
   */
  public recoverFromPassOut(): boolean {
    if (
      !this.isPassedOut() ||
      this.recoveryStreakDays < RECOVERY_DAYS_REQUIRED
    ) {
      return false;
    }
    this.currentHealth = Math.floor(this.maxHealth * 0.5);
    this.recoveryStreakDays = 0;
    this.checkStateTransition();
    return true;
  }

  // Observer Callbacks
  public onTaskCompleted(task: Task): void {
    this.addCoins(task.calculateRewardCoins());
    this.applyHealthChange(TASK_COMPLETION_HEALTH);
  }

  public onTaskExpired(task: Task): void {
    this.applyHealthChange(-task.getHealthPenalty());
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  // --- Getters --------------------------------------------------------------

  public getPetId(): string {
    return this.petId;
  }
  public getName(): string {
    return this.name;
  }
  public getCurrentHealth(): number {
    return this.currentHealth;
  }
  public getMaxHealth(): number {
    return this.maxHealth;
  }
  /** Health as a whole-number percentage (0-100), for display. */
  public getHealthPercentage(): number {
    return Math.round((this.currentHealth / this.maxHealth) * 100);
  }
  public getState(): PetState {
    return this.state;
  }
  public isPassedOut(): boolean {
    return this.state === PetState.DEAD_PASSED_OUT;
  }
  public getCoins(): number {
    return this.coins;
  }
  public getRecoveryStreakDays(): number {
    return this.recoveryStreakDays;
  }

  public getAccessory(slot: string): Accessory | undefined {
    return this.equippedAccessories.get(slot);
  }

  /** A copy, keyed by slot. */
  public getEquippedAccessories(): ReadonlyMap<string, Accessory> {
    return new Map(this.equippedAccessories);
  }

  // --- Recovery streak ------------------------------------------------------

  /**
   * Counts one successful day toward reviving a passed-out pet.
   * Called by User.closeDay(). Does nothing if the pet is not passed out.
   */
  public recordRecoveryDay(): void {
    if (!this.isPassedOut()) return;
    this.recoveryStreakDays += 1;
  }

  /** Called when a day is missed; recovery has to start over. */
  public resetRecoveryStreak(): void {
    this.recoveryStreakDays = 0;
  }

  // --- Extra observer callback ----------------------------------------------

  public onTaskExtended(_task: Task, healthCost: number): void {
    this.applyHealthChange(-healthCost);
  }

  // --- Saving / loading -----------------------------------------------------

  /** Plain data for saving. Accessories are saved with the user's inventory. */
  public toData(): PetData {
    return {
      currentHealth: this.currentHealth,
      coins: this.coins,
      recoveryStreakDays: this.recoveryStreakDays,
    };
  }

  /** Loads saved data (e.g. from the server). Invalid values are ignored. */
  public restoreState(data: Partial<PetData>): void {
    if (
      data.currentHealth !== undefined &&
      Number.isFinite(data.currentHealth)
    ) {
      this.currentHealth = Math.min(
        this.maxHealth,
        Math.max(0, data.currentHealth)
      );
    }
    if (
      data.coins !== undefined &&
      Number.isInteger(data.coins) &&
      data.coins >= 0
    ) {
      this.coins = data.coins;
    }
    if (
      data.recoveryStreakDays !== undefined &&
      Number.isInteger(data.recoveryStreakDays) &&
      data.recoveryStreakDays >= 0
    ) {
      this.recoveryStreakDays = data.recoveryStreakDays;
    }
    this.checkStateTransition();
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the class above)
// ============================================================================

/** Plain, serializable pet data for saving to the server / restoring. */
export type PetData = {
  currentHealth: number;
  coins: number;
  recoveryStreakDays: number;
};

/** Health gained when a task is completed. */
export const TASK_COMPLETION_HEALTH = 10;
/** Successful days in a row needed to revive a passed-out pet. */
export const RECOVERY_DAYS_REQUIRED = 3;

const isPositiveInt = (n: number) => Number.isInteger(n) && n > 0;
