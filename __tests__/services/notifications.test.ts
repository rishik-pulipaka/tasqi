// Tests the parts that talk to expo-notifications directly: the default
// scheduler in NotificationManager.ts and the startup setup in notifications.ts.
// expo-notifications is mocked, so nothing native runs.

jest.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date", DAILY: "daily" },
  AndroidImportance: { DEFAULT: 3 },
  scheduleNotificationAsync: jest.fn(async () => "id-1"),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
}));

type ExpoMock = {
  [K in
    | "scheduleNotificationAsync"
    | "cancelScheduledNotificationAsync"
    | "cancelAllScheduledNotificationsAsync"
    | "setNotificationHandler"
    | "setNotificationChannelAsync"
    | "getPermissionsAsync"
    | "requestPermissionsAsync"]: jest.Mock;
};

/**
 * Fresh copies of the modules for each test, because setupNotifications()
 * only runs once per app start (it remembers its result).
 */
const load = (os: "ios" | "android" | "web" = "ios") => {
  jest.resetModules();
  jest.doMock("react-native", () => ({ Platform: { OS: os } }));
  const Notifications = require("expo-notifications") as ExpoMock;
  const setup = require("../../src/services/notifications") as typeof import("../../src/services/notifications");
  const manager = require("../../src/services/NotificationManager") as typeof import("../../src/services/NotificationManager");
  return { Notifications, ...setup, ...manager };
};

describe("expoNotificationScheduler", () => {
  it("schedules a one-off notification with a DATE trigger", async () => {
    const { Notifications, expoNotificationScheduler } = load();
    const at = new Date("2026-03-15T12:00:00Z");

    const id = await expoNotificationScheduler.schedule("Title", "Body", at);

    expect(id).toBe("id-1");
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: "Title", body: "Body" },
      trigger: { type: "date", date: at },
    });
  });

  it("shows the notification right away when there's no date", async () => {
    const { Notifications, expoNotificationScheduler } = load();

    await expoNotificationScheduler.schedule("Title", "Body", null);

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: "Title", body: "Body" },
      trigger: null,
    });
  });

  it("schedules a repeating notification with a DAILY trigger", async () => {
    const { Notifications, expoNotificationScheduler } = load();

    await expoNotificationScheduler.scheduleDaily("Title", "Body", 9, 15);

    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: "Title", body: "Body" },
      trigger: { type: "daily", hour: 9, minute: 15 },
    });
  });

  it("cancels a notification by id", async () => {
    const { Notifications, expoNotificationScheduler } = load();

    await expoNotificationScheduler.cancel("id-1");

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("id-1");
  });
});

describe("setupNotifications", () => {
  it("clears old reminders, then schedules the daily check-in at 9:00", async () => {
    const { Notifications, setupNotifications } = load();

    expect(await setupNotifications()).toBe(true);

    const clear = Notifications.cancelAllScheduledNotificationsAsync;
    const schedule = Notifications.scheduleNotificationAsync;
    expect(clear).toHaveBeenCalledTimes(1);
    expect(schedule).toHaveBeenCalledWith({
      content: expect.objectContaining({ title: "Check in on Tasqi" }),
      trigger: { type: "daily", hour: 9, minute: 0 },
    });
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(
      schedule.mock.invocationCallOrder[0]
    );
  });

  it("shows notifications as banners even while the app is open", async () => {
    const { Notifications, setupNotifications } = load();
    await setupNotifications();

    const handler = Notifications.setNotificationHandler.mock.calls[0][0];
    await expect(handler.handleNotification()).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });

  it("only hands out the manager once setup has finished", async () => {
    const { activeReminders, notificationManager, setupNotifications } = load();

    const pending = setupNotifications();
    expect(activeReminders()).toBeUndefined();

    await pending;
    expect(activeReminders()).toBe(notificationManager);
  });

  it("asks for permission when it hasn't been granted yet", async () => {
    const { Notifications, setupNotifications } = load();
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: false });

    expect(await setupNotifications()).toBe(true);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask again when permission is already granted", async () => {
    const { Notifications, setupNotifications } = load();

    await setupNotifications();

    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it("schedules nothing if the user says no", async () => {
    const { Notifications, activeReminders, setupNotifications } = load();
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: false });
    Notifications.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });

    expect(await setupNotifications()).toBe(false);
    expect(activeReminders()).toBeUndefined();
    expect(Notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it("only runs once, even if called again", async () => {
    const { Notifications, setupNotifications } = load();

    const first = setupNotifications();
    const second = setupNotifications();

    expect(second).toBe(first);
    await first;
    expect(Notifications.getPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("returns false instead of throwing if something fails", async () => {
    const { Notifications, activeReminders, setupNotifications } = load();
    Notifications.getPermissionsAsync.mockRejectedValueOnce(new Error("no native module"));

    await expect(setupNotifications()).resolves.toBe(false);
    expect(activeReminders()).toBeUndefined();
  });

  it("does nothing on web", async () => {
    const { Notifications, activeReminders, setupNotifications } = load("web");

    expect(await setupNotifications()).toBe(false);
    expect(activeReminders()).toBeUndefined();
    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it("creates the Android channel before checking permission", async () => {
    const { Notifications, setupNotifications } = load("android");

    await setupNotifications();

    const channel = Notifications.setNotificationChannelAsync;
    expect(channel).toHaveBeenCalledWith("default", expect.objectContaining({ name: "Reminders" }));
    expect(channel.mock.invocationCallOrder[0]).toBeLessThan(
      Notifications.getPermissionsAsync.mock.invocationCallOrder[0]
    );
  });

  it("doesn't create an Android channel on iOS", async () => {
    const { Notifications, setupNotifications } = load("ios");

    await setupNotifications();

    expect(Notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
  });
});

describe("applyNotificationSettings", () => {
  const dailyCalls = (n: ExpoMock) =>
    n.scheduleNotificationAsync.mock.calls.filter(
      ([req]) => req.trigger?.type === "daily"
    ).length;

  it("turning everything off cancels the daily check-in and task reminders", async () => {
    const { Notifications, applyNotificationSettings, notificationManager, setupNotifications } =
      load();
    await setupNotifications();

    await applyNotificationSettings({ enabled: false, taskReminders: true });

    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("id-1");
    expect(notificationManager.hasDailyCheckIn()).toBe(false);
    expect(notificationManager.getTaskRemindersEnabled()).toBe(false);
  });

  it("turning everything back on schedules the daily check-in again", async () => {
    const { Notifications, applyNotificationSettings, notificationManager, setupNotifications } =
      load();
    await setupNotifications();
    await applyNotificationSettings({ enabled: false, taskReminders: true });

    await applyNotificationSettings({ enabled: true, taskReminders: true });

    expect(dailyCalls(Notifications)).toBe(2);
    expect(notificationManager.getTaskRemindersEnabled()).toBe(true);
  });

  it("turning off only task reminders keeps the daily check-in", async () => {
    const { Notifications, applyNotificationSettings, notificationManager, setupNotifications } =
      load();
    await setupNotifications();

    await applyNotificationSettings({ enabled: true, taskReminders: false });

    expect(notificationManager.getTaskRemindersEnabled()).toBe(false);
    expect(notificationManager.hasDailyCheckIn()).toBe(true);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });

  it("doesn't schedule a second daily check-in when one already exists", async () => {
    const { Notifications, applyNotificationSettings, setupNotifications } = load();
    await setupNotifications();

    await applyNotificationSettings({ enabled: true, taskReminders: false });

    expect(dailyCalls(Notifications)).toBe(1);
  });

  it("settings applied before setup are used by setup", async () => {
    const { Notifications, applyNotificationSettings, notificationManager, setupNotifications } =
      load();

    await applyNotificationSettings({ enabled: false, taskReminders: true });
    expect(await setupNotifications()).toBe(true);

    expect(dailyCalls(Notifications)).toBe(0);
    expect(notificationManager.getTaskRemindersEnabled()).toBe(false);
  });
});
