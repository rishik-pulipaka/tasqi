import { Pet, PetState, ToDoTask, User, type PetData, type UserData } from "../../src/models";
import {
  closeFinishedDays,
  createTask,
  runWithUser,
  toUi,
  type UiTask,
} from "../../src/models/taskBridge";
import { Location } from "../../src/models/Location";
import { dayKey } from "../../src/utils/dates";

// Local-time dates so day boundaries match dayKey() in every timezone.
const NOW = new Date(2026, 2, 15, 12, 0, 0);
const at = (hour: number, minute = 0, dayOffset = 0) =>
  new Date(2026, 2, 15 + dayOffset, hour, minute);
const day = (offset: number) => at(12, 0, offset);

const petAt = (currentHealth: number): PetData => ({
  currentHealth,
  coins: 0,
  recoveryStreakDays: 0,
});

const freshUserData = (lastClosedDay: string | null = null): UserData => ({
  currentStreak: 0,
  lastClosedDay,
  protectedDays: [],
  activeThemeKey: null,
});

let nextId = 1;
// A plain task like the ones kept in AppContext. Due today at `time` unless told otherwise.
const uiTask = (overrides: Partial<UiTask> = {}): UiTask => ({
  id: nextId++,
  title: "Test task",
  time: "9:00 AM",
  date: dayKey(NOW),
  done: false,
  ...overrides,
});

// A completed task due on the day `offset` days from NOW
const doneOn = (offset: number): UiTask =>
  uiTask({ date: dayKey(day(offset)), done: true, rewarded: true });

const makeUser = (health = 100) => {
  const pet = new Pet("p1", "Mochi");
  pet.applyHealthChange(health - 100);
  return new User("u1", "tasqi-user", "", pet, new Location(0, 0));
};

const completedTodo = (id: string, due: Date) => {
  const task = new ToDoTask(id, `Task ${id}`, due);
  task.restoreState({ isCompleted: true, rewardGranted: true });
  return task;
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("runWithUser (rebuild safety)", () => {
  it("rewards health and coins when a task is completed", () => {
    const task = uiTask({ time: "11:59 PM" });

    const next = runWithUser([task], petAt(50), (u) => u.toggleTask(String(task.id)));

    expect(next.pet.currentHealth).toBe(60);
    expect(next.pet.coins).toBe(20);
    expect(next.tasks[0]).toMatchObject({ id: task.id, done: true, rewarded: true });
  });

  it("pays the reward only once across uncheck / re-check rebuilds", () => {
    const task = uiTask({ time: "11:59 PM" });
    const toggle = (u: User) => u.toggleTask(String(task.id));

    const done = runWithUser([task], petAt(50), toggle);
    const unchecked = runWithUser(done.tasks, done.pet, toggle);
    const rechecked = runWithUser(unchecked.tasks, unchecked.pet, toggle);

    expect(unchecked.tasks[0].done).toBe(false);
    expect(rechecked.tasks[0].done).toBe(true);
    expect(rechecked.pet.currentHealth).toBe(60);
    expect(rechecked.pet.coins).toBe(20);
  });

  it("penalizes an overdue, incomplete task once and saves the expired flag", () => {
    const task = uiTask({ time: "9:00 AM" }); // NOW is noon

    const first = runWithUser([task], petAt(100));
    const second = runWithUser(first.tasks, first.pet);

    expect(first.pet.currentHealth).toBe(85);
    expect(first.tasks[0].expired).toBe(true);
    expect(second.pet.currentHealth).toBe(85);
  });

  it("gives no reward for completing a task after it expired", () => {
    const task = uiTask({ time: "9:00 AM" });

    const expired = runWithUser([task], petAt(100));
    const late = runWithUser(expired.tasks, expired.pet, (u) => u.toggleTask(String(task.id)));

    expect(late.tasks[0].done).toBe(true);
    expect(late.pet.currentHealth).toBe(85);
    expect(late.pet.coins).toBe(0);
  });

  it("changes nothing when nothing happened", () => {
    const task = uiTask({ time: "11:59 PM" });

    const next = runWithUser([task], petAt(70));

    expect(next.pet).toEqual(petAt(70));
    expect(next.tasks[0]).toMatchObject(task);
    expect(next.tasks[0]).toMatchObject({ rewarded: false, expired: false });
  });

  it("keeps type, location, calendar event id and time label through a rebuild", () => {
    const task = uiTask({
      time: "11:30 PM",
      type: "class",
      location: { name: "Bourns Hall", lat: 33.9737, lng: -117.3281 },
      calendarEventId: "evt-1",
    });

    const next = runWithUser([task], petAt(100));

    expect(next.tasks[0]).toMatchObject({
      time: "11:30 PM",
      type: "class",
      location: { name: "Bourns Hall", lat: 33.9737, lng: -117.3281 },
      calendarEventId: "evt-1",
    });
  });

  it("works without userData and returns default day progress", () => {
    const next = runWithUser([], petAt(100));

    expect(next.user).toMatchObject({ currentStreak: 0, lastClosedDay: null });
  });
});

describe("time label -> deadline", () => {
  // Overdue just after the deadline, not just before it
  const isOverdueAt = (time: string, now: Date) => {
    jest.setSystemTime(now);
    return runWithUser([uiTask({ time })], petAt(100)).tasks[0].expired;
  };

  it.each([
    ["9:00 AM", at(8, 59), at(9, 1)],
    ["12:30 AM", at(0, 29), at(0, 31)], // just after midnight, not noon
    ["12:30 PM", at(12, 29), at(12, 31)], // just after noon
    ["4:00 PM", at(15, 59), at(16, 1)],
    ["whenever", at(11, 59), at(12, 1)], // unreadable -> noon
  ])("%s", (time, before, after) => {
    expect(isOverdueAt(time, before)).toBe(false);
    expect(isOverdueAt(time, after)).toBe(true);
  });

  it("reads back the time label the app itself writes", () => {
    const task = createTask("Lab report", at(9, 0), "assignment");
    const ui = toUi(task); // label from toLocaleTimeString, e.g. "9:00 AM"

    jest.setSystemTime(at(8, 59));
    expect(runWithUser([ui], petAt(100)).tasks[0].expired).toBe(false);
    jest.setSystemTime(at(9, 1));
    expect(runWithUser([ui], petAt(100)).tasks[0].expired).toBe(true);
  });
});

describe("closeFinishedDays", () => {
  it("settles only yesterday the first time", () => {
    const user = makeUser();

    closeFinishedDays(user, NOW);

    expect(user.getLastClosedDay()).toBe(dayKey(day(-1)));
  });

  it("settles nothing when called again the same day", () => {
    const user = makeUser();
    user.addTask(completedTodo("t1", day(-1)));
    closeFinishedDays(user, NOW);

    closeFinishedDays(user, at(18));

    expect(user.getLastClosedDay()).toBe(dayKey(day(-1)));
    expect(user.getCurrentStreak()).toBe(1);
  });

  it("settles every missed day in order after time away", () => {
    const user = makeUser();
    user.restoreState({ lastClosedDay: dayKey(day(-4)) });
    for (const d of [-3, -2, -1]) user.addTask(completedTodo(`t${d}`, day(d)));

    closeFinishedDays(user, NOW);

    expect(user.getLastClosedDay()).toBe(dayKey(day(-1)));
    expect(user.getCurrentStreak()).toBe(3);
  });

  it("never settles today, even late in the evening", () => {
    const user = makeUser();
    user.restoreState({ lastClosedDay: dayKey(day(-1)) });
    user.addTask(completedTodo("today", at(9)));

    closeFinishedDays(user, at(23, 59));

    expect(user.getLastClosedDay()).toBe(dayKey(day(-1)));
    expect(user.getCurrentStreak()).toBe(0);
  });

  it("crosses month and year boundaries", () => {
    const user = makeUser();
    user.restoreState({ lastClosedDay: "2026-12-30" });
    user.addTask(completedTodo("nye", new Date(2026, 11, 31, 9)));
    user.addTask(completedTodo("ny", new Date(2027, 0, 1, 9)));

    closeFinishedDays(user, new Date(2027, 0, 2, 12));

    expect(user.getLastClosedDay()).toBe("2027-01-01");
    expect(user.getCurrentStreak()).toBe(2);
  });

  it("revives a passed-out pet at 50% after 3 completed days", () => {
    const user = makeUser(0);
    user.restoreState({ lastClosedDay: dayKey(day(-4)) });
    for (const d of [-3, -2, -1]) user.addTask(completedTodo(`t${d}`, day(d)));

    closeFinishedDays(user, NOW);

    expect(user.getPet().getCurrentHealth()).toBe(50);
    expect(user.getPet().getState()).toBe(PetState.SAD);
  });

  it("does not revive after 2 good days and a missed day", () => {
    const user = makeUser(0);
    user.restoreState({ lastClosedDay: dayKey(day(-4)) });
    user.addTask(completedTodo("t-3", day(-3)));
    user.addTask(completedTodo("t-2", day(-2)));
    user.addTask(new ToDoTask("missed", "Missed", day(-1)));

    closeFinishedDays(user, NOW);

    expect(user.getPet().isPassedOut()).toBe(true);
    expect(user.getPet().getRecoveryStreakDays()).toBe(0);
  });

  it("does not revive when one of the days had no tasks", () => {
    const user = makeUser(0);
    user.restoreState({ lastClosedDay: dayKey(day(-4)) });
    user.addTask(completedTodo("t-3", day(-3)));
    user.addTask(completedTodo("t-1", day(-1))); // nothing due on day -2

    closeFinishedDays(user, NOW);

    expect(user.getPet().isPassedOut()).toBe(true);
  });

  it("leaves a healthy pet's health alone", () => {
    const user = makeUser(80);
    user.restoreState({ lastClosedDay: dayKey(day(-4)) });
    for (const d of [-3, -2, -1]) user.addTask(completedTodo(`t${d}`, day(d)));

    closeFinishedDays(user, NOW);

    expect(user.getPet().getCurrentHealth()).toBe(80);
  });
});

describe("UserData through runWithUser (as AppContext uses it)", () => {
  it("carries the streak and last closed day from one call to the next", () => {
    const first = runWithUser([doneOn(-1)], petAt(100), closeFinishedDays, freshUserData());
    expect(first.user).toMatchObject({ currentStreak: 1, lastClosedDay: dayKey(day(-1)) });

    jest.setSystemTime(at(12, 0, 1)); // the next day
    const second = runWithUser(
      [...first.tasks, doneOn(0)],
      first.pet,
      closeFinishedDays,
      first.user
    );

    expect(second.user).toMatchObject({ currentStreak: 2, lastClosedDay: dayKey(NOW) });
  });

  it("revives a passed-out pet end to end", () => {
    const tasks = [doneOn(-3), doneOn(-2), doneOn(-1)];

    const next = runWithUser(tasks, petAt(0), closeFinishedDays, freshUserData(dayKey(day(-4))));

    expect(next.pet.currentHealth).toBe(50);
    expect(next.pet.recoveryStreakDays).toBe(0);
  });
});

describe("createTask", () => {
  it("builds a task that keeps its type and location through toUi", () => {
    const when = at(14, 30, 2);
    const place = { name: "Library", lat: 33.97, lng: -117.32 };

    const ui = toUi(createTask("Study", when, "chore", place));

    expect(ui).toMatchObject({
      title: "Study",
      date: dayKey(when),
      done: false,
      type: "chore",
      location: place,
      rewarded: false,
      expired: false,
    });
    expect(typeof ui.id).toBe("number");
  });
});

describe("runWithUser with a reminder service", () => {
  const fakeReminders = () => ({
    scheduleTaskReminder: jest.fn(),
    cancelNotification: jest.fn(),
    onTaskCompleted: jest.fn(),
    onTaskExpired: jest.fn(),
  });

  it("asks for a reminder for each pending task only", () => {
    const reminders = fakeReminders();
    const pending = uiTask({ time: "11:59 PM" });
    const done = uiTask({ time: "11:59 PM", done: true });

    runWithUser([pending, done], petAt(100), undefined, undefined, reminders);

    expect(reminders.scheduleTaskReminder).toHaveBeenCalledTimes(1);
    expect(reminders.scheduleTaskReminder.mock.calls[0][0].getTaskId()).toBe(
      String(pending.id)
    );
  });

  it("tells the reminder service when a task is completed", () => {
    const reminders = fakeReminders();
    const task = uiTask({ time: "11:59 PM" });

    runWithUser([task], petAt(100), (user) => user.completeTask(String(task.id)), undefined, reminders);

    expect(reminders.onTaskCompleted).toHaveBeenCalledTimes(1);
  });

  it("cancels the reminder when a task is removed", () => {
    const reminders = fakeReminders();
    const task = uiTask({ time: "11:59 PM" });

    runWithUser([task], petAt(100), (user) => user.removeTask(String(task.id)), undefined, reminders);

    expect(reminders.cancelNotification).toHaveBeenCalledWith(String(task.id));
  });
});
