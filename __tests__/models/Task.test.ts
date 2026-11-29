import {
  Task,
  MeetingEvent,
  ToDoTask,
  JointTask,
  Location,
  TaskObserver,
} from "../../src/models";

// Task is abstract, so tests of the base class behavior use a minimal subclass.
class TestTask extends Task {}

const NOW = new Date("2026-03-15T12:00:00Z");
const HOUR = 60 * 60 * 1000;

const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * HOUR);

const makeObserver = (): jest.Mocked<TaskObserver> => ({
  onTaskCompleted: jest.fn(),
  onTaskExpired: jest.fn(),
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

// ----------------------------------------------------------------------------
// Task (abstract base)
// ----------------------------------------------------------------------------
describe("Task", () => {
  describe("constructor and getters", () => {
    it("stores the values passed in", () => {
      const due = hoursFromNow(5);
      const task = new TestTask("t1", "Write report", due, 40);

      expect(task.getTaskId()).toBe("t1");
      expect(task.getTitle()).toBe("Write report");
      expect(task.getDueDate()).toBe(due);
      expect(task.calculateRewardCoins()).toBe(40);
    });

    it("starts incomplete with no observers", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));

      expect(task.getIsCompleted()).toBe(false);
      expect(task.observers).toHaveLength(0);
    });

    it("defaults baseRewardCoins to 20", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.calculateRewardCoins()).toBe(20);
    });
  });

  describe("attachObserver / detachObserver", () => {
    it("adds an observer", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();

      task.attachObserver(observer);

      expect(task.observers).toEqual([observer]);
    });

    it("does not add the same observer twice", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();

      task.attachObserver(observer);
      task.attachObserver(observer);

      expect(task.observers).toHaveLength(1);
    });

    it("removes only the detached observer", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const a = makeObserver();
      const b = makeObserver();
      task.attachObserver(a);
      task.attachObserver(b);

      task.detachObserver(a);

      expect(task.observers).toEqual([b]);
    });

    it("ignores detaching an observer that was never attached", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const attached = makeObserver();
      task.attachObserver(attached);

      expect(() => task.detachObserver(makeObserver())).not.toThrow();
      expect(task.observers).toEqual([attached]);
    });
  });

  describe("notifyObservers", () => {
    it("calls onTaskCompleted on every observer when isSuccess is true", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const a = makeObserver();
      const b = makeObserver();
      task.attachObserver(a);
      task.attachObserver(b);

      task.notifyObservers(true);

      for (const o of [a, b]) {
        expect(o.onTaskCompleted).toHaveBeenCalledWith(task);
        expect(o.onTaskExpired).not.toHaveBeenCalled();
      }
    });

    it("calls onTaskExpired on every observer when isSuccess is false", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const a = makeObserver();
      const b = makeObserver();
      task.attachObserver(a);
      task.attachObserver(b);

      task.notifyObservers(false);

      for (const o of [a, b]) {
        expect(o.onTaskExpired).toHaveBeenCalledWith(task);
        expect(o.onTaskCompleted).not.toHaveBeenCalled();
      }
    });

    it("does not notify a detached observer", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);
      task.detachObserver(observer);

      task.notifyObservers(true);

      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });
  });

  describe("markAsCompleted", () => {
    it("marks the task complete and notifies observers of success", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.markAsCompleted();

      expect(task.getIsCompleted()).toBe(true);
      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
      expect(observer.onTaskCompleted).toHaveBeenCalledWith(task);
    });

    it("does not notify again when called a second time", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.markAsCompleted();
      task.markAsCompleted();

      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
    });
  });

  describe("isOverdue", () => {
    it("is false before the due date", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.isOverdue()).toBe(false);
    });

    it("is false exactly at the due date", () => {
      const task = new TestTask("t1", "Task", new Date(NOW));
      expect(task.isOverdue()).toBe(false);
    });

    it("is true after the due date when incomplete", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      expect(task.isOverdue()).toBe(true);
    });

    it("is false after the due date when completed", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      task.markAsCompleted();
      expect(task.isOverdue()).toBe(false);
    });

    it("becomes true as time passes the due date", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.isOverdue()).toBe(false);

      jest.setSystemTime(hoursFromNow(2));

      expect(task.isOverdue()).toBe(true);
    });
  });

  describe("getHealthPenalty", () => {
    it("returns 15", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.getHealthPenalty()).toBe(15);
    });
  });
});

// ----------------------------------------------------------------------------
// MeetingEvent
// ----------------------------------------------------------------------------
describe("MeetingEvent", () => {
  // UC Riverside, roughly. 100 m geofence radius.
  const meetingSpot = new Location(33.9737, -117.3281, 100, "Bourns Hall");
  const atMeeting = new Location(33.9737, -117.3281);
  const nearMeeting = new Location(33.9741, -117.3281); // ~45 m north
  const farAway = new Location(34.0522, -118.2437); // Los Angeles

  // Check-in window: one hour before now until one hour after now.
  const makeMeeting = (
    windowStart = hoursFromNow(-1),
    windowEnd = hoursFromNow(1)
  ) =>
    new MeetingEvent(
      "m1",
      "Team sync",
      hoursFromNow(1),
      meetingSpot,
      60,
      windowStart,
      windowEnd
    );

  it("rewards 50 coins", () => {
    expect(makeMeeting().calculateRewardCoins()).toBe(50);
  });

  describe("isUserAtLocation", () => {
    it("is true at the exact location", () => {
      expect(makeMeeting().isUserAtLocation(atMeeting)).toBe(true);
    });

    it("is true inside the radius", () => {
      expect(makeMeeting().isUserAtLocation(nearMeeting)).toBe(true);
    });

    it("is false outside the radius", () => {
      expect(makeMeeting().isUserAtLocation(farAway)).toBe(false);
    });
  });

  describe("checkIn", () => {
    it("succeeds inside the window at the location", () => {
      const meeting = makeMeeting();
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(atMeeting)).toBe(true);
      expect(meeting.getIsCompleted()).toBe(true);
      expect(observer.onTaskCompleted).toHaveBeenCalledWith(meeting);
    });

    it("succeeds at the exact start of the window", () => {
      const meeting = makeMeeting(new Date(NOW), hoursFromNow(1));
      expect(meeting.checkIn(atMeeting)).toBe(true);
    });

    it("succeeds at the exact end of the window", () => {
      const meeting = makeMeeting(hoursFromNow(-1), new Date(NOW));
      expect(meeting.checkIn(atMeeting)).toBe(true);
    });

    it("fails inside the window but away from the location, without notifying", () => {
      const meeting = makeMeeting();
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(farAway)).toBe(false);
      expect(meeting.getIsCompleted()).toBe(false);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

    it("fails before the window opens, without notifying", () => {
      const meeting = makeMeeting(hoursFromNow(1), hoursFromNow(2));
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(atMeeting)).toBe(false);
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

    it("fails after the window closes and notifies observers of expiry", () => {
      const meeting = makeMeeting(hoursFromNow(-2), hoursFromNow(-1));
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(atMeeting)).toBe(false);
      expect(meeting.getIsCompleted()).toBe(false);
      expect(observer.onTaskExpired).toHaveBeenCalledWith(meeting);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });

    it("does not send an expiry notice after the window if already completed", () => {
      const meeting = makeMeeting();
      const observer = makeObserver();
      meeting.attachObserver(observer);
      meeting.checkIn(atMeeting);

      jest.setSystemTime(hoursFromNow(5));

      expect(meeting.checkIn(atMeeting)).toBe(false);
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
    });
  });
});

// ----------------------------------------------------------------------------
// ToDoTask
// ----------------------------------------------------------------------------
describe("ToDoTask", () => {
  it("rewards 20 coins", () => {
    const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));
    expect(task.calculateRewardCoins()).toBe(20);
  });

  describe("requestDeadlineExtension", () => {
    it("pushes the due date back by the requested hours", () => {
      const original = hoursFromNow(3);
      const task = new ToDoTask("d1", "Laundry", new Date(original));

      expect(task.requestDeadlineExtension(2)).toBe(true);
      expect(task.getDueDate().getTime()).toBe(original.getTime() + 2 * HOUR);
    });

    it("allows extensions by default", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));
      expect(task.requestDeadlineExtension(1)).toBe(true);
    });

    it("can make an overdue task no longer overdue", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(-1));
      expect(task.isOverdue()).toBe(true);

      task.requestDeadlineExtension(2);

      expect(task.isOverdue()).toBe(false);
    });

    it("is refused when extensions are disabled", () => {
      const original = hoursFromNow(3);
      const task = new ToDoTask("d1", "Laundry", new Date(original), false);

      expect(task.requestDeadlineExtension(2)).toBe(false);
      expect(task.getDueDate().getTime()).toBe(original.getTime());
    });

    it("is refused once the task is completed", () => {
      const original = hoursFromNow(3);
      const task = new ToDoTask("d1", "Laundry", new Date(original));
      task.markAsCompleted();

      expect(task.requestDeadlineExtension(2)).toBe(false);
      expect(task.getDueDate().getTime()).toBe(original.getTime());
    });
  });
});

// ----------------------------------------------------------------------------
// JointTask
// ----------------------------------------------------------------------------
describe("JointTask", () => {
  it("applies the default 1.5x group multiplier to 30 base coins", () => {
    const task = new JointTask("j1", "Group project", hoursFromNow(24), [
      "u1",
      "u2",
    ]);
    expect(task.calculateRewardCoins()).toBe(45);
  });

  it("applies a custom multiplier", () => {
    const task = new JointTask("j1", "Group project", hoursFromNow(24), ["u1"], 2);
    expect(task.calculateRewardCoins()).toBe(60);
  });

  it("rounds fractional rewards down", () => {
    // 30 * 1.25 = 37.5
    const task = new JointTask("j1", "Group project", hoursFromNow(24), ["u1"], 1.25);
    expect(task.calculateRewardCoins()).toBe(37);
  });

  it("still behaves like a Task when completed", () => {
    const task = new JointTask("j1", "Group project", hoursFromNow(24), ["u1"]);
    const observer = makeObserver();
    task.attachObserver(observer);

    task.markAsCompleted();

    expect(task.getIsCompleted()).toBe(true);
    expect(observer.onTaskCompleted).toHaveBeenCalledWith(task);
  });
});
