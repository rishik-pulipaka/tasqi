import { dayKey, parseDayKey } from "../utils/dates";
import { Location } from "./Location";
import { Pet, type PetData } from "./Pet";
import { ToDoTask } from "./Task";
import { User, type TaskReminderService, type UserData } from "./User";

// ----------------------------------------------------------------------------
// UI <-> MODEL BRIDGE
// Moves tasks between the plain, serializable shape kept in React state
// (UiTask) and the model classes (ToDoTask / User / Pet), so screens and
// AppContext can share the same logic. Moved out of app/(tabs)/tasks.tsx.
// ----------------------------------------------------------------------------

export type TaskType = "meeting" | "class" | "assignment" | "chore" | "other";
export const TASK_TYPES: TaskType[] = [
  "meeting",
  "class",
  "assignment",
  "chore",
  "other",
];

// Plain, serializable shape for UI state and the server (lat/lng come back from
// Google Maps). Use toLocation() / toPlace() to move to and from the Location class.
export type Place = { name: string; lat: number; lng: number };
export type CompletionCheck =
  | { ok: true }
  | { ok: false; reason: "no-gps" }
  | { ok: false; reason: "too-far"; distanceMeters: number };

/**
 * Call BEFORE marking a task done. Tasks without a location are never gated.
 * @param accuracyMeters optional GPS accuracy slack (pass 0 for a strict 100 m).
 */
export function checkCanComplete(
  task: UiTask,
  me: { lat: number; lng: number } | null,
  accuracyMeters = 0
): CompletionCheck {
  if (!task.location) return { ok: true };
  if (!me) return { ok: false, reason: "no-gps" };

  const target = toLocation(task.location);          // 100 m radius this is to make sure they are atleast in the building when they try to complete a task.
  const user = new Location(me.lat, me.lng);
  if (target.contains(user, accuracyMeters)) return { ok: true };

  return { ok: false, reason: "too-far", distanceMeters: target.distanceTo(user) };
}
export type UiTask = {
  id: number;
  title: string;
  time: string;
  date: string;
  done: boolean;
  type?: TaskType; // add `type?: TaskType; location?: Place` to Task in ../types too
  location?: Place;
  calendarEventId?: string;
  canvasId?: number; // same type as Task.canvasId in ../types
  url?: string;
  rewarded?: boolean;
  expired?: boolean;
};

// ToDoTask (from Task.ts) only knows id, title, due date and done-ness.
// The extra things the Tasks screen shows (time label, type, location, calendar
// event id) live in this side table keyed by taskId, so they survive the
// UiTask -> ToDoTask -> UiTask round trip done in runWithUser().
type TaskMeta = {
  time: string;
  type: TaskType;
  location?: Location;
  calendarEventId?: string;
  canvasId?: number;
  url?: string;
};
export const taskMeta = new Map<string, TaskMeta>();

export const formatTime = (d: Date) =>
  d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

// Place (UI / Google Maps shape) <-> Location (class from Location.ts).
// Place has no radius, so Location's default geofence radius is used.
function toLocation(place: Place): Location {
  return new Location(place.lat, place.lng, undefined, place.name);
}

function toPlace(location: Location): Place {
  return {
    name: location.getAddressName(),
    lat: location.getLatitude(),
    lng: location.getLongitude(),
  };
}

// "9:00 AM" + a day key -> a real Date, so dueDate carries the time of day too
function dueDateFromUi(date: string, time: string): Date {
  const d = parseDayKey(date);
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(time);
  if (!m) {
    d.setHours(12, 0, 0, 0); // unknown time label: fall back to noon
    return d;
  }
  let h = Number(m[1]);
  const suffix = m[3]?.toUpperCase();
  if (suffix) h = (h % 12) + (suffix === "PM" ? 12 : 0);
  d.setHours(h, Number(m[2]), 0, 0);
  return d;
}

// UI shape -> ToDoTask
function fromUi(t: UiTask): ToDoTask {
  const task = new ToDoTask(
    String(t.id),
    t.title,
    dueDateFromUi(t.date, t.time)
  );
  // Rehydrating saved state isn't a completion event, so restoreState() is used
  // instead of markAsCompleted() (which would notify observers).
  task.restoreState({
    isCompleted: t.done,
    rewardGranted: t.rewarded ?? t.done,
    isExpired: t.expired ?? false,
  });
  taskMeta.set(task.getTaskId(), {
    time: t.time,
    type: t.type ?? "other",
    location: t.location && toLocation(t.location),
    calendarEventId: t.calendarEventId,
    canvasId: t.canvasId,
    url: t.url,
  });
  return task;
}

// ToDoTask -> UI shape
export function toUi(task: ToDoTask): UiTask {
  const due = task.getDueDate();
  const meta = taskMeta.get(task.getTaskId());
  return {
    id: Number(task.getTaskId()),
    title: task.getTitle(),
    time: meta?.time ?? formatTime(due),
    date: dayKey(
      new Date(due.getFullYear(), due.getMonth(), due.getDate(), 12)
    ),
    done: task.getIsCompleted(),
    type: meta?.type,
    location: meta?.location && toPlace(meta.location),
    calendarEventId: meta?.calendarEventId,
    canvasId: meta?.canvasId,
    url: meta?.url,
    rewarded: task.getRewardGranted(),
    expired: task.getIsExpired(),
  };
}

// Brand-new task from the "Add a new task" form
export function createTask(
  title: string,
  when: Date,
  type: TaskType,
  location?: Place
): ToDoTask {
  const task = new ToDoTask(String(Date.now()), title, new Date(when));
  taskMeta.set(task.getTaskId(), {
    time: formatTime(when),
    type,
    location: location && toLocation(location),
  });
  return task;
}

// Every task here is built by fromUi()/createTask(), so they are all ToDoTasks.
const tasksOf = (user: User) => user.getTasks() as ToDoTask[];

// PLACEHOLDER (device GPS): the user's current position, used by User.checkInToMeeting().
// Replace with a real reading (e.g. expo-location) before checking in anywhere.
const userLocation = new Location(0, 0);

// PLACEHOLDER (our backend / auth): user id, username and email are dummy values.
// The Pet (and the user's day progress, if given) are rebuilt from the plain
// data in AppContext so rewards and streaks carry over.
function makeUser(
  petData: PetData,
  userData?: UserData,
  reminders?: TaskReminderService
): User {
  const pet = new Pet("pet-1", "Tasqi");
  pet.restoreState(petData);
  const user = new User("user-1", "tasqi-user", "", pet, userLocation, reminders);
  if (userData) user.restoreState(userData);
  return user;
}

/**
 * Settles every finished day (before today) since the last one with
 * User.closeDay(), then tries Pet.recoverFromPassOut(). A day where every task
 * due that day was completed counts as a recovery day; 3 in a row revives a
 * passed-out pet at 50% health (proposal: "3 day work streak").
 * The first time (no day closed yet) only yesterday is settled.
 */
export function closeFinishedDays(user: User, now: Date = new Date()): void {
  const today = dayKey(now);
  const last = user.getLastClosedDay();
  const day = last ? parseDayKey(last) : parseDayKey(today);
  day.setDate(day.getDate() + (last ? 1 : -1));
  while (dayKey(day) < today) {
    user.closeDay(day);
    day.setDate(day.getDate() + 1);
  }
  user.getPet().recoverFromPassOut();
}

/**
 * Builds a User from plain tasks + pet data, applies any missed deadlines,
 * runs `change`, and returns the new plain state. Pure apart from taskMeta,
 * so callers decide how to save it (setTasks/setPet in React).
 * @param reminders optional NotificationManager (see services/notifications.ts).
 *   User.addTask() attaches it to every task, so reminders are scheduled for
 *   pending tasks and cancelled when a task is completed, expired or removed.
 */
export function runWithUser(
  tasks: UiTask[],
  pet: PetData,
  change: (user: User) => void = () => {},
  userData?: UserData,
  reminders?: TaskReminderService
): { tasks: UiTask[]; pet: PetData; user: UserData } {
  const user = makeUser(pet, userData, reminders);
  // User.addTask() subscribes the user (who forwards to the pet) to each task (Observer pattern)
  tasks.map(fromUi).forEach((t) => user.addTask(t));
  // Missed deadlines cost the pet health. Each task expires at most once
  // because the `expired` flag is saved back into UI state.
  user.checkExpirations();
  change(user);
  return {
    tasks: tasksOf(user).map(toUi),
    pet: user.getPet().toData(),
    user: user.toData(),
  };
}
