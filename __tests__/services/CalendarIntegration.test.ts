import { ToDoTask } from "../../src/models";
import {
  CalendarIntegration,
  type CalendarSource,
} from "../../src/services/CalendarIntegration";
import type { CalendarEventItem } from "../../src/utils/calendar";

const START = new Date("2026-03-15T00:00:00Z");
const END = new Date("2026-03-22T00:00:00Z");

const event = (overrides: Partial<CalendarEventItem> = {}): CalendarEventItem => ({
  id: "e1",
  title: "Lecture",
  start: new Date("2026-03-16T17:00:00Z"),
  end: new Date("2026-03-16T18:00:00Z"),
  allDay: false,
  calendarTitle: "School",
  ...overrides,
});

const makeSource = (
  events: CalendarEventItem[] = [],
  { has = true, request = true } = {}
): jest.Mocked<CalendarSource> => ({
  hasAccess: jest.fn(async () => has),
  requestAccess: jest.fn(async () => request),
  fetchEvents: jest.fn(async (_start: Date, _end: Date) => events),
});

describe("CalendarIntegration", () => {
  describe("authorize", () => {
    it("uses existing permission without asking", async () => {
      const source = makeSource();
      const cal = new CalendarIntegration("", source);

      expect(await cal.authorize()).toBe(true);
      expect(cal.getIsAuthorized()).toBe(true);
      expect(source.requestAccess).not.toHaveBeenCalled();
    });

    it("asks for permission when it doesn't have it", async () => {
      const source = makeSource([], { has: false, request: true });
      const cal = new CalendarIntegration("", source);

      expect(await cal.authorize()).toBe(true);
      expect(source.requestAccess).toHaveBeenCalled();
    });

    it("stays unauthorized when the user says no", async () => {
      const cal = new CalendarIntegration("", makeSource([], { has: false, request: false }));

      expect(await cal.authorize()).toBe(false);
      expect(cal.getIsAuthorized()).toBe(false);
    });
  });

  describe("syncWithExternalCalendar", () => {
    it("turns events into ToDoTasks due at the event start", async () => {
      const cal = new CalendarIntegration("", makeSource([event()]));

      const tasks = await cal.syncWithExternalCalendar(START, END);

      expect(tasks).toHaveLength(1);
      expect(tasks[0]).toBeInstanceOf(ToDoTask);
      expect(tasks[0].getTaskId()).toBe("cal-e1");
      expect(tasks[0].getTitle()).toBe("Lecture");
      expect(tasks[0].getDueDate()).toEqual(new Date("2026-03-16T17:00:00Z"));
    });

    it("passes the date range through", async () => {
      const source = makeSource();
      await new CalendarIntegration("", source).syncWithExternalCalendar(START, END);
      expect(source.fetchEvents).toHaveBeenCalledWith(START, END);
    });

    it("skips all-day events", async () => {
      const cal = new CalendarIntegration("", makeSource([event({ allDay: true })]));
      expect(await cal.syncWithExternalCalendar(START, END)).toEqual([]);
    });

    it("only imports from the named calendar when one is given", async () => {
      const cal = new CalendarIntegration(
        "School",
        makeSource([event({ id: "a" }), event({ id: "b", calendarTitle: "Work" })])
      );

      const tasks = await cal.syncWithExternalCalendar(START, END);

      expect(tasks.map((t) => t.getTaskId())).toEqual(["cal-a"]);
    });

    it("gives untitled events a placeholder title", async () => {
      const cal = new CalendarIntegration("", makeSource([event({ title: "" })]));
      const [task] = await cal.syncWithExternalCalendar(START, END);
      expect(task.getTitle()).toBe("(untitled event)");
    });

    it("returns [] without permission", async () => {
      const source = makeSource([event()], { has: false, request: false });

      expect(await new CalendarIntegration("", source).syncWithExternalCalendar(START, END)).toEqual([]);
      expect(source.fetchEvents).not.toHaveBeenCalled();
    });

    it("returns [] if the calendar can't be read", async () => {
      const source = makeSource();
      source.fetchEvents.mockRejectedValueOnce(new Error("native module missing"));

      expect(await new CalendarIntegration("", source).syncWithExternalCalendar(START, END)).toEqual([]);
    });

    it("gives the same ids on every sync, so User.addTask rejects repeats", async () => {
      const cal = new CalendarIntegration("", makeSource([event()]));

      const first = await cal.syncWithExternalCalendar(START, END);
      const second = await cal.syncWithExternalCalendar(START, END);

      expect(second[0].getTaskId()).toBe(first[0].getTaskId());
    });
  });
});
