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
   * Skipped if that moment has already passed. Replaces any earlier reminder
   * for the same task.
   * @returns the notification id, or null if nothing was scheduled.
   */
  public async scheduleTaskReminder(
    task: Task,
    now: Date = new Date()
  ): Promise<string | null> {
    await this.cancelNotification(task.getTaskId());
    const at = new Date(
      task.getDeadline().getTime() - this.reminderMinutesBefore * MINUTE_MS
    );
    if (at <= now) return null;
    return this.track(
      task.getTaskId(),
      this.scheduler.schedule(
        "Task due soon",
        `"${task.getTitle()}" is due in ${this.reminderMinutesBefore} minutes.`,
        at
      )
    );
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
    const ids = this.scheduled.get(taskId);
    if (!ids) return;
    this.scheduled.delete(taskId);
    await Promise.all(ids.map((id) => this.scheduler.cancel(id).catch(() => {})));
  }

  // --- TaskObserver ---------------------------------------------------------

  public onTaskCompleted(task: Task): void {
    void this.cancelNotification(task.getTaskId());
  }

  /** Cancels pending reminders and tells the user right away. */
  public onTaskExpired(task: Task): void {
    void this.cancelNotification(task.getTaskId()).then(() =>
      this.scheduler
        .schedule(
          "Task missed",
          `"${task.getTitle()}" expired. Your pet lost some health.`,
          null
        )
        .catch(() => {})
    );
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
    pending: Promise<string>
  ): Promise<string | null> {
    try {
      const id = await pending;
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

/** The two notification calls this class needs. Swap in a fake for tests. */
export interface NotificationScheduler {
  /** Schedules at `date`, or right away when `date` is null. Resolves to an id. */
  schedule(title: string, body: string, date: Date | null): Promise<string>;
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
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
};

const MINUTE_MS = 60 * 1000;
