import { ToDoTask } from "../models/Task";
import {
  fetchCalendarEvents,
  hasCalendarAccess,
  requestCalendarAccess,
  type CalendarEventItem,
} from "../utils/calendar";

/**
 * Pulls events from the device calendar and turns them into ToDoTasks.
 * Task ids are `cal-<eventId>`, so syncing twice gives the same ids and
 * User.addTask() rejects the duplicates.
 */
export class CalendarIntegration {
  private calendarId: string;
  private isAuthorized: boolean;
  private source: CalendarSource;

  /**
   * @param calendarId only import events from the calendar with this title;
   *   pass "" to import from every calendar.
   */
  constructor(calendarId: string, source: CalendarSource = deviceCalendarSource) {
    this.calendarId = calendarId;
    this.isAuthorized = false;
    this.source = source;
  }

  /**
   * Imports events between `start` and `end` as tasks due at each event's
   * start time. All-day events are skipped. Returns [] without permission or
   * if the calendar can't be read.
   */
  public async syncWithExternalCalendar(start: Date, end: Date): Promise<ToDoTask[]> {
    if (!this.isAuthorized && !(await this.authorize())) return [];
    try {
      const events = await this.source.fetchEvents(start, end);
      return events
        .filter((e) => !e.allDay)
        .filter((e) => !this.calendarId || e.calendarTitle === this.calendarId)
        .map((e) => new ToDoTask(`cal-${e.id}`, e.title || "(untitled event)", e.start));
    } catch {
      return [];
    }
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  public getIsAuthorized(): boolean {
    return this.isAuthorized;
  }

  /** Checks for existing permission, asking the user only if needed. */
  public async authorize(): Promise<boolean> {
    this.isAuthorized =
      (await this.source.hasAccess()) || (await this.source.requestAccess());
    return this.isAuthorized;
  }
}

// ============================================================================
// HELPER FUNCTIONS / TYPES (used by the class above)
// ============================================================================

/** The calendar calls this class needs. Swap in a fake for tests. */
export interface CalendarSource {
  hasAccess(): Promise<boolean>;
  requestAccess(): Promise<boolean>;
  fetchEvents(start: Date, end: Date): Promise<CalendarEventItem[]>;
}

/** Default source: the device calendar, through utils/calendar.ts. */
export const deviceCalendarSource: CalendarSource = {
  hasAccess: hasCalendarAccess,
  requestAccess: requestCalendarAccess,
  fetchEvents: fetchCalendarEvents,
};
