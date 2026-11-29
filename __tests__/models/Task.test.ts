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

    it("starts incomplete, unrewarded, unexpired, with no observers", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));

      expect(task.getProgress()).toEqual({
        isCompleted: false,
        rewardGranted: false,
        isExpired: false,
      });
      expect(task.getObservers()).toHaveLength(0);
    });

    it("defaults baseRewardCoins to 20", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.calculateRewardCoins()).toBe(20);
    });

    it.each([
      ["an empty id", "", "Task", hoursFromNow(1), 20],
      ["a blank title", "t1", "   ", hoursFromNow(1), 20],
      ["an invalid date", "t1", "Task", new Date("nope"), 20],
      ["a negative reward", "t1", "Task", hoursFromNow(1), -5],
      ["a fractional reward", "t1", "Task", hoursFromNow(1), 2.5],
    ])("rejects %s", (_label, id, title, due, reward) => {
      expect(() => new TestTask(id, title, due, reward)).toThrow();
    });
  });

  describe("due date is never shared by reference", () => {
    it("copies the date passed to the constructor", () => {
      const due = hoursFromNow(5);
      const task = new TestTask("t1", "Task", due);

      due.setFullYear(2000);

      expect(task.getDueDate()).toEqual(hoursFromNow(5));
    });

    it("returns a copy from getDueDate()", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(5));

      task.getDueDate().setFullYear(2000);

      expect(task.getDueDate()).toEqual(hoursFromNow(5));
    });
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

    it("getObservers() returns a copy", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      (task.getObservers() as TaskObserver[]).push(makeObserver());
      expect(task.getObservers()).toHaveLength(0);
    });

    it("still notifies every observer when one detaches itself mid-notify", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const second = makeObserver();
      const selfRemoving: TaskObserver = {
        onTaskCompleted: () => task.detachObserver(selfRemoving),
        onTaskExpired: () => {},
      };
      task.attachObserver(selfRemoving);
      task.attachObserver(second);

      task.markAsCompleted();

      expect(second.onTaskCompleted).toHaveBeenCalledTimes(1);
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
    it("un-checks a completed task and returns true", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      task.markAsCompleted();

      expect(task.markAsIncomplete()).toBe(true);
      expect(task.getIsCompleted()).toBe(false);
      expect(task.getRewardGranted()).toBe(true);
    });

    it("returns false for a task that isn't completed", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.markAsIncomplete()).toBe(false);
    });
  });

  describe("isOverdue", () => {
    it("is false before the due date", () => {
      expect(new TestTask("t1", "Task", hoursFromNow(1)).isOverdue()).toBe(false);
    });

    it("is false exactly at the due date", () => {
      expect(new TestTask("t1", "Task", new Date(NOW)).isOverdue()).toBe(false);
    });

    it("is true after the due date when incomplete", () => {
      expect(new TestTask("t1", "Task", hoursFromNow(-1)).isOverdue()).toBe(true);
    });

    it("is false after the due date when completed", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(-1));
      task.markAsCompleted();
      expect(task.isOverdue()).toBe(false);
    });

    it("accepts an explicit `now`", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.isOverdue(hoursFromNow(2))).toBe(true);
    });
  });

  describe("checkExpiration", () => {
    it("does nothing before the deadline", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      expect(task.checkExpiration()).toBe(false);
      expect(task.getIsExpired()).toBe(false);
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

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

    it("expires once time passes the deadline", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      expect(task.checkExpiration()).toBe(false);

      jest.setSystemTime(hoursFromNow(2));

      expect(task.checkExpiration()).toBe(true);
    });
  });

  describe("getProgress / restoreState", () => {
    it("round-trips progress without notifying observers", () => {
      const original = new TestTask("t1", "Task", hoursFromNow(-1));
      original.checkExpiration();
      original.markAsCompleted();
      const saved = original.getProgress();

      const copy = new TestTask("t1", "Task", hoursFromNow(-1));
      const observer = makeObserver();
      copy.attachObserver(observer);
      copy.restoreState(saved);

      expect(copy.getProgress()).toEqual(saved);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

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

    it("pays the reward later if restored as completed but not rewarded", () => {
      const task = new TestTask("t1", "Task", hoursFromNow(1));
      const observer = makeObserver();
      task.attachObserver(observer);

      task.restoreState({ isCompleted: false, rewardGranted: false });
      task.markAsCompleted();

      expect(observer.onTaskCompleted).toHaveBeenCalledTimes(1);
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
  const justOutside = new Location(33.9748, -117.3281); // ~122 m north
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

  it("exposes its location, duration and window", () => {
    const meeting = makeMeeting();

    expect(meeting.getLocation()).toBe(meetingSpot);
    expect(meeting.getDurationMinutes()).toBe(60);
    expect(meeting.getCheckInWindow()).toEqual({
      start: hoursFromNow(-1),
      end: hoursFromNow(1),
    });
  });

  it("uses the end of the check-in window as its deadline", () => {
    const meeting = makeMeeting(hoursFromNow(-1), hoursFromNow(3));
    expect(meeting.getDeadline()).toEqual(hoursFromNow(3));
  });

  it("rejects a window that ends before it starts", () => {
    expect(() => makeMeeting(hoursFromNow(1), hoursFromNow(-1))).toThrow();
  });

  it.each([0, -30, NaN])("rejects a duration of %p minutes", (minutes) => {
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

    it("is false outside the radius", () => {
      expect(makeMeeting().isUserAtLocation(farAway)).toBe(false);
    });

    it("widens the radius by the GPS accuracy", () => {
      expect(makeMeeting().isUserAtLocation(justOutside)).toBe(false);
      expect(makeMeeting().isUserAtLocation(justOutside, 30)).toBe(true);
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

    it("uses GPS accuracy when given", () => {
      expect(makeMeeting().checkIn(justOutside, NOW, 30)).toBe(true);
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

    it("fails before the window opens without notifying", () => {
      const meeting = makeMeeting(hoursFromNow(1), hoursFromNow(2));
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(atMeeting)).toBe(false);
      expect(observer.onTaskExpired).not.toHaveBeenCalled();
    });

    it("expires the meeting when checking in after the window", () => {
      const meeting = makeMeeting(hoursFromNow(-2), hoursFromNow(-1));
      const observer = makeObserver();
      meeting.attachObserver(observer);

      expect(meeting.checkIn(atMeeting)).toBe(false);
      expect(meeting.getIsExpired()).toBe(true);
      expect(observer.onTaskExpired).toHaveBeenCalledWith(meeting);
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

  it("expires through checkExpiration() once the window closes", () => {
    const meeting = makeMeeting(hoursFromNow(-1), hoursFromNow(1));
    expect(meeting.checkExpiration()).toBe(false);

    jest.setSystemTime(hoursFromNow(2));

    expect(meeting.checkExpiration()).toBe(true);
  });
});

// ----------------------------------------------------------------------------
// ToDoTask
// ----------------------------------------------------------------------------
describe("ToDoTask", () => {
  it("rewards 20 coins", () => {
    expect(new ToDoTask("d1", "Laundry", hoursFromNow(3)).calculateRewardCoins()).toBe(20);
  });

  it.each([
    ["a negative extension cost", -1, 3],
    ["a negative extension limit", 5, -1],
    ["a fractional extension limit", 5, 1.5],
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

    it("does not change the Date passed to the constructor", () => {
      const original = hoursFromNow(3);
      const task = new ToDoTask("d1", "Laundry", original);

      task.requestDeadlineExtension(2);

      expect(original).toEqual(hoursFromNow(3));
    });

    it("charges the extension cost to observers", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3), true, 7);
      const observer = makeObserver();
      task.attachObserver(observer);

      task.requestDeadlineExtension(1);

      expect(observer.onTaskExtended).toHaveBeenCalledWith(task, 7);
    });

    it("can make an overdue task no longer overdue", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(-1));
      expect(task.isOverdue()).toBe(true);

      task.requestDeadlineExtension(2);

      expect(task.isOverdue()).toBe(false);
    });

    it.each([0, -2, NaN, Infinity])("refuses %p hours", (hours) => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));

      expect(task.requestDeadlineExtension(hours)).toBe(false);
      expect(task.getDueDate()).toEqual(hoursFromNow(3));
      expect(task.getExtensionsUsed()).toBe(0);
    });

    it("is refused when extensions are disabled", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3), false);

      expect(task.canExtend()).toBe(false);
      expect(task.requestDeadlineExtension(2)).toBe(false);
      expect(task.getExtensionsRemaining()).toBe(0);
    });

    it("is refused once the task is completed", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(3));
      task.markAsCompleted();

      expect(task.requestDeadlineExtension(2)).toBe(false);
      expect(task.getDueDate()).toEqual(hoursFromNow(3));
    });

    it("is refused once the task has expired", () => {
      const task = new ToDoTask("d1", "Laundry", hoursFromNow(-1));
      task.checkExpiration();

      expect(task.requestDeadlineExtension(2)).toBe(false);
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

    it("allows 3 extensions by default", () => {
      expect(new ToDoTask("d1", "Laundry", hoursFromNow(3)).getExtensionsRemaining()).toBe(3);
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

    it("applies a custom multiplier", () => {
      expect(makeJoint(["u1"], 2).calculateRewardCoins()).toBe(60);
    });

    it("rounds fractional rewards down", () => {
      expect(makeJoint(["u1"], 1.25).calculateRewardCoins()).toBe(37);
    });
  });

  describe("constructor", () => {
    it("removes duplicate participants", () => {
      expect(makeJoint(["u1", "u2", "u1"]).getParticipantIds()).toEqual(["u1", "u2"]);
    });

    it("rejects an empty participant list", () => {
      expect(() => makeJoint([])).toThrow();
    });

    it("rejects an empty participant id", () => {
      expect(() => makeJoint(["u1", ""])).toThrow();
    });

    it.each([0.5, 0, -1, NaN])("rejects a multiplier of %p", (m) => {
      expect(() => makeJoint(["u1"], m)).toThrow();
    });

    it("returns a copy of the participant list", () => {
      const task = makeJoint();
      task.getParticipantIds().push("intruder");
      expect(task.getParticipantIds()).toEqual(["u1", "u2"]);
    });
  });

  describe("markParticipantDone", () => {
    it("does not complete the task until everyone is done", () => {
      const task = makeJoint();
      const observer = makeObserver();
      task.attachObserver(observer);

      expect(task.markParticipantDone("u1")).toBe(true);

      expect(task.getIsCompleted()).toBe(false);
      expect(task.verifyAllParticipantsAttended()).toBe(false);
      expect(task.getCompletedParticipantIds()).toEqual(["u1"]);
      expect(observer.onTaskCompleted).not.toHaveBeenCalled();
    });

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

    it("refuses the same participant twice", () => {
      const task = makeJoint();
      task.markParticipantDone("u1");
      expect(task.markParticipantDone("u1")).toBe(false);
    });

    it("refuses after the task has expired", () => {
      const task = new JointTask("j1", "Late", hoursFromNow(-1), ["u1"]);
      task.checkExpiration();
      expect(task.markParticipantDone("u1")).toBe(false);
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
