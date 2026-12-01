import type { Location } from "./Location";
import type { TaskObserver } from "./TaskObserver";

// ----------------------------------------------------------------------------
// 4. TASK HIERARCHY (ABSTRACT SUBJECT & SUBCLASSES)
// ----------------------------------------------------------------------------

export abstract class Task {
  private taskId: string;
  private title: string;
  protected dueDate: Date;
  private isCompleted: boolean;
  private rewardGranted: boolean;
  private isExpired: boolean;
  private baseRewardCoins: number;
  private observers: TaskObserver[];

  /** @throws Error on an empty id/title, invalid date, or negative reward. */
  constructor(
    taskId: string,
    title: string,
    dueDate: Date,
    baseRewardCoins: number = 20
  ) {
    assertNonEmpty(taskId, "taskId");
    assertNonEmpty(title, "title");
    assertValidDate(dueDate, "dueDate");
    if (!Number.isInteger(baseRewardCoins) || baseRewardCoins < 0) {
      throw new RangeError(`Invalid baseRewardCoins: ${baseRewardCoins}`);
    }
    this.taskId = taskId;
    this.title = title;
    this.dueDate = new Date(dueDate);
    this.baseRewardCoins = baseRewardCoins;
    this.isCompleted = false;
    this.rewardGranted = false;
    this.isExpired = false;
    this.observers = [];
  }

  // --- Observers ------------------------------------------------------------

  /** (Diagram: addObserver) */
  public attachObserver(observer: TaskObserver): void {
    if (!this.observers.includes(observer)) {
      this.observers.push(observer);
    }
  }

  /** (Diagram: removeObserver) */
  public detachObserver(observer: TaskObserver): void {
    const index = this.observers.indexOf(observer);
    if (index !== -1) this.observers.splice(index, 1);
  }

  /** Only the task itself decides when completion/expiry events happen. */
  protected notifyObservers(isSuccess: boolean): void {
    // Copy first so an observer detaching itself doesn't skip the next one.
    for (const observer of [...this.observers]) {
      if (isSuccess) observer.onTaskCompleted(this);
      else observer.onTaskExpired(this);
    }
  }

  // --- Completion -----------------------------------------------------------

  /**
   * Marks the task done. Observers are notified (reward paid) only the first
   * time, and never for a task that already expired, so un-checking and
   * re-checking can't farm coins and late completion earns nothing.
   * @returns true if the task changed from incomplete to complete.
   */
  public markAsCompleted(): boolean {
    if (this.isCompleted) return false;
    this.isCompleted = true;
    if (!this.rewardGranted && !this.isExpired) {
      this.rewardGranted = true;
      this.notifyObservers(true);
    }
    return true;
  }

  // --- Deadlines ------------------------------------------------------------

  public isOverdue(now: Date = new Date()): boolean {
    return !this.isCompleted && now > this.getDeadline();
  }

  // --- Rewards --------------------------------------------------------------

  public calculateRewardCoins(): number {
    return this.baseRewardCoins;
  }

  /** (Diagram: calculateHealthPenalty) */
  public getHealthPenalty(): number {
    return 15;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  // --- Getters --------------------------------------------------------------

  public getTaskId(): string {
    return this.taskId;
  }
  public getTitle(): string {
    return this.title;
  }
  /** A copy; changing it does not change the task. */
  public getDueDate(): Date {
    return new Date(this.dueDate);
  }
  public getIsCompleted(): boolean {
    return this.isCompleted;
  }
  public getIsExpired(): boolean {
    return this.isExpired;
  }
  public getRewardGranted(): boolean {
    return this.rewardGranted;
  }

  /**
   * The moment after which the task counts as missed. Defaults to the due
   * date; MeetingEvent uses the end of its check-in window.
   */
  public getDeadline(): Date {
    return new Date(this.dueDate);
  }

  // --- Observer helpers -----------------------------------------------------

  public hasObserver(observer: TaskObserver): boolean {
    return this.observers.includes(observer);
  }

  public getObservers(): readonly TaskObserver[] {
    return [...this.observers];
  }

  protected notifyExtended(healthCost: number): void {
    for (const observer of [...this.observers]) {
      observer.onTaskExtended?.(this, healthCost);
    }
  }

  // --- Un-completing and expiring -------------------------------------------

  /**
   * Un-checks the task. The reward already paid is kept, and completing it
   * again will not pay a second time.
   * @returns true if the task changed from complete to incomplete.
   */
  public markAsIncomplete(): boolean {
    if (!this.isCompleted) return false;
    this.isCompleted = false;
    return true;
  }

  /**
   * If the deadline has passed and the task is still incomplete, marks it
   * expired and notifies observers (the pet takes the penalty). Fires at most
   * once per task. Call this when the app opens/regains focus or on a timer
   * (User.checkExpirations() does it for every task).
   * @returns true if the task expired just now.
   */
  public checkExpiration(now: Date = new Date()): boolean {
    if (this.isExpired || !this.isOverdue(now)) return false;
    this.isExpired = true;
    this.notifyObservers(false);
    return true;
  }

  // --- Saving / loading -----------------------------------------------------

  public getProgress(): TaskProgress {
    return {
      isCompleted: this.isCompleted,
      rewardGranted: this.rewardGranted,
      isExpired: this.isExpired,
    };
  }

  /**
   * Loads saved progress WITHOUT notifying observers (loading a completed
   * task is not a new completion). Missing fields are left as they are.
   * A completed task is always treated as rewarded unless told otherwise.
   */
  public restoreState(state: Partial<TaskProgress>): void {
    if (state.isCompleted !== undefined) this.isCompleted = state.isCompleted;
    if (state.isExpired !== undefined) this.isExpired = state.isExpired;
    if (state.rewardGranted !== undefined) {
      this.rewardGranted = state.rewardGranted;
    } else if (state.isCompleted) {
      this.rewardGranted = true;
    }
  }
}

// ----------------------------------------------------------------------------
// MeetingEvent: completed only by checking in at the right place and time
// ----------------------------------------------------------------------------
export class MeetingEvent extends Task {
  private location: Location;
  private durationMinutes: number;
  private checkInWindowStart: Date;
  private checkInWindowEnd: Date;
  private checkingIn = false;

  /** @throws Error if the window ends before it starts or duration <= 0. */
  constructor(
    taskId: string,
    title: string,
    dueDate: Date,
    location: Location,
    durationMinutes: number,
    windowStart: Date,
    windowEnd: Date
  ) {
    super(taskId, title, dueDate, 50);
    assertValidDate(windowStart, "windowStart");
    assertValidDate(windowEnd, "windowEnd");
    if (windowStart > windowEnd) {
      throw new RangeError("windowStart must not be after windowEnd");
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      throw new RangeError(`Invalid durationMinutes: ${durationMinutes}`);
    }
    this.location = location;
    this.durationMinutes = durationMinutes;
    this.checkInWindowStart = new Date(windowStart);
    this.checkInWindowEnd = new Date(windowEnd);
  }

  /**
   * Completes the meeting if `now` is inside the check-in window and the
   * user is inside the geofence. After the window closes, the meeting expires
   * (once) instead.
   * @param accuracyMeters GPS accuracy from the device, widens the geofence.
   * @returns true if the check-in succeeded.
   */
  public checkIn(
    userLocation: Location,
    now: Date = new Date(),
    accuracyMeters: number = 0
  ): boolean {
    if (this.getIsCompleted()) return false;
    if (now > this.checkInWindowEnd) {
      this.checkExpiration(now);
      return false;
    }
    if (
      !this.isCheckInOpen(now) ||
      !this.isUserAtLocation(userLocation, accuracyMeters)
    ) {
      return false;
    }
    this.checkingIn = true;
    try {
      return this.markAsCompleted();
    } finally {
      this.checkingIn = false;
    }
  }

  public isUserAtLocation(userLocation: Location, accuracyMeters = 0): boolean {
    return this.location.contains(userLocation, accuracyMeters);
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getLocation(): Location {
    return this.location;
  }
  public getDurationMinutes(): number {
    return this.durationMinutes;
  }
  public getCheckInWindow(): { start: Date; end: Date } {
    return {
      start: new Date(this.checkInWindowStart),
      end: new Date(this.checkInWindowEnd),
    };
  }

  /** A meeting is missed once its check-in window closes. */
  public override getDeadline(): Date {
    return new Date(this.checkInWindowEnd);
  }

  public isCheckInOpen(now: Date = new Date()): boolean {
    return now >= this.checkInWindowStart && now <= this.checkInWindowEnd;
  }

  /** Meetings can only be completed through checkIn(). */
  public override markAsCompleted(): boolean {
    if (!this.checkingIn) return false;
    return super.markAsCompleted();
  }

  /** A check-in can't be undone. */
  public override markAsIncomplete(): boolean {
    return false;
  }
}

// ----------------------------------------------------------------------------
// ToDoTask: a regular task whose deadline can be pushed back for a cost
// ----------------------------------------------------------------------------
export class ToDoTask extends Task {
  private allowExtension: boolean;
  private extensionCostHealth: number;
  private maxExtensions: number;
  private extensionsUsed = 0;

  constructor(
    taskId: string,
    title: string,
    dueDate: Date,
    allowExtension: boolean = true,
    extensionCostHealth: number = 5,
    maxExtensions: number = 3
  ) {
    super(taskId, title, dueDate, 20);
    if (!Number.isFinite(extensionCostHealth) || extensionCostHealth < 0) {
      throw new RangeError(`Invalid extensionCostHealth: ${extensionCostHealth}`);
    }
    if (!Number.isInteger(maxExtensions) || maxExtensions < 0) {
      throw new RangeError(`Invalid maxExtensions: ${maxExtensions}`);
    }
    this.allowExtension = allowExtension;
    this.extensionCostHealth = extensionCostHealth;
    this.maxExtensions = maxExtensions;
  }

  /**
   * Pushes the due date back by `hours` and charges the pet
   * extensionCostHealth (through onTaskExtended).
   * @returns false (and changes nothing) if hours is not a positive number,
   * extensions are off, the limit is reached, or the task is done/expired.
   */
  public requestDeadlineExtension(hours: number): boolean {
    if (!Number.isFinite(hours) || hours <= 0 || !this.canExtend()) {
      return false;
    }
    this.dueDate = new Date(this.dueDate.getTime() + hours * HOUR_MS);
    this.extensionsUsed += 1;
    this.notifyExtended(this.extensionCostHealth);
    return true;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getExtensionCostHealth(): number {
    return this.extensionCostHealth;
  }
  public getExtensionsUsed(): number {
    return this.extensionsUsed;
  }
  public getExtensionsRemaining(): number {
    return this.allowExtension ? this.maxExtensions - this.extensionsUsed : 0;
  }

  /** Whether requestDeadlineExtension() would succeed right now. */
  public canExtend(): boolean {
    return (
      this.allowExtension &&
      !this.getIsCompleted() &&
      !this.getIsExpired() &&
      this.extensionsUsed < this.maxExtensions
    );
  }

  public override getProgress(): ToDoProgress {
    return { ...super.getProgress(), extensionsUsed: this.extensionsUsed };
  }

  public override restoreState(state: Partial<ToDoProgress>): void {
    super.restoreState(state);
    if (
      state.extensionsUsed !== undefined &&
      Number.isInteger(state.extensionsUsed) &&
      state.extensionsUsed >= 0
    ) {
      this.extensionsUsed = Math.min(state.extensionsUsed, this.maxExtensions);
    }
  }
}

// ----------------------------------------------------------------------------
// JointTask: shared by several users, completed when every participant is done
// ----------------------------------------------------------------------------
export class JointTask extends Task {
  private participantIds: string[];
  private groupMultiplier: number;
  private completedParticipantIds = new Set<string>();
  private finishing = false;

  /**
   * @throws Error if there are no participants or the multiplier is below 1.
   * Duplicate participant ids are removed.
   */
  constructor(
    taskId: string,
    title: string,
    dueDate: Date,
    participantIds: string[],
    groupMultiplier: number = 1.5
  ) {
    super(taskId, title, dueDate, 30);
    const unique = [...new Set(participantIds)];
    if (unique.length === 0) {
      throw new Error("A JointTask needs at least one participant");
    }
    unique.forEach((id) => assertNonEmpty(id, "participantId"));
    if (!Number.isFinite(groupMultiplier) || groupMultiplier < 1) {
      throw new RangeError(`Invalid groupMultiplier: ${groupMultiplier}`);
    }
    this.participantIds = unique;
    this.groupMultiplier = groupMultiplier;
  }

  /** (Diagram: verifyAllParticipantsPresent) */
  public verifyAllParticipantsAttended(): boolean {
    return this.participantIds.every((id) =>
      this.completedParticipantIds.has(id)
    );
  }

  public override calculateRewardCoins(): number {
    return Math.floor(super.calculateRewardCoins() * this.groupMultiplier);
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getParticipantIds(): string[] {
    return [...this.participantIds];
  }
  public getGroupMultiplier(): number {
    return this.groupMultiplier;
  }
  public isParticipant(userId: string): boolean {
    return this.participantIds.includes(userId);
  }
  public getCompletedParticipantIds(): string[] {
    return this.participantIds.filter((id) =>
      this.completedParticipantIds.has(id)
    );
  }
  public hasParticipantFinished(userId: string): boolean {
    return this.completedParticipantIds.has(userId);
  }

  /**
   * Records that one participant finished their part. When the last one
   * does, the task completes and every attached observer is rewarded.
   * @returns false if userId isn't a participant, already finished, or the
   * task is already complete/expired.
   */
  public markParticipantDone(userId: string): boolean {
    if (
      !this.isParticipant(userId) ||
      this.completedParticipantIds.has(userId) ||
      this.getIsCompleted() ||
      this.getIsExpired()
    ) {
      return false;
    }
    this.completedParticipantIds.add(userId);
    if (this.verifyAllParticipantsAttended()) {
      this.finishing = true;
      try {
        super.markAsCompleted();
      } finally {
        this.finishing = false;
      }
    }
    return true;
  }

  /** Undoes one participant's "done" while the task is still open. */
  public unmarkParticipantDone(userId: string): boolean {
    if (this.getIsCompleted()) return false;
    return this.completedParticipantIds.delete(userId);
  }

  /** Joint tasks complete only through markParticipantDone(). */
  public override markAsCompleted(): boolean {
    if (!this.finishing) return false;
    return super.markAsCompleted();
  }

  /** Once everyone is done the task stays done. */
  public override markAsIncomplete(): boolean {
    return false;
  }

  public override getProgress(): JointProgress {
    return {
      ...super.getProgress(),
      completedParticipantIds: this.getCompletedParticipantIds(),
    };
  }

  public override restoreState(state: Partial<JointProgress>): void {
    super.restoreState(state);
    if (state.completedParticipantIds) {
      this.completedParticipantIds = new Set(
        state.completedParticipantIds.filter((id) => this.isParticipant(id))
      );
    }
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the classes above)
// ============================================================================

/**
 * Everything about a task's progress that has to survive a save/load or a
 * UI-state round trip. Get it with getProgress(), put it back with
 * restoreState().
 */
export type TaskProgress = {
  isCompleted: boolean;
  /** The completion reward has been paid. Stays true if the task is un-checked. */
  rewardGranted: boolean;
  /** The deadline passed while incomplete and the penalty was applied. */
  isExpired: boolean;
};

export type ToDoProgress = TaskProgress & { extensionsUsed: number };

export type JointProgress = TaskProgress & { completedParticipantIds: string[] };

const HOUR_MS = 60 * 60 * 1000;

const assertNonEmpty = (value: string, field: string) => {
  if (!value || !value.trim()) throw new Error(`${field} must not be empty`);
};

const assertValidDate = (value: Date, field: string) => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error(`${field} must be a valid Date`);
  }
};
