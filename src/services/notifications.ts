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

let ready = false;
let setupPromise: Promise<boolean> | null = null;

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
 * check-in. Runs once; later calls return the same result.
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
    await notificationManager.scheduleDailyCheckIn();
    ready = true;
    return true;
  } catch {
    // Notifications should never stop the app from working.
    return false;
  }
}
