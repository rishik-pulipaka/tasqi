import { Location, MeetingEvent, ToDoTask, User, Pet } from "../../src/models";
import {
  NotificationManager,
  type NotificationScheduler,
} from "../../src/services/NotificationManager";

const NOW = new Date("2026-03-15T12:00:00Z");
const MIN = 60 * 1000;
const minutesFromNow = (m: number) => new Date(NOW.getTime() + m * MIN);

const makeScheduler = () => {
  let next = 0;
  const scheduler: jest.Mocked<NotificationScheduler> = {
    schedule: jest.fn(async (_title: string, _body: string, _date: Date | null) => `n${++next}`),
    scheduleDaily: jest.fn(
      async (_title: string, _body: string, _hour: number, _minute: number) => `d${++next}`
    ),
    cancel: jest.fn(async (_id: string) => {}),
  };
  return scheduler;
};

const campus = new Location(33.9737, -117.3281, 100, "Bourns Hall");

// Lets queued promise callbacks (from the sync observer methods) finish.
const flush = () => new Promise((r) => jest.requireActual("timers").setImmediate(r));

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["setImmediate"] });
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("NotificationManager", () => {
  it("stores its push token", () => {
    expect(new NotificationManager("tok", makeScheduler()).getPushToken()).toBe("tok");
  });

  describe("scheduleTaskReminder", () => {
    it("schedules a reminder 30 minutes before the deadline", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      const id = await manager.scheduleTaskReminder(
        new ToDoTask("t1", "Essay", minutesFromNow(120))
      );

      expect(id).toBe("n1");
      expect(scheduler.schedule).toHaveBeenCalledWith(
        "Task due soon",
        expect.stringContaining("Essay"),
        minutesFromNow(90)
      );
    });

    it("doesn't schedule a duplicate when called again for the same task", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      // runWithUser rebuilds the task each time, so use a fresh object
      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      const again = await manager.scheduleTaskReminder(
        new ToDoTask("t1", "Essay", minutesFromNow(120))
      );

      expect(again).toBe("n1");
      expect(scheduler.schedule).toHaveBeenCalledTimes(1);
      expect(scheduler.cancel).not.toHaveBeenCalled();
    });

    it("doesn't duplicate when two calls overlap", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      await Promise.all([
        manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120))),
        manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120))),
      ]);

      expect(scheduler.schedule).toHaveBeenCalledTimes(1);
    });

    it("replaces the reminder when the deadline changes", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)));

      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(180)));

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(manager.getScheduledIds("t1")).toEqual(["n2"]);
    });

    it("skips a completed task and cancels its old reminder", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      const done = new ToDoTask("t1", "Essay", minutesFromNow(120));
      done.markAsCompleted();

      expect(await manager.scheduleTaskReminder(done)).toBeNull();
      expect(scheduler.schedule).toHaveBeenCalledTimes(1);
      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
    });

    it("drops a reminder that was cancelled while it was being scheduled", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      const pending = manager.scheduleTaskReminder(
        new ToDoTask("t1", "Essay", minutesFromNow(120))
      );
      await manager.cancelNotification("t1");

      expect(await pending).toBeNull();
      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(manager.getScheduledIds("t1")).toEqual([]);
    });


    it("skips a reminder whose time has already passed", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      const id = await manager.scheduleTaskReminder(
        new ToDoTask("t1", "Essay", minutesFromNow(20))
      );

      expect(id).toBeNull();
      expect(scheduler.schedule).not.toHaveBeenCalled();
    });

    it("returns null instead of throwing if scheduling fails", async () => {
      const scheduler = makeScheduler();
      scheduler.schedule.mockRejectedValueOnce(new Error("no permission"));
      const manager = new NotificationManager("tok", scheduler);

      await expect(
        manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)))
      ).resolves.toBeNull();
    });
  });

  describe("scheduleDailyCheckIn", () => {
    it("schedules a daily reminder at 9:00 by default", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      expect(await manager.scheduleDailyCheckIn()).toBe("d1");
      expect(scheduler.scheduleDaily).toHaveBeenCalledWith(
        "Check in on Tasqi",
        expect.any(String),
        9,
        0
      );
    });

    it("replaces the earlier daily reminder", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleDailyCheckIn();

      await manager.scheduleDailyCheckIn(20, 30);

      expect(scheduler.cancel).toHaveBeenCalledWith("d1");
      expect(scheduler.scheduleDaily).toHaveBeenLastCalledWith(
        expect.any(String),
        expect.any(String),
        20,
        30
      );
    });

    it("returns null instead of throwing if scheduling fails", async () => {
      const scheduler = makeScheduler();
      scheduler.scheduleDaily.mockRejectedValueOnce(new Error("no permission"));
      const manager = new NotificationManager("tok", scheduler);

      await expect(manager.scheduleDailyCheckIn()).resolves.toBeNull();
    });
  });

  describe("turning reminders off and on", () => {
    it("cancels every task reminder when turned off", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await manager.scheduleTaskReminder(new ToDoTask("t2", "Lab", minutesFromNow(150)));

      manager.setTaskRemindersEnabled(false);
      await flush();

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(scheduler.cancel).toHaveBeenCalledWith("n2");
      expect(manager.getScheduledIds("t1")).toEqual([]);
      expect(manager.getTaskRemindersEnabled()).toBe(false);
    });

    it("schedules nothing while turned off", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      manager.setTaskRemindersEnabled(false);

      expect(
        await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(120)))
      ).toBeNull();
      expect(scheduler.schedule).not.toHaveBeenCalled();
    });

    it("schedules again once turned back on", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      const task = () => new ToDoTask("t1", "Essay", minutesFromNow(120));
      await manager.scheduleTaskReminder(task());
      manager.setTaskRemindersEnabled(false);
      await flush();

      manager.setTaskRemindersEnabled(true);
      await manager.scheduleTaskReminder(task());

      expect(scheduler.schedule).toHaveBeenCalledTimes(2);
      expect(manager.getScheduledIds("t1")).toEqual(["n2"]);
    });

    it("leaves the daily check-in alone", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleDailyCheckIn();

      manager.setTaskRemindersEnabled(false);
      await flush();

      expect(scheduler.cancel).not.toHaveBeenCalled();
      expect(manager.hasDailyCheckIn()).toBe(true);
    });

    it("cancelDailyCheckIn stops the daily reminder", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      await manager.scheduleDailyCheckIn();

      await manager.cancelDailyCheckIn();

      expect(scheduler.cancel).toHaveBeenCalledWith("d1");
      expect(manager.hasDailyCheckIn()).toBe(false);
    });
  });

  describe("sendTimeToLeaveAlert", () => {
    const meeting = () =>
      new MeetingEvent(
        "m1",
        "Team sync",
        minutesFromNow(120),
        campus,
        60,
        minutesFromNow(100),
        minutesFromNow(130)
      );

    it("schedules an alert travelMinutes before the window opens", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      await manager.sendTimeToLeaveAlert(meeting(), 25);

      expect(scheduler.schedule).toHaveBeenCalledWith(
        "Time to leave",
        expect.stringContaining("Bourns Hall"),
        minutesFromNow(75)
      );
    });

    it("skips the alert if it's already too late", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);

      expect(await manager.sendTimeToLeaveAlert(meeting(), 200)).toBeNull();
      expect(scheduler.schedule).not.toHaveBeenCalled();
    });
  });

  describe("cancelNotification", () => {
    it("cancels every notification for the task", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      const task = new ToDoTask("t1", "Essay", minutesFromNow(120));
      await manager.scheduleTaskReminder(task);

      await manager.cancelNotification("t1");

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(manager.getScheduledIds("t1")).toEqual([]);
    });

  });

  describe("as a task observer (through User)", () => {
    const setup = () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      const user = new User("u1", "christian", "", new Pet("p1", "Mochi"), campus, manager);
      return { scheduler, manager, user };
    };

    it("cancels the reminder when the task is completed", async () => {
      const { scheduler, user } = setup();
      user.addTask(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await flush();

      user.completeTask("t1");
      await flush();

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
    });

    it("cancels the reminder when the task expires, without a new notification", async () => {
      const { scheduler, user } = setup();
      user.addTask(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await flush();

      user.checkExpirations(minutesFromNow(180));
      await flush();

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(scheduler.schedule).toHaveBeenCalledTimes(1);
    });

    it("doesn't schedule a reminder for a task added as completed", async () => {
      const { scheduler, user } = setup();
      const task = new ToDoTask("t1", "Essay", minutesFromNow(120));
      task.restoreState({ isCompleted: true });

      user.addTask(task);
      await flush();

      expect(scheduler.schedule).not.toHaveBeenCalled();
    });

    it("moves the reminder when the deadline is extended", async () => {
      const { scheduler, user } = setup();
      const task = new ToDoTask("t1", "Essay", minutesFromNow(120));
      user.addTask(task);
      await flush();

      task.requestDeadlineExtension(1);
      await flush();

      expect(scheduler.schedule).toHaveBeenLastCalledWith(
        "Task due soon",
        expect.any(String),
        minutesFromNow(150)
      );
    });
  });
});
