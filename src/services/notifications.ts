import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { NotificationManager } from "./NotificationManager";

// ----------------------------------------------------------------------------
// APP-WIDE NOTIFICATIONS
// One NotificationManager for the whole app. runWithUser() builds a new User
// every minute, so the manager has to outlive those Users to remember which
// reminders it already scheduled (otherwise every rebuild adds duplicates).
// ----------------------------------------------------------------------------

/** Local notifications only for now, so there is no push token yet. */
export const notificationManager = new NotificationManager("");

/** The two switches on the Settings screen. */
export type NotificationSettings = {
  /** "Notifications": off silences everything, including the daily check-in. */
  enabled: boolean;
  /** "Task reminders": the 30-minute "due soon" reminders. */
  taskReminders: boolean;
};

export const defaultNotificationSettings: NotificationSettings = {
  enabled: true,
  taskReminders: true,
};

let ready = false;
let setupPromise: Promise<boolean> | null = null;
let settings: NotificationSettings = defaultNotificationSettings;

/**
 * Applies the Settings switches. Safe to call before setup has finished;
 * setup then uses these settings. Task reminders that are turned back on are
 * scheduled again on the next runWithUser() call.
 */
export async function applyNotificationSettings(
  next: NotificationSettings
): Promise<void> {
  settings = next;
  notificationManager.setTaskRemindersEnabled(next.enabled && next.taskReminders);
  if (!ready) return;
  if (!next.enabled) await notificationManager.cancelDailyCheckIn();
  else if (!notificationManager.hasDailyCheckIn()) {
    await notificationManager.scheduleDailyCheckIn();
  }
}

/**
 * The manager to pass to runWithUser(), or undefined until setup has
 * finished (or if notifications aren't allowed / supported). Waiting stops
 * reminders from being scheduled and then wiped by the startup cleanup.
 */
export function activeReminders(): NotificationManager | undefined {
  return ready ? notificationManager : undefined;
}

/**
 * Asks for permission, clears reminders left over from the last time the app
 * ran (the manager forgets them when the app closes), and schedules the daily
 * check-in (unless notifications are switched off in Settings). Runs once;
 * later calls return the same result.
 * @returns true if notifications are ready to use.
 */
export function setupNotifications(): Promise<boolean> {
  setupPromise ??= setup();
  return setupPromise;
}

async function setup(): Promise<boolean> {
  // expo-notifications doesn't support scheduling on web.
  if (Platform.OS === "web") return false;
  try {
    // Show reminders even while the app is open.
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    // Android 13+ only shows the permission prompt once a channel exists.
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Reminders",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let { granted } = await Notifications.getPermissionsAsync();
    if (!granted) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return false;

    await Notifications.cancelAllScheduledNotificationsAsync();
    if (settings.enabled) await notificationManager.scheduleDailyCheckIn();
    ready = true;
    return true;
  } catch {
    // Notifications should never stop the app from working.
    return false;
  }
}
