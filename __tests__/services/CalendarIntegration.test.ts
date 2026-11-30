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

    it("stays unauthorized when the user says no", async () => {
      const cal = new CalendarIntegration("", makeSource([], { has: false, request: false }));

      expect(await cal.authorize()).toBe(false);
      expect(cal.getIsAuthorized()).toBe(false);
    });
  });

  describe("syncWithExternalCalendar", () => {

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

  });
});
