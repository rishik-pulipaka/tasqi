import {
  Accessory,
  FreeBeDay,
  JointTask,
  Location,
  MeetingEvent,
  Pet,
  PetState,
  Theme,
  ToDoTask,
  User,
  type TaskReminderService,
} from "../../src/models";

// Local-time dates so day boundaries match dayKey() in every timezone.
const NOW = new Date(2026, 2, 15, 12, 0, 0);
const HOUR = 60 * 60 * 1000;
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * HOUR);
const day = (offset: number, hour = 12) => new Date(2026, 2, 15 + offset, hour);

const home = new Location(33.9806, -117.3755, 50, "Home");
const campus = new Location(33.9737, -117.3281, 100, "Bourns Hall");
const justOutsideCampus = new Location(33.9748, -117.3281); // ~122 m away

const makeUser = (id = "u1", location: Location = home, reminders?: TaskReminderService) =>
  new User(id, `user-${id}`, `${id}@example.com`, new Pet(`p-${id}`, "Mochi"), location, reminders);

const makeMeeting = (id = "m1", windowStart = hoursFromNow(-1), windowEnd = hoursFromNow(1)) =>
  new MeetingEvent(id, "Team sync", hoursFromNow(1), campus, 60, windowStart, windowEnd);

const todo = (id: string, due: Date = hoursFromNow(3)) => new ToDoTask(id, `Task ${id}`, due);

const makeReminders = (): jest.Mocked<TaskReminderService> => ({
  scheduleTaskReminder: jest.fn(),
  cancelNotification: jest.fn(),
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

    it("starts with no tasks, items, friends, streak, or theme", () => {
      const user = makeUser();

      expect(user.getTasks()).toEqual([]);
      expect(user.getInventory()).toEqual([]);
      expect(user.getFriends()).toEqual([]);
      expect(user.getCurrentStreak()).toBe(0);
      expect(user.getActiveThemeKey()).toBeNull();
    });

    it.each([
      ["an empty id", "", "name", "a@b.co"],
      ["an empty username", "u1", " ", "a@b.co"],
      ["a malformed email", "u1", "name", "not-an-email"],
    ])("rejects %s", (_label, id, name, email) => {
      expect(() => new User(id, name, email, new Pet("p", "M"), home)).toThrow();
    });
  });

  describe("setLocation", () => {
  });

  // --------------------------------------------------------------------------
  describe("tasks", () => {

    it("addTask rejects a duplicate id", () => {
      const user = makeUser();
      user.addTask(todo("t1"));

      expect(user.addTask(todo("t1"))).toBe(false);
      expect(user.getTasks()).toHaveLength(1);
    });

    it("addTask rejects a JointTask the user isn't part of", () => {
      const user = makeUser("u1");
      const joint = new JointTask("j1", "Group", hoursFromNow(3), ["u2", "u3"]);

      expect(user.addTask(joint)).toBe(false);
    });

    it("rewards the pet when a task is completed", () => {
      const user = makeUser();
      const pet = user.getPet();
      pet.applyHealthChange(-50);
      user.addTask(todo("t1"));

      user.completeTask("t1");

      expect(pet.getCoins()).toBe(20);
      expect(pet.getCurrentHealth()).toBe(60);
    });

    describe("removeTask", () => {

      it("unsubscribes, so a removed task can't reward the pet", () => {
        const user = makeUser();
        const task = todo("t1");
        user.addTask(task);
        user.removeTask("t1");

        task.markAsCompleted();

        expect(task.hasObserver(user)).toBe(false);
        expect(user.getPet().getCoins()).toBe(0);
      });

      it("returns false for an unknown id", () => {
        const user = makeUser();
        user.addTask(todo("t1"));

        expect(user.removeTask("nope")).toBe(false);
        expect(user.getTasks()).toHaveLength(1);
      });
    });

    describe("getPendingTasks", () => {
      it("leaves out completed and expired tasks", () => {
        const user = makeUser();
        const done = todo("t1");
        const expired = todo("t2", hoursFromNow(-1));
        const pending = todo("t3");
        [done, expired, pending].forEach((t) => user.addTask(t));

        user.completeTask("t1");
        user.checkExpirations();

        expect(user.getPendingTasks()).toEqual([pending]);
      });
    });

    describe("completeTask / uncompleteTask / toggleTask", () => {
      it("toggles a ToDoTask and pays the reward only once", () => {
        const user = makeUser();
        user.addTask(todo("t1"));

        expect(user.toggleTask("t1")).toBe(true); // done
        expect(user.toggleTask("t1")).toBe(true); // undone
        expect(user.toggleTask("t1")).toBe(true); // done again

        expect(user.getTask("t1")!.getIsCompleted()).toBe(true);
        expect(user.getPet().getCoins()).toBe(20);
      });

      it("returns false for an unknown id", () => {
        const user = makeUser();
        expect(user.completeTask("x")).toBe(false);
        expect(user.uncompleteTask("x")).toBe(false);
        expect(user.toggleTask("x")).toBe(false);
      });

      it("refuses to complete a meeting (use checkInToMeeting)", () => {
        const user = makeUser("u1", campus);
        user.addTask(makeMeeting());

        expect(user.completeTask("m1")).toBe(false);
        expect(user.getTask("m1")!.getIsCompleted()).toBe(false);
      });

      it("marks only this user's part of a JointTask", () => {
        const joint = new JointTask("j1", "Group", hoursFromNow(3), ["u1", "u2"]);
        const alice = makeUser("u1");
        const bob = makeUser("u2");
        alice.addTask(joint);
        bob.addTask(joint);

        expect(alice.toggleTask("j1")).toBe(true);
        expect(joint.getIsCompleted()).toBe(false);
        expect(joint.getCompletedParticipantIds()).toEqual(["u1"]);

        expect(alice.toggleTask("j1")).toBe(true); // alice un-checks
        expect(joint.getCompletedParticipantIds()).toEqual([]);
      });

      it("rewards every participant's pet when a JointTask finishes", () => {
        const joint = new JointTask("j1", "Group", hoursFromNow(3), ["u1", "u2"]);
        const alice = makeUser("u1");
        const bob = makeUser("u2");
        alice.addTask(joint);
        bob.addTask(joint);

        alice.completeTask("j1");
        bob.completeTask("j1");

        expect(joint.getIsCompleted()).toBe(true);
        expect(alice.getPet().getCoins()).toBe(45);
        expect(bob.getPet().getCoins()).toBe(45);
      });
    });

    describe("checkExpirations", () => {

      it("does not penalize the same task twice", () => {
        const user = makeUser();
        user.addTask(todo("t1", hoursFromNow(-1)));

        user.checkExpirations();
        expect(user.checkExpirations()).toEqual([]);

        expect(user.getPet().getCurrentHealth()).toBe(85);
      });
    });

    it("charges the pet for a deadline extension", () => {
      const user = makeUser();
      const task = new ToDoTask("t1", "Essay", hoursFromNow(3), true, 8);
      user.addTask(task);

      task.requestDeadlineExtension(2);

      expect(user.getPet().getCurrentHealth()).toBe(92);
    });
  });

  // --------------------------------------------------------------------------
  describe("checkInToMeeting", () => {

    it("uses the location and GPS accuracy from setLocation", () => {
      const user = makeUser("u1", home);
      user.addTask(makeMeeting());

      user.setLocation(justOutsideCampus);
      expect(user.checkInToMeeting("m1")).toBe(false);

      user.setLocation(justOutsideCampus, 30);
      expect(user.checkInToMeeting("m1")).toBe(true);
    });

    it("returns false for a meeting that was removed", () => {
      const user = makeUser("u1", campus);
      user.addTask(makeMeeting());
      user.removeTask("m1");

      expect(user.checkInToMeeting("m1")).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  describe("reminders", () => {

    it("are not scheduled for a task that is already done", () => {
      const reminders = makeReminders();
      const user = makeUser("u1", home, reminders);
      const task = todo("t1");
      task.restoreState({ isCompleted: true });

      user.addTask(task);

      expect(reminders.scheduleTaskReminder).not.toHaveBeenCalled();
    });

    it("are detached and cancelled when a task is removed", () => {
      const reminders = makeReminders();
      const user = makeUser("u1", home, reminders);
      const task = todo("t1");
      user.addTask(task);

      user.removeTask("t1");

      expect(task.hasObserver(reminders)).toBe(false);
      expect(reminders.cancelNotification).toHaveBeenCalledWith("t1");
    });
  });

  // --------------------------------------------------------------------------
  describe("inventory", () => {

    it("won't add a second copy of a non-consumable", () => {
      const user = makeUser();
      user.addItemToInventory(new Accessory("a1", "Party Hat", 100, "head"));

      expect(user.addItemToInventory(new Accessory("a1", "Party Hat", 100, "head"))).toBe(false);
      expect(user.countItem("a1")).toBe(1);
    });

    it("removes one copy and returns it", () => {
      const user = makeUser();
      const pass = new FreeBeDay("f1", "Day Off", 50);
      user.addItemToInventory(pass);
      user.addItemToInventory(pass);

      expect(user.removeItemFromInventory("f1")).toBe(pass);
      expect(user.countItem("f1")).toBe(1);
      expect(user.removeItemFromInventory("zzz")).toBeUndefined();
    });

    describe("accessories", () => {
      it("equips only accessories the user owns", () => {
        const user = makeUser();
        const hat = new Accessory("a1", "Party Hat", 100, "head");

        expect(user.equipAccessory("a1")).toBe(false);

        user.addItemToInventory(hat);
        expect(user.equipAccessory("a1")).toBe(true);
        expect(user.getPet().getAccessory("head")).toBe(hat);
      });

      it("unequips by slot", () => {
        const user = makeUser();
        user.addItemToInventory(new Accessory("a1", "Party Hat", 100, "head"));
        user.equipAccessory("a1");

        expect(user.unequipAccessory("head")).toBe(true);
        expect(user.getPet().getAccessory("head")).toBeUndefined();
      });

      it("unequips an accessory when it's removed from the inventory", () => {
        const user = makeUser();
        user.addItemToInventory(new Accessory("a1", "Party Hat", 100, "head"));
        user.equipAccessory("a1");

        user.removeItemFromInventory("a1");

        expect(user.getPet().getAccessory("head")).toBeUndefined();
      });

    });

    describe("themes", () => {
      it("activates only owned themes", () => {
        const user = makeUser();
        expect(user.setActiveTheme("t1")).toBe(false);

        user.addItemToInventory(new Theme("t1", "Midnight", 200, "dark"));
        expect(user.setActiveTheme("t1")).toBe(true);
        expect(user.getActiveThemeKey()).toBe("dark");
      });

      it("goes back to the default with null", () => {
        const user = makeUser();
        user.addItemToInventory(new Theme("t1", "Midnight", 200, "dark"));
        user.setActiveTheme("t1");

        expect(user.setActiveTheme(null)).toBe(true);
        expect(user.getActiveThemeKey()).toBeNull();
      });

      it("deactivates a theme removed from the inventory", () => {
        const user = makeUser();
        user.addItemToInventory(new Theme("t1", "Midnight", 200, "dark"));
        user.setActiveTheme("t1");

        user.removeItemFromInventory("t1");

        expect(user.getActiveThemeKey()).toBeNull();
      });
    });
  });

  // --------------------------------------------------------------------------
  describe("FreeBeDays", () => {

    it("fails without a pass", () => {
      expect(makeUser().useFreeBeDay(day(0))).toBe(false);
    });

    it("won't waste a pass on a day that is already protected", () => {
      const user = makeUser();
      user.addItemToInventory(new FreeBeDay("f1", "Day Off", 50));
      user.addItemToInventory(new FreeBeDay("f1", "Day Off", 50));
      user.useFreeBeDay(day(0));

      expect(user.useFreeBeDay(day(0))).toBe(false);
      expect(user.countItem("f1")).toBe(1);
    });

    it("stops missed tasks on protected days from hurting the pet", () => {
      const user = makeUser();
      user.addItemToInventory(new FreeBeDay("f1", "Day Off", 50));
      user.useFreeBeDay(day(0));
      user.addTask(todo("t1", day(0, 9)));

      user.checkExpirations(day(0, 18));

      expect(user.getTask("t1")!.getIsExpired()).toBe(true);
      expect(user.getPet().getCurrentHealth()).toBe(100);
    });
  });

  // --------------------------------------------------------------------------
  describe("friends", () => {

    it("won't add the same person twice, even as a different object", () => {
      const alice = makeUser("u1");
      alice.addFriend(makeUser("u2"));

      expect(alice.addFriend(makeUser("u2"))).toBe(false);
      expect(alice.getFriends()).toHaveLength(1);
    });

    it("won't let a user add themselves", () => {
      const alice = makeUser("u1");

      expect(alice.addFriend(alice)).toBe(false);
      expect(alice.addFriend(makeUser("u1"))).toBe(false);
      expect(alice.getFriends()).toEqual([]);
    });

    it("removeFriend removes both sides", () => {
      const alice = makeUser("u1");
      const bob = makeUser("u2");
      alice.addFriend(bob);

      expect(alice.removeFriend("u2")).toBe(true);

      expect(alice.isFriend("u2")).toBe(false);
      expect(bob.isFriend("u1")).toBe(false);
      expect(alice.removeFriend("u2")).toBe(false);
    });

  });

  // --------------------------------------------------------------------------
  describe("closeDay (streak)", () => {
    it("extends the streak when every task due that day is done", () => {
      const user = makeUser();
      user.addTask(todo("t1", day(0, 9)));
      user.addTask(todo("t2", day(0, 15)));
      user.completeTask("t1");
      user.completeTask("t2");

      expect(user.closeDay(day(0))).toBe("STREAK_EXTENDED");
      expect(user.getCurrentStreak()).toBe(1);
      expect(user.getLastClosedDay()).toBe("2026-03-15");
    });

    it("resets the streak when a task was missed", () => {
      const user = makeUser();
      user.restoreState({ currentStreak: 4 });
      user.addTask(todo("t1", day(0, 9)));

      expect(user.closeDay(day(0))).toBe("STREAK_RESET");
      expect(user.getCurrentStreak()).toBe(0);
    });

    it("keeps the streak on a FreeBeDay-protected day", () => {
      const user = makeUser();
      user.restoreState({ currentStreak: 4 });
      user.addItemToInventory(new FreeBeDay("f1", "Day Off", 50));
      user.useFreeBeDay(day(0));

      expect(user.closeDay(day(0))).toBe("PROTECTED");
      expect(user.getCurrentStreak()).toBe(4);
    });

    it("only closes each day once, in order", () => {
      const user = makeUser();
      user.addTask(todo("t1", day(0, 9)));
      user.completeTask("t1");
      user.closeDay(day(0));

      expect(user.closeDay(day(0))).toBe("ALREADY_CLOSED");
      expect(user.closeDay(day(-1))).toBe("ALREADY_CLOSED");
      expect(user.getCurrentStreak()).toBe(1);
    });

    it("counts recovery days for a passed-out pet and revives it after 3", () => {
      const user = makeUser();
      const pet = user.getPet();
      pet.applyHealthChange(-100);
      expect(pet.getState()).toBe(PetState.DEAD_PASSED_OUT);

      for (let d = 0; d < 3; d++) {
        user.addTask(todo(`t${d}`, day(d, 9)));
        user.completeTask(`t${d}`);
        user.closeDay(day(d));
      }

      expect(pet.getRecoveryStreakDays()).toBe(3);
      expect(pet.recoverFromPassOut()).toBe(true);
      expect(pet.getCurrentHealth()).toBe(50);
    });

  });

  // --------------------------------------------------------------------------
  describe("toData / restoreState", () => {
    it("round-trips streak, closed day, protected days and theme", () => {
      const user = makeUser();
      user.addItemToInventory(new FreeBeDay("f1", "Day Off", 50));
      user.addItemToInventory(new Theme("t1", "Midnight", 200, "dark"));
      user.useFreeBeDay(day(2));
      user.setActiveTheme("t1");
      user.addTask(todo("x", day(0, 9)));
      user.completeTask("x");
      user.closeDay(day(0));

      const copy = makeUser();
      copy.restoreState(user.toData());

      expect(copy.toData()).toEqual({
        currentStreak: 1,
        lastClosedDay: "2026-03-15",
        protectedDays: ["2026-03-17"],
        activeThemeKey: "dark",
      });
    });

    it("ignores an invalid streak", () => {
      const user = makeUser();
      user.restoreState({ currentStreak: -3 });
      expect(user.getCurrentStreak()).toBe(0);
    });
  });
});
