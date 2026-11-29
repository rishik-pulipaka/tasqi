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
      const task = new ToDoTask("t1", "Essay", minutesFromNow(120));

      expect(await manager.scheduleTaskReminder(task)).toBe("n1");

      expect(scheduler.schedule).toHaveBeenCalledWith(
        "Task due soon",
        expect.stringContaining("Essay"),
        minutesFromNow(90)
      );
      expect(manager.getScheduledIds("t1")).toEqual(["n1"]);
    });

    it("uses a custom lead time", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler, 10);

      await manager.scheduleTaskReminder(new ToDoTask("t1", "Essay", minutesFromNow(60)));

      expect(scheduler.schedule.mock.calls[0][2]).toEqual(minutesFromNow(50));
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

    it("replaces an earlier reminder for the same task", async () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      const task = new ToDoTask("t1", "Essay", minutesFromNow(120));

      await manager.scheduleTaskReminder(task);
      await manager.scheduleTaskReminder(task);

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(manager.getScheduledIds("t1")).toEqual(["n2"]);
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

    it("does nothing for a task with nothing scheduled", async () => {
      const scheduler = makeScheduler();
      await new NotificationManager("tok", scheduler).cancelNotification("none");
      expect(scheduler.cancel).not.toHaveBeenCalled();
    });
  });

  describe("as a task observer (through User)", () => {
    const setup = () => {
      const scheduler = makeScheduler();
      const manager = new NotificationManager("tok", scheduler);
      const user = new User("u1", "christian", "", new Pet("p1", "Mochi"), campus, manager);
      return { scheduler, manager, user };
    };

    it("schedules a reminder when a task is added", async () => {
      const { scheduler, manager, user } = setup();

      user.addTask(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await flush();

      expect(scheduler.schedule).toHaveBeenCalledTimes(1);
      expect(manager.getScheduledIds("t1")).toEqual(["n1"]);
    });

    it("cancels the reminder when the task is completed", async () => {
      const { scheduler, user } = setup();
      user.addTask(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await flush();

      user.completeTask("t1");
      await flush();

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
    });

    it("sends an immediate 'missed' notification when the task expires", async () => {
      const { scheduler, user } = setup();
      user.addTask(new ToDoTask("t1", "Essay", minutesFromNow(120)));
      await flush();

      user.checkExpirations(minutesFromNow(180));
      await flush();

      expect(scheduler.cancel).toHaveBeenCalledWith("n1");
      expect(scheduler.schedule).toHaveBeenLastCalledWith(
        "Task missed",
        expect.stringContaining("Essay"),
        null
      );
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
