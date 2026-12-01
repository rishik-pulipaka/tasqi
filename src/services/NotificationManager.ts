import * as Notifications from "expo-notifications";
import { MeetingEvent, type Task } from "../models/Task";
import type { TaskReminderService } from "../models/User";

/**
 * Schedules task reminders and reacts to task events. Pass one to the User
 * constructor and it is attached to every task automatically.
 *
 * Observer callbacks are synchronous, so the async notification calls run in
 * the background; failures (no permission, no native module) are swallowed
 * so a notification can never break a task action.
 */
export class NotificationManager implements TaskReminderService {
  private pushToken: string;
  private scheduler: NotificationScheduler;
  private reminderMinutesBefore: number;
  /** taskId -> scheduled notification ids */
  private scheduled = new Map<string, string[]>();
  /** taskId -> time (ms) of its "due soon" reminder, so repeat calls are skipped */
  private reminderAt = new Map<string, number>();
  /** id of the repeating daily check-in reminder, if scheduled */
  private dailyCheckInId: string | null = null;
  /** Turned off from the Settings screen ("Task reminders" switch). */
  private taskRemindersEnabled = true;

  constructor(
    pushToken: string,
    scheduler: NotificationScheduler = expoNotificationScheduler,
    reminderMinutesBefore: number = 30
  ) {
    this.pushToken = pushToken;
    this.scheduler = scheduler;
    this.reminderMinutesBefore = Math.max(0, reminderMinutesBefore);
  }

  /**
   * Reminds the user `reminderMinutesBefore` minutes before the deadline.
   * Skipped if the task is completed or that moment has already passed.
   * Safe to call again for the same task (the User is rebuilt often): if a
   * reminder for the same time already exists nothing new is scheduled, and
   * if the deadline moved the old reminder is replaced.
   * @returns the notification id, or null if nothing was scheduled.
   */
  public async scheduleTaskReminder(
    task: Task,
    now: Date = new Date()
  ): Promise<string | null> {
    const taskId = task.getTaskId();
    const at = new Date(
      task.getDeadline().getTime() - this.reminderMinutesBefore * MINUTE_MS
    );
    if (!this.taskRemindersEnabled || task.getIsCompleted() || at <= now) {
      await this.cancelNotification(taskId);
      return null;
    }
    if (this.reminderAt.get(taskId) === at.getTime()) {
      return this.scheduled.get(taskId)?.[0] ?? null;
    }
    // cancelNotification clears reminderAt right away, before its first await,
    // so the new time is recorded after starting it.
    const cancelled = this.cancelNotification(taskId);
    this.reminderAt.set(taskId, at.getTime());
    await cancelled;
    return this.track(
      taskId,
      this.scheduler.schedule(
        "Task due soon",
        `"${task.getTitle()}" is due in ${this.reminderMinutesBefore} minutes.`,
        at
      ),
      // Cancelled or moved while this one was being scheduled? Then drop it.
      () => this.reminderAt.get(taskId) === at.getTime()
    );
  }

  /**
   * Turns "due soon" reminders on or off. Turning them off cancels every
   * reminder already scheduled; turning them back on schedules nothing by
   * itself, the next scheduleTaskReminder() call for each task does that.
   */
  public setTaskRemindersEnabled(on: boolean): void {
    this.taskRemindersEnabled = on;
    if (!on) {
      for (const taskId of [...this.scheduled.keys(), ...this.reminderAt.keys()]) {
        void this.cancelNotification(taskId);
      }
    }
  }

  public getTaskRemindersEnabled(): boolean {
    return this.taskRemindersEnabled;
  }

  /**
   * Repeating reminder every day at `hour`:`minute` to open the app and
   * check in on the pet. Replaces any earlier daily reminder.
   * @returns the notification id, or null if scheduling failed.
   */
  public async scheduleDailyCheckIn(
    hour: number = 9,
    minute: number = 0
  ): Promise<string | null> {
    if (this.dailyCheckInId) {
      await this.scheduler.cancel(this.dailyCheckInId).catch(() => {});
      this.dailyCheckInId = null;
    }
    try {
      this.dailyCheckInId = await this.scheduler.scheduleDaily(
        "Check in on Tasqi",
        "See today's tasks and how your pet is doing.",
        hour,
        minute
      );
      return this.dailyCheckInId;
    } catch {
      return null;
    }
  }

  /**
   * Tells the user to leave `travelMinutes` before the check-in window opens.
   * @returns the notification id, or null if that moment has passed.
   */
  public async sendTimeToLeaveAlert(
    event: MeetingEvent,
    travelMinutes: number,
    now: Date = new Date()
  ): Promise<string | null> {
    const start = event.getCheckInWindow().start;
    const at = new Date(start.getTime() - Math.max(0, travelMinutes) * MINUTE_MS);
    if (at <= now) return null;
    const place = event.getLocation().getAddressName() || "your meeting";
    return this.track(
      event.getTaskId(),
      this.scheduler.schedule(
        "Time to leave",
        `Leave now to reach ${place} for "${event.getTitle()}".`,
        at
      )
    );
  }

  /** Cancels every scheduled notification for the task. */
  public async cancelNotification(taskId: string): Promise<void> {
    this.reminderAt.delete(taskId);
    const ids = this.scheduled.get(taskId);
    if (!ids) return;
    this.scheduled.delete(taskId);
    await Promise.all(ids.map((id) => this.scheduler.cancel(id).catch(() => {})));
  }

  /** Stops the daily check-in reminder, if one is scheduled. */
  public async cancelDailyCheckIn(): Promise<void> {
    const id = this.dailyCheckInId;
    if (!id) return;
    this.dailyCheckInId = null;
    await this.scheduler.cancel(id).catch(() => {});
  }

  public hasDailyCheckIn(): boolean {
    return this.dailyCheckInId !== null;
  }

  // --- TaskObserver ---------------------------------------------------------

  public onTaskCompleted(task: Task): void {
    void this.cancelNotification(task.getTaskId());
  }

  /** The deadline passed, so its reminder is no longer needed. */
  public onTaskExpired(task: Task): void {
    void this.cancelNotification(task.getTaskId());
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getPushToken(): string {
    return this.pushToken;
  }

  /** Notification ids currently scheduled for a task. */
  public getScheduledIds(taskId: string): string[] {
    return [...(this.scheduled.get(taskId) ?? [])];
  }

  /** The deadline moved, so move the reminder with it. */
  public onTaskExtended(task: Task): void {
    void this.scheduleTaskReminder(task);
  }

  private async track(
    taskId: string,
    pending: Promise<string>,
    stillWanted: () => boolean = () => true
  ): Promise<string | null> {
    try {
      const id = await pending;
      if (!stillWanted()) {
        await this.scheduler.cancel(id).catch(() => {});
        return null;
      }
      this.scheduled.set(taskId, [...(this.scheduled.get(taskId) ?? []), id]);
      return id;
    } catch {
      return null;
    }
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the class above)
// ============================================================================

/** The notification calls this class needs. Swap in a fake for tests. */
export interface NotificationScheduler {
  /** Schedules at `date`, or right away when `date` is null. Resolves to an id. */
  schedule(title: string, body: string, date: Date | null): Promise<string>;
  /** Schedules a notification that repeats every day at hour:minute. */
  scheduleDaily(
    title: string,
    body: string,
    hour: number,
    minute: number
  ): Promise<string>;
  cancel(notificationId: string): Promise<void>;
}

/** Default scheduler: local notifications through expo-notifications. */
export const expoNotificationScheduler: NotificationScheduler = {
  schedule: (title, body, date) =>
    Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: date
        ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date }
        : null,
    }),
  scheduleDaily: (title, body, hour, minute) =>
    Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    }),
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
};

const MINUTE_MS = 60 * 1000;
