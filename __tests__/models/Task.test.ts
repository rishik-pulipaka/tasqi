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

const makeObserver = (): jest.Mocked<Required<TaskObserver>> => ({
  onTaskCompleted: jest.fn(),
  onTaskExpired: jest.fn(),
  onTaskExtended: jest.fn(),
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
      expect(task.getDueDate()).toEqual(due);
      expect(task.calculateRewardCoins()).toBe(40);
    });

    it.each([
      ["an empty id", "", "Task", hoursFromNow(1), 20],
      ["an invalid date", "t1", "Task", new Date("nope"), 20],
      ["a negative reward", "t1", "Task", hoursFromNow(1), -5],
    ])("rejects %s", (_label, id, title, due, reward) => {
      expect(() => new TestTask(id, title, due, reward)).toThrow();
    });
  });

  describe("due date is never shared by reference", () => {

  });

  describe("observers", () => {
    it("adds an observer once", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();

      task.attachObserver(observer);
      task.attachObserver(observer);

      expect(task.getObservers()).toEqual([observer]);
      expect(task.hasObserver(observer)).toBe(true);
    });

    it("removes only the detached observer", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const a = makeObserver();
      const b = makeObserver();
      task.attachObserver(a);
      task.attachObserver(b);

      task.detachObserver(a);

      expect(task.getObservers()).toEqual([b]);
    });

    it("ignores detaching an observer that was never attached", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const attached = makeObserver();
      task.attachObserver(attached);

      expect(() => task.detachObserver(makeObserver())).not.toThrow();
      expect(task.getObservers()).toEqual([attached]);
    });

  });

  describe("markAsCompleted", () => {
    it("completes the task, pays the reward once, and returns true", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      expect(task.markAsCompleted()).toBe(true);

      expect(task.getIsCompleted()).toBe(true);
      expect(task.getRewardGranted()).toBe(true);
      expect(observer.onTaskCompleted).toHaveBeenCalledWith(task);
    });

    it("returns false and does not notify again if already completed", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.markAsCompleted();

      expect(task.markAsCompleted()).toBe(false);
      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
    });

    it("does not pay again after un-checking and re-checking", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.markAsCompleted();
      task.markAsIncomplete();
      expect(task.markAsCompleted()).toBe(true);

      expect(task.getIsCompleted()).toBe(true);
      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
    });

    it("completes an expired task late but pays no reward", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      const observer = makeObserver();
      task.attachObserver(observer);
      task.checkExpiration();

      expect(task.markAsCompleted()).toBe(true);

      expect(task.getIsCompleted()).toBe(true);
      expect(task.getRewardGranted()).toBe(false);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });
  });

  describe("markAsIncomplete", () => {

    it("returns false for a task that isn't completed", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.markAsIncomplete()).toBe(false);
    });
  });

  describe("isOverdue", () => {
    it("is false before the due date", () => {
      expect(new TestTask("t1", "Task", hoursFromNow(1)).isOverdue()).toBe(false);
    });

  });

  describe("checkExpiration", () => {

    it("expires an overdue task and notifies observers", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      const observer = makeObserver();
      task.attachObserver(observer);

      expect(task.checkExpiration()).toBe(true);
      expect(task.getIsExpired()).toBe(true);
      expect(observer.onTaskExpired).toHaveBeenCalledWith(task);
    });

    it("fires only once", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.checkExpiration();
      expect(task.checkExpiration()).toBe(false);

      expect(observer.onTaskExpired).toHaveBeenCalledTimes(1);
    });

    it("never expires a completed task", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      task.markAsCompleted();

      expect(task.checkExpiration()).toBe(false);
      expect(task.getIsExpired()).toBe(false);
    });

  });

  describe("getProgress / restoreState", () => {

    it("treats a restored completed task as already rewarded by default", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.restoreState({ isCompleted: true });
      task.markAsIncomplete();
      task.markAsCompleted();

      expect(task.getRewardGranted()).toBe(true);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });

    it("leaves fields that aren't given unchanged", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      task.checkExpiration();

      task.restoreState({});

      expect(task.getIsExpired()).toBe(true);
    });
  });

  describe("getHealthPenalty", () => {
    it("returns 15", () => {
      expect(new TestTask("t1", "Task", hoursFromNow(1)).getHealthPenalty()).toBe(15);
    });
  });
});

// ----------------------------------------------------------------------------
// MeetingEvent
// ----------------------------------------------------------------------------
describe("MeetingEvent", () => {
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

  it("exposes its location, duration and window", () => {
    const meeting = makeMeeting();

    expect(meeting.getLocation()).toBe(meetingSpot);
    expect(meeting.getDurationMinutes()).toBe(60);
    expect(meeting.getCheckInWindow()).toEqual({
      start: hoursFromNow(-1),
      end: hoursFromNow(1),
    });
  });

  it("rejects a window that ends before it starts", () => {
    expect(() => makeMeeting(hoursFromNow(1), hoursFromNow(-1))).toThrow();
  });

  it.each([0])("rejects a duration of %p minutes", (minutes) => {
    expect(
      () =>
        new MeetingEvent(
          "m1",
          "Sync",
          hoursFromNow(1),
          meetingSpot,
          minutes,
          hoursFromNow(-1),
          hoursFromNow(1)
        )
    ).toThrow();
  });

  describe("isUserAtLocation", () => {
    it("is true at the location and inside the radius", () => {
      expect(makeMeeting().isUserAtLocation(atMeeting)).toBe(true);
      expect(makeMeeting().isUserAtLocation(nearMeeting)).toBe(true);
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

    it("succeeds at the exact start and end of the window", () => {
      expect(makeMeeting(new Date(NOW), hoursFromNow(1)).checkIn(atMeeting)).toBe(true);
      expect(makeMeeting(hoursFromNow(-1), new Date(NOW)).checkIn(atMeeting)).toBe(true);
    });

    it("fails away from the location without notifying", () => {
      const meeting = makeMeeting();
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(farAway)).toBe(false);
      expect(meeting.getIsCompleted()).toBe(false);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

    it("sends the expiry notice only once, however many times you try", () => {
      const meeting = makeMeeting(hoursFromNow(-2), hoursFromNow(-1));
      const observer = makeObserver();
      meeting.attachObserver(observer);

      meeting.checkIn(atMeeting);
      meeting.checkIn(atMeeting);
      meeting.checkIn(atMeeting);

      expect(observer.onTaskExpired).toHaveBeenCalledTimes(1);
    });

    it("does nothing once completed", () => {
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

  describe("can only be completed by checking in", () => {
    it("markAsCompleted() on its own is refused", () => {
      const meeting = makeMeeting();
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.markAsCompleted()).toBe(false);
      expect(meeting.getIsCompleted()).toBe(false);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });

    it("a check-in can't be undone", () => {
      const meeting = makeMeeting();
      meeting.checkIn(atMeeting);

      expect(meeting.markAsIncomplete()).toBe(false);
      expect(meeting.getIsCompleted()).toBe(true);
    });
  });

});

// ----------------------------------------------------------------------------
// ToDoTask
// ----------------------------------------------------------------------------
describe("ToDoTask", () => {

  it.each([
    ["a negative extension cost", -1, 3],
    ["a negative extension limit", 5, -1],
  ])("rejects %s", (_label, cost, max) => {
    expect(
      () => new ToDoTask("d1", "Laundry", hoursFromNow(3), true, cost, max)
    ).toThrow();
  });

  describe("requestDeadlineExtension", () => {
    it("pushes the due date back by the requested hours", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));

      expect(task.requestDeadlineExtension(2)).toBe(true);
      expect(task.getDueDate()).toEqual(hoursFromNow(5));
    });

    it("charges the extension cost to observers", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3), true, 7);
      const observer = makeObserver();
      task.attachObserver(observer);

      task.requestDeadlineExtension(1);

      expect(observer.onTaskExtended).toHaveBeenCalledWith(task, 7);
    });


    it("is refused when extensions are disabled", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3), false);

      expect(task.canExtend()).toBe(false);
      expect(task.requestDeadlineExtension(2)).toBe(false);
      expect(task.getExtensionsRemaining()).toBe(0);
    });

    it("stops at the extension limit", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3), true, 5, 2);

      expect(task.requestDeadlineExtension(1)).toBe(true);
      expect(task.requestDeadlineExtension(1)).toBe(true);
      expect(task.getExtensionsRemaining()).toBe(0);
      expect(task.requestDeadlineExtension(1)).toBe(false);

      expect(task.getExtensionsUsed()).toBe(2);
      expect(task.getDueDate()).toEqual(hoursFromNow(5));
    });

  });

  it("saves and restores extensionsUsed", () => {
    const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));
    task.requestDeadlineExtension(1);

    const copy = new ToDoTask("d1", "Laundry", hoursFromNow(4));
    copy.restoreState(task.getProgress());

    expect(copy.getExtensionsUsed()).toBe(1);
    expect(copy.getExtensionsRemaining()).toBe(2);
  });
});

// ----------------------------------------------------------------------------
// JointTask
// ----------------------------------------------------------------------------
describe("JointTask", () => {
  const makeJoint = (ids = ["u1", "u2"], multiplier?: number) =>
    new JointTask("j1", "Group project", hoursFromNow(24), ids, multiplier);

  describe("rewards", () => {
    it("applies the default 1.5x multiplier to 30 base coins", () => {
      expect(makeJoint().calculateRewardCoins()).toBe(45);
    });

  });

  describe("constructor", () => {
    it("removes duplicate participants", () => {
      expect(makeJoint(["u1", "u2", "u1"]).getParticipantIds()).toEqual(["u1", "u2"]);
    });

    it("rejects an empty participant list", () => {
      expect(() => makeJoint([])).toThrow();
    });

    it.each([0.5])("rejects a multiplier of %p", (m) => {
      expect(() => makeJoint(["u1"], m)).toThrow();
    });

  });

  describe("markParticipantDone", () => {

    it("completes the task and rewards observers when the last one finishes", () => {
      const task = makeJoint();
      const observer = makeObserver();
      task.attachObserver(observer);

      task.markParticipantDone("u1");
      task.markParticipantDone("u2");

      expect(task.getIsCompleted()).toBe(true);
      expect(task.verifyAllParticipantsAttended()).toBe(true);
      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
    });

    it("refuses someone who isn't a participant", () => {
      expect(makeJoint().markParticipantDone("stranger")).toBe(false);
    });

  });

  describe("unmarkParticipantDone", () => {
    it("undoes one participant's progress while the task is open", () => {
      const task = makeJoint();
      task.markParticipantDone("u1");

      expect(task.unmarkParticipantDone("u1")).toBe(true);
      expect(task.getCompletedParticipantIds()).toEqual([]);
    });

    it("is refused once the task is completed", () => {
      const task = makeJoint(["u1"]);
      task.markParticipantDone("u1");

      expect(task.unmarkParticipantDone("u1")).toBe(false);
    });
  });

  it("can't be completed with markAsCompleted() directly", () => {
    const task = makeJoint();
    expect(task.markAsCompleted()).toBe(false);
    expect(task.getIsCompleted()).toBe(false);
  });

  it("can't be un-completed once everyone is done", () => {
    const task = makeJoint(["u1"]);
    task.markParticipantDone("u1");
    expect(task.markAsIncomplete()).toBe(false);
  });

  it("saves and restores who has finished, ignoring unknown ids", () => {
    const task = makeJoint(["u1", "u2", "u3"]);
    task.markParticipantDone("u2");

    const copy = makeJoint(["u1", "u2", "u3"]);
    copy.restoreState({
      ...task.getProgress(),
      completedParticipantIds: ["u2", "ghost"],
    });

    expect(copy.getCompletedParticipantIds()).toEqual(["u2"]);
  });
});
