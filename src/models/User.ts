import { dayKey } from "../utils/dates";
import { Accessory, FreeBeDay, Theme, type Item } from "./Item";
import type { Location } from "./Location";
import type { Pet } from "./Pet";
import { JointTask, MeetingEvent, type Task } from "./Task";
import type { TaskObserver } from "./TaskObserver";

// ----------------------------------------------------------------------------
// 6. USER MODEL
// ----------------------------------------------------------------------------

export class User implements TaskObserver {
  private userId: string;
  private username: string;
  private email: string;
  private currentStreak: number;
  private lastClosedDay: string | null;
  private currentLocation: Location;
  private locationAccuracyMeters: number;
  private pet: Pet;
  private tasks: Task[];
  private inventory: Item[];
  private friends: User[];
  private protectedDays: Set<string>;
  private activeThemeKey: string | null;
  private reminders?: TaskReminderService;

  /**
   * @param email may be "" until the user signs in; otherwise it must look
   *   like an email address.
   * @param reminders optional NotificationManager. When given, it is attached
   *   to every task and reminders are scheduled/cancelled automatically.
   * @throws Error on an empty userId/username or a malformed email.
   */
  constructor(
    userId: string,
    username: string,
    email: string,
    pet: Pet,
    location: Location,
    reminders?: TaskReminderService
  ) {
    if (!userId || !userId.trim()) throw new Error("userId must not be empty");
    if (!username || !username.trim()) {
      throw new Error("username must not be empty");
    }
    if (email && !EMAIL_PATTERN.test(email)) {
      throw new Error(`Invalid email: ${email}`);
    }
    this.userId = userId;
    this.username = username;
    this.email = email;
    this.pet = pet;
    this.currentLocation = location;
    this.locationAccuracyMeters = 0;
    this.currentStreak = 0;
    this.lastClosedDay = null;
    this.tasks = [];
    this.inventory = [];
    this.friends = [];
    this.protectedDays = new Set();
    this.activeThemeKey = null;
    this.reminders = reminders;
  }

  // --- Tasks ----------------------------------------------------------------

  /**
   * Adds the task and subscribes this user (and the reminder service, if
   * any) to it.
   * @returns false if a task with the same id already exists, or it's a
   * JointTask this user isn't a participant of.
   */
  public addTask(task: Task): boolean {
    if (this.getTask(task.getTaskId())) return false;
    if (task instanceof JointTask && !task.isParticipant(this.userId)) {
      return false;
    }
    task.attachObserver(this);
    this.tasks.push(task);
    if (this.reminders) {
      task.attachObserver(this.reminders);
      if (!task.getIsCompleted() && !task.getIsExpired()) {
        this.reminders.scheduleTaskReminder(task);
      }
    }
    return true;
  }

  /**
   * (Diagram: removeTaskOfId)
   * Removes the task, unsubscribes from it, and cancels its reminder, so a
   * removed task can never reward or hurt the pet.
   * @returns false if no task has that id.
   */
  public removeTask(taskId: string): boolean {
    const index = this.tasks.findIndex((t) => t.getTaskId() === taskId);
    if (index === -1) return false;
    const [task] = this.tasks.splice(index, 1);
    task.detachObserver(this);
    if (this.reminders) {
      task.detachObserver(this.reminders);
      this.reminders.cancelNotification(taskId);
    }
    return true;
  }

  /** (Diagram: getTaskOfId) */
  public getTask(taskId: string): Task | undefined {
    return this.tasks.find((t) => t.getTaskId() === taskId);
  }

  /** Tasks that still need doing: not completed and not expired. */
  public getPendingTasks(): Task[] {
    return this.tasks.filter((t) => !t.getIsCompleted() && !t.getIsExpired());
  }

  // --- Friends --------------------------------------------------------------

  /**
   * Makes the two users friends with each other. Users are compared by id,
   * so two User objects for the same person count as the same friend.
   * @returns false if it's this user or they're already friends.
   */
  public addFriend(friend: User): boolean {
    if (friend.getUserId() === this.userId) return false;
    if (this.isFriend(friend.getUserId())) return false;
    this.friends.push(friend);
    if (!friend.isFriend(this.userId)) friend.friends.push(this);
    return true;
  }

  // --- Meetings -------------------------------------------------------------

  public checkInToMeeting(eventId: string, now: Date = new Date()): boolean {
    const task = this.getTask(eventId);
    if (task instanceof MeetingEvent) {
      return task.checkIn(this.currentLocation, now, this.locationAccuracyMeters);
    }
    return false;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  // --- Profile --------------------------------------------------------------

  public getUserId(): string {
    return this.userId;
  }
  public getUsername(): string {
    return this.username;
  }
  public getEmail(): string {
    return this.email;
  }
  public getPet(): Pet {
    return this.pet;
  }
  public getCurrentLocation(): Location {
    return this.currentLocation;
  }

  /**
   * @param accuracyMeters `coords.accuracy` from expo-location; used to widen
   *   meeting geofences during check-in.
   */
  public setLocation(loc: Location, accuracyMeters: number = 0): void {
    this.currentLocation = loc;
    this.locationAccuracyMeters =
      Number.isFinite(accuracyMeters) && accuracyMeters > 0 ? accuracyMeters : 0;
  }

  // --- Task helpers ---------------------------------------------------------

  /** A copy of the task list, in the order tasks were added. */
  public getTasks(): Task[] {
    return [...this.tasks];
  }

  /**
   * The one call the UI needs for a checkbox. Routes to the right method:
   * JointTask -> markParticipantDone(this user); MeetingEvent -> refused
   * (use checkInToMeeting); anything else -> markAsCompleted().
   * @returns true if something changed.
   */
  public completeTask(taskId: string): boolean {
    const task = this.getTask(taskId);
    if (!task) return false;
    if (task instanceof JointTask) return task.markParticipantDone(this.userId);
    if (task instanceof MeetingEvent) return false;
    return task.markAsCompleted();
  }

  /** Un-checks a task (or this user's part of a JointTask). */
  public uncompleteTask(taskId: string): boolean {
    const task = this.getTask(taskId);
    if (!task) return false;
    if (task instanceof JointTask) {
      return task.unmarkParticipantDone(this.userId);
    }
    return task.markAsIncomplete();
  }

  /** Flips a task between done and not done. */
  public toggleTask(taskId: string): boolean {
    const task = this.getTask(taskId);
    if (!task) return false;
    const done =
      task instanceof JointTask
        ? task.hasParticipantFinished(this.userId)
        : task.getIsCompleted();
    return done ? this.uncompleteTask(taskId) : this.completeTask(taskId);
  }

  /**
   * Expires every task whose deadline has passed. Call on app open / focus.
   * @returns the tasks that expired just now (e.g. to show "you missed X").
   */
  public checkExpirations(now: Date = new Date()): Task[] {
    return this.tasks.filter((t) => t.checkExpiration(now));
  }

  // --- TaskObserver: the user forwards task events to the pet ---------------

  public onTaskCompleted(task: Task): void {
    this.pet.onTaskCompleted(task);
  }

  /** A task missed on a FreeBeDay-protected day doesn't hurt the pet. */
  public onTaskExpired(task: Task): void {
    if (this.isDayProtected(task.getDeadline())) return;
    this.pet.onTaskExpired(task);
  }

  public onTaskExtended(task: Task, healthCost: number): void {
    this.pet.onTaskExtended(task, healthCost);
  }

  // --- Inventory ------------------------------------------------------------

  public getInventory(): Item[] {
    return [...this.inventory];
  }

  public ownsItem(itemId: string): boolean {
    return this.inventory.some((i) => i.getItemId() === itemId);
  }

  /** How many of an item the user has (useful for stacked FreeBeDays). */
  public countItem(itemId: string): number {
    return this.inventory.filter((i) => i.getItemId() === itemId).length;
  }

  /**
   * Adds an item. Consumables stack; anything else can only be owned once.
   * Normally called by Shop.purchaseItem().
   * @returns false if it's a non-consumable the user already owns.
   */
  public addItemToInventory(item: Item): boolean {
    if (!item.isConsumable() && this.ownsItem(item.getItemId())) return false;
    this.inventory.push(item);
    return true;
  }

  /**
   * Removes one copy of the item. Unequips/deactivates it if it was in use.
   * @returns the removed item, or undefined if the user didn't have it.
   */
  public removeItemFromInventory(itemId: string): Item | undefined {
    const index = this.inventory.findIndex((i) => i.getItemId() === itemId);
    if (index === -1) return undefined;
    const [item] = this.inventory.splice(index, 1);
    if (!this.ownsItem(itemId)) {
      if (
        item instanceof Accessory &&
        this.pet.getAccessory(item.getSlot()) === item
      ) {
        this.pet.unequipAccessory(item.getSlot());
      }
      if (item instanceof Theme && this.activeThemeKey === item.getThemeKey()) {
        this.activeThemeKey = null;
      }
    }
    return item;
  }

  /**
   * Puts an owned accessory on the pet, replacing whatever is in its slot.
   * @returns false if the user doesn't own it or it isn't an accessory.
   */
  public equipAccessory(itemId: string): boolean {
    const item = this.inventory.find((i) => i.getItemId() === itemId);
    if (!(item instanceof Accessory)) return false;
    this.pet.equipAccessory(item);
    return true;
  }

  public unequipAccessory(slot: string): boolean {
    return this.pet.unequipAccessory(slot);
  }

  /**
   * Activates an owned theme, or pass null to go back to the default.
   * @returns false if the user doesn't own a theme with that id.
   */
  public setActiveTheme(itemId: string | null): boolean {
    if (itemId === null) {
      this.activeThemeKey = null;
      return true;
    }
    const item = this.inventory.find((i) => i.getItemId() === itemId);
    if (!(item instanceof Theme)) return false;
    this.activeThemeKey = item.getThemeKey();
    return true;
  }

  public getActiveThemeKey(): string | null {
    return this.activeThemeKey;
  }

  // --- FreeBeDays -----------------------------------------------------------

  /**
   * Uses one FreeBeDay from the inventory to protect `startDate` (and the
   * following days, if the pass covers more than one). On protected days,
   * missed tasks don't hurt the pet and the streak isn't reset.
   * @returns false if the user has no FreeBeDay or startDate is already protected.
   */
  public useFreeBeDay(startDate: Date = new Date()): boolean {
    if (this.isDayProtected(startDate)) return false;
    const pass = this.inventory.find(
      (i): i is FreeBeDay => i instanceof FreeBeDay
    );
    if (!pass) return false;
    this.removeItemFromInventory(pass.getItemId());
    for (let i = 0; i < pass.getInactiveDaysProtected(); i++) {
      const day = new Date(startDate);
      day.setDate(day.getDate() + i);
      this.protectedDays.add(dayKey(day));
    }
    return true;
  }

  public isDayProtected(date: Date): boolean {
    return this.protectedDays.has(dayKey(date));
  }

  /** Protected days as "YYYY-MM-DD" keys, sorted. */
  public getProtectedDays(): string[] {
    return [...this.protectedDays].sort();
  }

  // --- Friend helpers -------------------------------------------------------

  public getFriends(): User[] {
    return [...this.friends];
  }

  public isFriend(userId: string): boolean {
    return this.friends.some((f) => f.getUserId() === userId);
  }

  /** Removes the friendship on both sides. @returns false if not friends. */
  public removeFriend(userId: string): boolean {
    const index = this.friends.findIndex((f) => f.getUserId() === userId);
    if (index === -1) return false;
    const [friend] = this.friends.splice(index, 1);
    const back = friend.friends.findIndex((f) => f.getUserId() === this.userId);
    if (back !== -1) friend.friends.splice(back, 1);
    return true;
  }

  // --- Streak ---------------------------------------------------------------

  public getCurrentStreak(): number {
    return this.currentStreak;
  }

  /** The last day passed to closeDay(), as "YYYY-MM-DD", or null. */
  public getLastClosedDay(): string | null {
    return this.lastClosedDay;
  }

  /**
   * Settles a finished day. Call once per day, e.g. on the first app open of
   * a new day, for each day since getLastClosedDay().
   *
   * - Every task due that day done, and at least one: streak +1, and a
   *   passed-out pet gets one recovery day.
   * - Otherwise, if the day is FreeBeDay-protected: nothing changes.
   * - Otherwise: streak back to 0 and pet recovery starts over.
   *
   * Days can only be closed in order; closing the same or an earlier day
   * again returns "ALREADY_CLOSED".
   */
  public closeDay(day: Date): DayResult {
    const key = dayKey(day);
    if (this.lastClosedDay !== null && key <= this.lastClosedDay) {
      return "ALREADY_CLOSED";
    }
    this.lastClosedDay = key;

    const dueThatDay = this.tasks.filter(
      (t) => dayKey(t.getDueDate()) === key
    );
    const allDone =
      dueThatDay.length > 0 && dueThatDay.every((t) => t.getIsCompleted());

    if (allDone) {
      this.currentStreak += 1;
      this.pet.recordRecoveryDay();
      return "STREAK_EXTENDED";
    }
    if (this.protectedDays.has(key)) return "PROTECTED";

    this.currentStreak = 0;
    this.pet.resetRecoveryStreak();
    return "STREAK_RESET";
  }

  // --- Saving / loading -----------------------------------------------------

  /** Progress that isn't stored on tasks, the pet, or the inventory. */
  public toData(): UserData {
    return {
      currentStreak: this.currentStreak,
      lastClosedDay: this.lastClosedDay,
      protectedDays: this.getProtectedDays(),
      activeThemeKey: this.activeThemeKey,
    };
  }

  public restoreState(data: Partial<UserData>): void {
    if (
      data.currentStreak !== undefined &&
      Number.isInteger(data.currentStreak) &&
      data.currentStreak >= 0
    ) {
      this.currentStreak = data.currentStreak;
    }
    if (data.lastClosedDay !== undefined) this.lastClosedDay = data.lastClosedDay;
    if (data.protectedDays) this.protectedDays = new Set(data.protectedDays);
    if (data.activeThemeKey !== undefined) {
      this.activeThemeKey = data.activeThemeKey;
    }
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the class above)
// ============================================================================

/**
 * Anything that wants to schedule/cancel reminders for a user's tasks.
 * NotificationManager implements this; tests can pass a fake.
 */
export interface TaskReminderService extends TaskObserver {
  scheduleTaskReminder(task: Task): unknown;
  cancelNotification(taskId: string): unknown;
}

/** What happened when a day was closed with User.closeDay(). */
export type DayResult =
  | "STREAK_EXTENDED"
  | "PROTECTED"
  | "STREAK_RESET"
  | "ALREADY_CLOSED";

/** Plain, serializable user progress for saving / restoring. */
export type UserData = {
  currentStreak: number;
  lastClosedDay: string | null;
  protectedDays: string[];
  activeThemeKey: string | null;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
