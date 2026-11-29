import {
  Accessory,
  FreeBeDay,
  JointTask,
  Location,
  MeetingEvent,
  Pet,
  ToDoTask,
  User,
} from "../../src/models";

const NOW = new Date("2026-03-15T12:00:00Z");
const HOUR = 60 * 60 * 1000;
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * HOUR);

const home = new Location(33.9806, -117.3755, 50, "Home");
const campus = new Location(33.9737, -117.3281, 100, "Bourns Hall");

const makeUser = (id = "u1", location: Location = home) =>
  new User(id, `user-${id}`, `${id}@example.com`, new Pet(`p-${id}`, "Mochi"), location);

const makeMeeting = (
  id = "m1",
  windowStart = hoursFromNow(-1),
  windowEnd = hoursFromNow(1)
) =>
  new MeetingEvent(id, "Team sync", hoursFromNow(1), campus, 60, windowStart, windowEnd);

// User has no getters for these lists, so read the private fields directly.
const inventoryOf = (user: User) => user["inventory"];
const friendsOf = (user: User) => user["friends"];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("User", () => {
  describe("constructor and getters", () => {
    it("stores the values passed in", () => {
      const pet = new Pet("p1", "Mochi");
      const user = new User("u1", "christian", "christian@example.com", pet, home);

      expect(user.getUserId()).toBe("u1");
      expect(user.getUsername()).toBe("christian");
      expect(user.getEmail()).toBe("christian@example.com");
      expect(user.getPet()).toBe(pet);
      expect(user.getCurrentLocation()).toBe(home);
    });

    it("starts with no tasks, items, friends, or streak", () => {
      const user = makeUser();

      expect(user.getPendingTasks()).toEqual([]);
      expect(inventoryOf(user)).toEqual([]);
      expect(friendsOf(user)).toEqual([]);
      expect(user["currentStreak"]).toBe(0);
    });
  });

  describe("setLocation", () => {
    it("replaces the current location", () => {
      const user = makeUser();

      user.setLocation(campus);

      expect(user.getCurrentLocation()).toBe(campus);
    });
  });

  describe("addTask", () => {
    it("adds the task to the pending list", () => {
      const user = makeUser();
      const task = new ToDoTask("t1", "Laundry", hoursFromNow(3));

      user.addTask(task);

      expect(user.getPendingTasks()).toEqual([task]);
    });

    it("attaches the user's pet as an observer of the task", () => {
      const user = makeUser();
      const task = new ToDoTask("t1", "Laundry", hoursFromNow(3));

      user.addTask(task);

      expect(task.observers).toContain(user.getPet());
    });

    it("rewards the pet when the task is completed", () => {
      const user = makeUser();
      const pet = user.getPet();
      pet.applyHealthChange(-50);
      const task = new JointTask("t1", "Group project", hoursFromNow(3), ["u1", "u2"]);

      user.addTask(task);
      task.markAsCompleted();

      expect(pet.getCoins()).toBe(45);
      expect(pet.getCurrentHealth()).toBe(60);
    });
  });

  describe("removeTask", () => {
    it("removes the task with the matching id and returns true", () => {
      const user = makeUser();
      const a = new ToDoTask("t1", "Laundry", hoursFromNow(3));
      const b = new ToDoTask("t2", "Dishes", hoursFromNow(3));
      user.addTask(a);
      user.addTask(b);

      expect(user.removeTask("t1")).toBe(true);
      expect(user.getPendingTasks()).toEqual([b]);
    });

    it("returns false and changes nothing when the id is unknown", () => {
      const user = makeUser();
      const task = new ToDoTask("t1", "Laundry", hoursFromNow(3));
      user.addTask(task);

      expect(user.removeTask("nope")).toBe(false);
      expect(user.getPendingTasks()).toEqual([task]);
    });

    it("returns false on a user with no tasks", () => {
      expect(makeUser().removeTask("t1")).toBe(false);
    });

    it("removes only the first task when two share an id", () => {
      const user = makeUser();
      const first = new ToDoTask("dup", "First", hoursFromNow(3));
      const second = new ToDoTask("dup", "Second", hoursFromNow(3));
      user.addTask(first);
      user.addTask(second);

      user.removeTask("dup");

      expect(user.getPendingTasks()).toEqual([second]);
    });
  });

  describe("getPendingTasks", () => {
    it("leaves out completed tasks", () => {
      const user = makeUser();
      const done = new ToDoTask("t1", "Laundry", hoursFromNow(3));
      const pending = new ToDoTask("t2", "Dishes", hoursFromNow(3));
      user.addTask(done);
      user.addTask(pending);

      done.markAsCompleted();

      expect(user.getPendingTasks()).toEqual([pending]);
    });

    it("still includes overdue tasks that are not completed", () => {
      const user = makeUser();
      const overdue = new ToDoTask("t1", "Laundry", hoursFromNow(-3));
      user.addTask(overdue);

      expect(user.getPendingTasks()).toEqual([overdue]);
    });
  });

  describe("addItemToInventory", () => {
    it("adds items in order, including duplicates", () => {
      const user = makeUser();
      const hat = new Accessory("a1", "Party Hat", 100, "head");
      const pass = new FreeBeDay("f1", "Day Off", 250);

      user.addItemToInventory(hat);
      user.addItemToInventory(pass);
      user.addItemToInventory(pass);

      expect(inventoryOf(user)).toEqual([hat, pass, pass]);
    });
  });

  describe("addFriend", () => {
    it("adds a friend", () => {
      const user = makeUser("u1");
      const friend = makeUser("u2");

      user.addFriend(friend);

      expect(friendsOf(user)).toEqual([friend]);
    });

    it("does not add the same friend twice", () => {
      const user = makeUser("u1");
      const friend = makeUser("u2");

      user.addFriend(friend);
      user.addFriend(friend);

      expect(friendsOf(user)).toHaveLength(1);
    });

    it("is one-directional", () => {
      // Documents current behavior: the friend's list is not updated.
      const user = makeUser("u1");
      const friend = makeUser("u2");

      user.addFriend(friend);

      expect(friendsOf(friend)).toEqual([]);
    });
  });

  describe("checkInToMeeting", () => {
    it("succeeds when the user is at the meeting during the window", () => {
      const user = makeUser("u1", campus);
      const meeting = makeMeeting();
      user.addTask(meeting);

      expect(user.checkInToMeeting("m1")).toBe(true);
      expect(meeting.getIsCompleted()).toBe(true);
      expect(user.getPet().getCoins()).toBe(50);
      expect(user.getPendingTasks()).toEqual([]);
    });

    it("fails when the user is somewhere else", () => {
      const user = makeUser("u1", home);
      const meeting = makeMeeting();
      user.addTask(meeting);

      expect(user.checkInToMeeting("m1")).toBe(false);
      expect(meeting.getIsCompleted()).toBe(false);
    });

    it("uses the location set by setLocation", () => {
      const user = makeUser("u1", home);
      user.addTask(makeMeeting());

      expect(user.checkInToMeeting("m1")).toBe(false);
      user.setLocation(campus);
      expect(user.checkInToMeeting("m1")).toBe(true);
    });

    it("hurts the pet when checking in after the window closes", () => {
      const user = makeUser("u1", campus);
      user.addTask(makeMeeting("m1", hoursFromNow(-2), hoursFromNow(-1)));

      expect(user.checkInToMeeting("m1")).toBe(false);
      expect(user.getPet().getCurrentHealth()).toBe(85);
    });

    it("returns false when no task has that id", () => {
      const user = makeUser("u1", campus);
      user.addTask(makeMeeting());

      expect(user.checkInToMeeting("unknown")).toBe(false);
    });

    it("returns false when the task is not a MeetingEvent", () => {
      const user = makeUser("u1", campus);
      const todo = new ToDoTask("t1", "Laundry", hoursFromNow(3));
      user.addTask(todo);

      expect(user.checkInToMeeting("t1")).toBe(false);
      expect(todo.getIsCompleted()).toBe(false);
    });

    it("returns false for a meeting that was removed", () => {
      const user = makeUser("u1", campus);
      user.addTask(makeMeeting());
      user.removeTask("m1");

      expect(user.checkInToMeeting("m1")).toBe(false);
    });
  });
});
