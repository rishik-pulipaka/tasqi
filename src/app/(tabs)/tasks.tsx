import DateTimePicker from "@react-native-community/datetimepicker";
import * as ExpoLocation from "expo-location";
import { useFocusEffect, useRouter } from "expo-router";
/**
 * ============================================================================
 * TODO / PLACEHOLDERS: THINGS TO REPLACE BEFORE SHIPPING
 * ============================================================================
 * Search this file for "PLACEHOLDER" to jump to each one. Most are in the
 * "PLACEHOLDERS (API / SERVER)" section, just above ProgressRing.
 *
 * 1. IMPORT PATHS (top of file)
 *    - "../../models/Task" and "../../models/User" are guesses. Point them at
 *      wherever Task.ts and User.ts actually live.
 *    - Check that "../../models" exports Location and Pet.
 *
 * 2. userPet (PLACEHOLDER: our backend / auth)
 *    - Hard-coded `new PetModel("pet-1", "Tasqi")`. Replace with the signed-in
 *      user's real pet (AppContext or server), and fix the constructor
 *      arguments if your Pet.ts differs.
 *    - Pet earns coins/health from completed tasks, but components/Pet (the
 *      pet drawn on screen) is not connected to it yet.
 *
 * 3. makeUser() (PLACEHOLDER: our backend / auth)
 *    - User id, username and email are dummy values ("user-1", "tasqi-user", "").
 *      Replace with the real signed-in user.
 *
 * 4. userLocation (PLACEHOLDER: device GPS)
 *    - Hard-coded `new Location(0, 0)`. Replace with a real position
 *      (e.g. expo-location) before using User.checkInToMeeting().
 *
 * 5. searchPlaces() (PLACEHOLDER: Google Places API)
 *    - Currently returns the typed query with lat/lng of 0,0. Replace with
 *      Places Autocomplete + Place Details to get real coordinates.
 *
 * 6. saveTaskToServer() (PLACEHOLDER: our backend)
 *    - Empty stub. Use toUi(task) to get the full payload (time, type,
 *      location, calendarEventId).
 *
 * 7. deleteTaskOnServer() (PLACEHOLDER: our backend)
 *    - Empty stub. Saved locations are intentionally NOT deleted here.
 *
 * 8. saveLocationToServer() and savedLocations (PLACEHOLDER: our backend)
 *    - saveLocationToServer() is an empty stub.
 *    - savedLocations is a module-level array, so it only lasts while the app
 *      is running. Load it from the server instead.
 *
 * 9. KNOWN GAPS (not placeholders, but worth fixing)
 *    - tasksOf(user) reads User's private `tasks` field with bracket access.
 *      Replace it with a getter if you add one to User.ts.
 *    - Un-checking then re-checking a task rewards the pet twice. Add a guard
 *      in toggleCompletion() or Task.markAsCompleted().
 *    - `contextTasks as UiTask[]` in TasksScreen is a type workaround. Add
 *      `type` and `location` to Task in ../../types to remove it.
 * ============================================================================
 */

import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Clock3,
  MapPin,
  Trash2,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import Button from "../../components/Button";
import Pet from "../../components/Pet";
import Screen from "../../components/Screen";
import Text from "../../components/Text";
import TopBar from "../../components/TopBar";
import { useApp } from "../../context/AppContext";
import { Location, Pet as PetModel } from "../../models";
import { ToDoTask } from "../../models/Task";
import { User } from "../../models/User";
import { colors, fonts, shadow, type } from "../../theme";
import type { Period } from "../../types";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  hasCalendarAccess,
  requestCalendarAccess,
  type CalendarEventItem,
} from "../../utils/calendar";
import { fetchCanvasTasks, mergeCanvasTasks } from "../../utils/canvasSync";
import { dayKey, parseDayKey, scopeKeys } from "../../utils/dates";
import {
  takePendingLocation,
  type TaskLocation,
} from "../../utils/taskLocation";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// --- Backend classes (from the class diagram, trimmed to what we need for now) ---
type TaskType = "meeting" | "class" | "assignment" | "chore" | "other";
const TASK_TYPES: TaskType[] = [
  "meeting",
  "class",
  "assignment",
  "chore",
  "other",
];

// Plain, serializable shape for UI state and the server (lat/lng come back from
// Google Maps). Use toLocation() / toPlace() to move to and from the Location class.
type Place = { name: string; lat: number; lng: number };

type UiTask = {
  id: number;
  title: string;
  time: string;
  date: string;
  done: boolean;
  type?: TaskType; // add `type?: TaskType; location?: Place` to Task in ../../types too
  location?: Place;
  calendarEventId?: string;
  canvasId?: number; //should migrate over from the api pull
  deleted?: boolean;
};

// ToDoTask (from Task.ts) only knows id, title, due date and done-ness.
// The extra things this screen shows (time label, type, location, calendar
// event id) live in this side table keyed by taskId, so they survive the
// UiTask -> ToDoTask -> UiTask round trip done in withUser().
type TaskMeta = {
  time: string;
  type: TaskType;
  location?: Location;
  calendarEventId?: string;
  canvasId?: UiTask["canvasId"];
  deleted?: boolean;
};
const taskMeta = new Map<string, TaskMeta>();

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
function taskLocationToPlace(loc: TaskLocation): Place {
  return {
    name: loc.name ?? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`,
    lat: loc.lat,
    lng: loc.lng,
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
  // Rehydrating saved state isn't a completion event, so set the flag directly
  // instead of markAsCompleted() (which would notify observers).
  task.isCompleted = t.done;
  taskMeta.set(task.getTaskId(), {
    time: t.time,
    type: t.type ?? "other",
    location: t.location && toLocation(t.location),
    calendarEventId: t.calendarEventId,
    canvasId: t.canvasId,
    deleted: t.deleted,
  });
  return task;
}

// ToDoTask -> UI shape
function toUi(task: ToDoTask): UiTask {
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
    deleted: meta?.deleted,
  };
}

// Brand-new task from the "Add a new task" form
function createTask(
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

// The checkbox works both ways: completing goes through markAsCompleted()
// (so observers get notified); un-checking just clears the flag.
function toggleCompletion(task: ToDoTask) {
  if (task.getIsCompleted()) task.isCompleted = false;
  else task.markAsCompleted();
}

// User.ts keeps `tasks` private and has no getter, so this reads it back with
// bracket access (TypeScript allows it). Swap for user.getTasks() if you add one.
const tasksOf = (user: User) => user["tasks"] as ToDoTask[];

const findTask = (user: User, taskId: string) =>
  tasksOf(user).find((t) => t.getTaskId() === taskId);

// ============================ PLACEHOLDERS (API / SERVER) ============================

// PLACEHOLDER (our backend / auth): the signed-in user's pet. Replace with real
// data from AppContext or the server, and adjust the arguments if your Pet differs.
const userPet = new PetModel("pet-1", "Tasqi");

// PLACEHOLDER (device GPS): the user's current position, used by User.checkInToMeeting().
// Replace with a real reading (e.g. expo-location) before checking in anywhere.
const userLocation = new Location(0, 0);

// A fresh User for each withUser() call. They all share the same Pet, so
// rewards from completing tasks build up on it instead of being thrown away.
function makeUser(): User {
  return new User("user-1", "tasqi-user", "", userPet, userLocation);
}

// PLACEHOLDER (Google Places API): replace with Places Autocomplete + Place Details to get lat/lng.
async function searchPlaces(query: string): Promise<Place[]> {
  return [{ name: query, lat: 0, lng: 0 }];
}

// PLACEHOLDER (our backend): save the task, including location lat/lng and time.
// Use toUi(task) to get the full payload (time, type, location, calendarEventId).
async function saveTaskToServer(_task: ToDoTask): Promise<void> {}

// PLACEHOLDER (our backend): delete the task. Locations are NOT deleted here.
async function deleteTaskOnServer(_taskId: string): Promise<void> {}

// PLACEHOLDER (our backend): persist a newly saved location so it's reused instead of re-searched.
async function saveLocationToServer(_place: Place): Promise<void> {}

// Saved locations live outside any task, so deleting a task never removes them.
// (Module-level so they survive leaving/re-opening this screen. Swap for server data later.)
let savedLocations: Place[] = [];
const samePlace = (a: Place, b: Place) =>
  a.name.toLowerCase() === b.name.toLowerCase() &&
  Math.abs(a.lat - b.lat) < 1e-5 &&
  Math.abs(a.lng - b.lng) < 1e-5;
const formatDate = (d: Date) =>
  d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const formatTime = (d: Date) =>
  d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

const pad = (n: number) => String(n).padStart(2, "0");
const formatClock = (d: Date) => {
  let h = d.getHours();
  const suffix = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${pad(d.getMinutes())} ${suffix}`;
};

function ProgressRing({ done, total }: { done: number; total: number }) {
  const size = 43;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = total ? done / total : 0;

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg height={size} style={StyleSheet.absoluteFill} width={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          fill="none"
          r={r}
          stroke="#dedbe8"
          strokeWidth={stroke}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          fill="none"
          origin={`${size / 2}, ${size / 2}`}
          r={r}
          rotation={-90}
          stroke={colors.lavender}
          strokeDasharray={`${circumference * fraction} ${circumference}`}
          strokeLinecap="butt"
          strokeWidth={stroke}
        />
      </Svg>
      <Text style={{ fontFamily: fonts.bold, fontSize: 11.5 }}>{total}</Text>
    </View>
  );
}

export default function TasksScreen() {
  const insets = useSafeAreaInsets();
  const { tasks: contextTasks, setTasks } = useApp();
  // Treat context tasks as UiTask so the new optional `type` / `location` fields type-check
  // without editing ../../types. (Adding them to Task in ../../types is the cleaner long-term fix.)
  const tasks = contextTasks as UiTask[];

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [period, setPeriod] = useState<Period>("day");
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [when, setWhen] = useState(new Date()); // date + time chosen in the popup
  const [picker, setPicker] = useState<"date" | "time" | null>(null);
  const [newType, setNewType] = useState<TaskType>("other");
  const [newLocation, setNewLocation] = useState<Place | undefined>();
  const [places, setPlaces] = useState<Place[]>(savedLocations);
  const [locMenuOpen, setLocMenuOpen] = useState(false);
  const [locQuery, setLocQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [calStatus, setCalStatus] = useState<"unknown" | "granted" | "denied">(
    "unknown"
  );
  const [calEvents, setCalEvents] = useState<CalendarEventItem[]>([]);
  const [calLoading, setCalLoading] = useState(false);

  // From newbranch: map picker + Canvas sync
  const router = useRouter();
  const reopenAddOnFocus = useRef(false);
  const setTasksRef = useRef(setTasks);
  setTasksRef.current = setTasks;

  useFocusEffect(
    useCallback(() => {
      let active = true;

      // Coming back from the map screen: grab the picked location and reopen the modal
      takePendingLocation().then((loc) => {
        if (!active) return;
        if (loc) {
          const place = taskLocationToPlace(loc);
          setNewLocation(place);
          rememberPlace(place);
        }
        if (reopenAddOnFocus.current) {
          reopenAddOnFocus.current = false;
          setAddOpen(true);
        }
      });

      // If nothing logs below, Canvas sync isn't connected: check the IP in
      // canvasSync.ts, or the Canvas key / URL.
      fetchCanvasTasks()
        .then((incoming) => {
          console.log("Canvas tasks received:", incoming.length);
          if (active) {
            setTasksRef.current((current) =>
              mergeCanvasTasks(current, incoming)
            );
          }
        })
        .catch((e) => console.warn("Canvas sync:", e.message));

      return () => {
        active = false;
      };
    }, [])
  );

  const assignLocation = async () => {
    const { status, canAskAgain } =
      await ExpoLocation.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Location needed",
        "Allow location access to pick where this task happens.",
        canAskAgain
          ? [{ text: "OK" }]
          : [
              { text: "Cancel", style: "cancel" },
              { text: "Open settings", onPress: () => Linking.openSettings() },
            ]
      );
      return;
    }
    reopenAddOnFocus.current = true;
    setAddOpen(false); // close the Modal first so the pushed screen isn't hidden behind it
    router.push({ pathname: "/mapUI", params: { pick: "1" } });
  };

  const keys = useMemo(
    () => scopeKeys(selectedDate, period),
    [selectedDate, period]
  );
  const visibleTasks = tasks.filter(
    (task) => !task.deleted && keys.includes(task.date)
  );
  const doneCount = visibleTasks.filter((task) => task.done).length;

  const dateLabel =
    period === "day"
      ? selectedDate.toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
        })
      : period === "week"
      ? `Week of ${parseDayKey(keys[0]).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        })}`
      : selectedDate.toLocaleDateString("en-US", {
          month: "long",
          year: "numeric",
        });

  const rangeStart = useMemo(() => {
    const d = parseDayKey(keys[0]);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [keys]);
  const rangeEnd = useMemo(() => {
    const d = parseDayKey(keys[keys.length - 1]);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [keys]);

  useEffect(() => {
    hasCalendarAccess().then((ok) => {
      if (ok) setCalStatus("granted");
    });
  }, []);

  useEffect(() => {
    if (calStatus !== "granted") return;
    let active = true;
    setCalLoading(true);
    fetchCalendarEvents(rangeStart, rangeEnd)
      .then((events) => {
        if (active) setCalEvents(events);
      })
      .catch(() => {
        if (active) setCalEvents([]);
      })
      .finally(() => {
        if (active) setCalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [calStatus, rangeStart, rangeEnd]);

  const connectCalendar = async () => {
    const ok = await requestCalendarAccess();
    setCalStatus(ok ? "granted" : "denied");
  };

  const moveDate = (direction: number) => {
    const next = new Date(selectedDate);
    if (period === "day") next.setDate(next.getDate() + direction);
    if (period === "week") next.setDate(next.getDate() + direction * 7);
    if (period === "month") next.setMonth(next.getMonth() + direction);
    setSelectedDate(next);
  };

  const closeAdd = () => setAddOpen(false);

  // Build a User from the current tasks, let User.ts do the work, then save the result back to state
  const withUser = (change: (user: User) => void) => {
    const user = makeUser();
    // User.addTask() subscribes the pet to each task (Observer pattern)
    tasks.map(fromUi).forEach((t) => user.addTask(t));
    change(user);
    setTasks(tasksOf(user).map(toUi));
  };

  const openAdd = () => {
    const start = new Date(selectedDate);
    start.setHours(9, 0, 0, 0);
    setWhen(start);
    setPicker(null);
    setAddOpen(true);
  };

  // Save a location once; later tasks pick it from the dropdown instead of calling the Places API again
  const rememberPlace = (place: Place) => {
    if (savedLocations.some((p) => samePlace(p, place))) return;
    savedLocations = [...savedLocations, place];
    setPlaces(savedLocations);
    saveLocationToServer(place);
  };

  const pickPlace = (place: Place) => {
    setNewLocation(place);
    rememberPlace(place);
    setResults([]);
    setLocQuery("");
    setLocMenuOpen(false);
  };

  const runSearch = async () => {
    const q = locQuery.trim();
    if (!q) return;
    // Check saved locations first so we only hit the Places API for new places
    const cached = places.filter((p) =>
      p.name.toLowerCase().includes(q.toLowerCase())
    );
    if (cached.length) return setResults(cached);
    setSearching(true);
    try {
      setResults(await searchPlaces(q));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const onPickerValueChange = (_event: unknown, value: Date) => {
    setWhen(value);
    if (Platform.OS === "android") setPicker(null); // Android shows a one-shot dialog
  };

  const addTask = () => {

    if (!newTitle.trim()) return;
    const task = createTask(newTitle.trim(), when, newType, newLocation);
    withUser((user) => user.addTask(task));
    saveTaskToServer(task);
    // Write back to the device calendar: one-hour event at the task's date
    // and time. The new task is already in the list, so the event id is
    // patched onto it directly instead of going through withUser again.
    const start = new Date(when);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    createCalendarEvent({ title: task.getTitle(), start, end }).then(
      (eventId) => {
        if (!eventId) return;
        setTasks(
          (prev) =>
            (prev as UiTask[]).map((t) =>
              t.id === Number(task.getTaskId())
                ? { ...t, calendarEventId: eventId }
                : t
            ) as typeof prev
        );
      }
    );
    setPeriod("day");
    setSelectedDate(when); // show the day the task was placed on
    setNewTitle("");
    setNewType("other");
    setNewLocation(undefined);
    closeAdd();
  };


  const toggleTask = (id: number) => {
    const target = tasks.find((t) => t.id === id);
    if (target?.canvasId != null) return; // only Canvas can complete these
    withUser((user) => {
      const task = findTask(user, String(id));
      if (task) toggleCompletion(task);
    });
  };
// The list updates immediately; saved locations are left alone on purpose.
// Canvas tasks are soft-deleted so the next sync doesn't bring them back.
// If the task was mirrored to the device calendar, its event goes too.
  const deleteTask = (id: number) => {
    const target = tasks.find((t) => t.id === id);
    if (target?.canvasId != null) return; // Canvas tasks can't be removed by the user
    withUser((user) => user.removeTask(String(id)));
    taskMeta.delete(String(id));
    deleteTaskOnServer(String(id));
    if (target?.calendarEventId) deleteCalendarEvent(target.calendarEventId);
  };
  return (
    <Screen>
      <TopBar detail="Plan your progress" title="My tasks" />

      <View style={styles.dateControl}>
        <Pressable
          accessibilityLabel="Previous period"
          onPress={() => moveDate(-1)}
          style={styles.round}
        >
          <ChevronLeft color={colors.ink} size={21} />
        </Pressable>
        <Pressable
          accessibilityState={{ expanded: periodMenuOpen }}
          onPress={() => setPeriodMenuOpen((open) => !open)}
          style={styles.picker}
        >
          <CalendarDays color={colors.lavender} size={17} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.pickerTitle}>
              {dateLabel}
            </Text>
            <Text style={styles.pickerSub}>{period} view</Text>
          </View>
          <ChevronDown color={colors.ink} size={16} />
        </Pressable>
        <Pressable
          accessibilityLabel="Next period"
          onPress={() => moveDate(1)}
          style={styles.round}
        >
          <ChevronRight color={colors.ink} size={21} />
        </Pressable>
      </View>

      {}
      {periodMenuOpen && (
        <View style={styles.menu}>
          {(["day", "week", "month"] as Period[]).map((option) => (
            <Pressable
              key={option}
              onPress={() => {
                setPeriod(option);
                setPeriodMenuOpen(false);
              }}
              style={[
                styles.menuOption,
                period === option && { backgroundColor: colors.lavenderSoft },
              ]}
            >
              <Text
                style={[
                  styles.menuText,
                  period === option && { color: colors.lavender },
                ]}
              >
                {cap(option)}
              </Text>
              {period === option && <Check color={colors.lavender} size={16} />}
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={type.eyebrow}>
              {doneCount}/{visibleTasks.length} completed
            </Text>
            <Text style={type.h2}>
              {period === "day" ? "Today's list" : `${cap(period)} overview`}
            </Text>
          </View>
          <ProgressRing done={doneCount} total={visibleTasks.length} />
        </View>

        <View style={styles.list}>
          {visibleTasks.length ? (
    visibleTasks.map((task) => {
      const fromCanvas = task.canvasId != null;
      return (
        <View key={task.id} style={styles.row}>
          <Pressable
            accessibilityLabel={
              fromCanvas
                ? `${task.title} is completed by Canvas`
                : task.done
                ? `Mark ${task.title} incomplete`
                : `Complete ${task.title}`
            }
            disabled={fromCanvas}
            onPress={() => toggleTask(task.id)}
            style={[
              styles.check,
              task.done && styles.checkDone,
              fromCanvas && { opacity: 0.6 },
            ]}
          >
            {task.done && <Check color="#fff" size={15} strokeWidth={3} />}
          </Pressable>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.rowTitle, task.done && styles.rowTitleDone]}>
              {task.title}
            </Text>
            <View style={styles.rowMeta}>
              <Clock3 color={colors.muted} size={13} />
              <Text style={styles.rowMetaText}>
                {task.time}
                {period !== "day" &&
                  ` · ${parseDayKey(task.date).toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}`}
              </Text>
            </View>
            {(task.type || task.location) && (
              <View style={styles.rowMeta}>
                <MapPin color={colors.muted} size={13} />
                <Text numberOfLines={1} style={styles.rowMetaText}>
                  {[task.type && cap(task.type), task.location?.name]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
            )}
          </View>
          {deleteMode && !fromCanvas && (
            <Pressable
              accessibilityLabel={`Delete ${task.title}`}
              onPress={() => deleteTask(task.id)}
              style={styles.deleteBtn}
            >
              <Trash2 color={colors.coralDark} size={17} />
            </Pressable>
          )}
        </View>
      );
    })
          ) : (
            <View style={styles.empty}>
              <Pet small />
              <Text style={styles.emptyTitle}>No tasks here yet</Text>
              <Text style={styles.emptyText}>
                Add one and give Tasqi something to cheer for.
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.panel, { marginTop: 13 }]}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={type.eyebrow}>From your device</Text>
            <Text style={type.h2}>Apple Calendar</Text>
          </View>
        </View>
        {calStatus !== "granted" ? (
          <View style={{ paddingTop: 14, gap: 10 }}>
            <Text style={styles.rowMetaText}>
              {calStatus === "denied"
                ? "Calendar access is off. Turn it on for Tasqi in Settings, then reopen this screen."
                : "See your Apple Calendar events next to your tasks for the day, week, or month you are viewing."}
            </Text>
            <Button label="Connect Apple Calendar" onPress={connectCalendar} />
          </View>
        ) : calLoading ? (
          <Text style={[styles.rowMetaText, { paddingTop: 14 }]}>
            Loading your events...
          </Text>
        ) : calEvents.length ? (
          <View style={styles.list}>
            {calEvents.map((e) => (
              <View key={e.id} style={styles.row}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.rowTitle}>{e.title}</Text>
                  <View style={styles.rowMeta}>
                    <Clock3 color={colors.muted} size={13} />
                    <Text style={styles.rowMetaText}>
                      {e.allDay
                        ? "All day"
                        : `${formatClock(e.start)} - ${formatClock(e.end)}`}
                      {keys.length > 1 &&
                        ` - ${e.start.toLocaleDateString("en-US", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}`}
                      {e.calendarTitle ? ` - ${e.calendarTitle}` : ""}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.rowMetaText, { paddingTop: 14 }]}>
            No calendar events in this view.
          </Text>
        )}
      </View>

      <View style={styles.actions}>
        <Button
          icon={(c) => <CirclePlus color={c} size={19} />}
          label="Add task"
          onPress={openAdd}
          style={{ flex: 1.5 }}
        />
        <Button
          active={deleteMode}
          icon={(c) => <Trash2 color={c} size={18} />}
          label={deleteMode ? "Done" : "Delete"}
          onPress={() => setDeleteMode((active) => !active)}
          style={{ flex: 1 }}
          variant="secondary"
        />
      </View>

      <Modal
        animationType="slide"
        onRequestClose={closeAdd}
        transparent
        visible={addOpen}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <Pressable onPress={closeAdd} style={styles.backdrop}>

            {/* inner Pressable swallows taps so tapping the sheet doesn't close it */}
            <Pressable
              onPress={() => {}}
              style={[styles.modal, { paddingBottom: 22 + insets.bottom }]}
            >

              <View style={styles.modalHeading}>
                <View>
                  <Text style={type.eyebrow}>A small step forward</Text>
                  <Text style={type.h2}>Add a new task</Text>
                </View>
                <Pressable
                  accessibilityLabel="Close"
                  onPress={closeAdd}
                  style={styles.round}
                >
                  <X color={colors.ink} size={19} />
                </Pressable>
              </View>


              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 460 }}
              >
                <Text style={styles.modalLabel}>Title</Text>
                <TextInput
                  autoFocus
                  onChangeText={setNewTitle}
                  placeholder="e.g. Read chapter five"
                  placeholderTextColor="#aaa6b2"
                  style={styles.modalInput}
                  value={newTitle}
                />

                <Text style={styles.modalLabel}>Date & time</Text>
                <View style={{ flexDirection: "row", gap: 9 }}>
                  <Pressable
                    onPress={() => setPicker("date")}
                    style={[styles.modalInput, styles.locPicker, { flex: 3 }]}
                  >
                    <CalendarDays color={colors.lavender} size={16} />
                    <Text
                      numberOfLines={1}
                      style={{ flex: 1, color: colors.ink }}
                    >
                      {formatDate(when)}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPicker("time")}
                    style={[styles.modalInput, styles.locPicker, { flex: 2 }]}
                  >
                    <Clock3 color={colors.lavender} size={16} />
                    <Text style={{ flex: 1, color: colors.ink }}>
                      {formatTime(when)}
                    </Text>
                  </Pressable>
                </View>
                {picker && (
                  <View style={styles.pickerBox}>
                    <DateTimePicker
                      accentColor={colors.lavender}
                      display={
                        Platform.OS === "ios"
                          ? picker === "date"
                            ? "inline"
                            : "spinner"
                          : "default"
                      }
                      mode={picker}
                      textColor={colors.ink}
                      themeVariant="light"
                      onDismiss={() =>
                        Platform.OS === "android" && setPicker(null)
                      }
                      onValueChange={onPickerValueChange}
                      value={when}
                    />
                    {Platform.OS === "ios" && (
                      <Button
                        label="Done"
                        onPress={() => setPicker(null)}
                        variant="secondary"
                      />
                    )}
                  </View>
                )}

                <Text style={styles.modalLabel}>Type</Text>
                <View style={styles.chips}>
                  {TASK_TYPES.map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => setNewType(t)}
                      style={[
                        styles.chip,
                        newType === t && {
                          backgroundColor: colors.lavenderSoft,
                          borderColor: colors.lavender,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          newType === t && { color: colors.lavender },
                        ]}
                      >
                        {cap(t)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.modalLabel}>Location</Text>
                <Pressable
                  onPress={() => setLocMenuOpen((o) => !o)}
                  style={[styles.modalInput, styles.locPicker]}
                >
                  <MapPin color={colors.lavender} size={16} />
                  <Text
                    numberOfLines={1}
                    style={{ flex: 1, color: colors.ink }}
                  >
                    {newLocation?.name ?? "No location"}
                  </Text>
                  <ChevronDown color={colors.ink} size={16} />
                </Pressable>

                {locMenuOpen && (
                  <View style={styles.locMenu}>
                    <Pressable
                      onPress={() => {
                        setLocMenuOpen(false);
                        assignLocation(); // closes this modal, opens /mapUI, reopens on return
                      }}
                      style={styles.menuOption}
                    >
                      <Text style={styles.menuText}>Pick on map…</Text>
                      <MapPin color={colors.lavender} size={16} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setNewLocation(undefined);
                        setLocMenuOpen(false);
                      }}
                      style={styles.menuOption}
                    >
                      <Text style={styles.menuText}>No location</Text>
                    </Pressable>
                    {places.map((p) => (
                      <Pressable
                        key={`${p.name}-${p.lat}-${p.lng}`}
                        onPress={() => pickPlace(p)}
                        style={styles.menuOption}
                      >
                        <Text style={styles.menuText}>{p.name}</Text>
                      </Pressable>
                    ))}
                    {/* search row + results unchanged from main */}
                  </View>
                )}

                <Button
                  disabled={!newTitle.trim()}
                  label="Add to my list"
                  onPress={addTask}
                  style={{ marginTop: 20 }}
                />
              </ScrollView>

            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dateControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 18,
  },
  round: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
  },
  picker: {
    flex: 1,
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
  },
  pickerTitle: { fontFamily: fonts.bold, fontSize: 12.5 },
  pickerSub: {
    fontSize: 10.5,
    color: colors.muted,
    textTransform: "capitalize",
  },
  menu: {
    marginHorizontal: 51,
    marginTop: -6,
    marginBottom: 18,
    padding: 6,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 15,
    ...shadow(colors.ink, 0.14, 17, 16, 6),
  },
  menuOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 10,
    borderRadius: 10,
  },
  menuText: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  panel: {
    padding: 18,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
  },
  panelHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  list: { minHeight: 258, gap: 9, paddingTop: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    backgroundColor: colors.white,
    borderRadius: 15,
  },
  check: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: "#c8c4d0",
    borderRadius: 8,
  },
  checkDone: { backgroundColor: colors.mint, borderColor: "#83ad87" },
  rowTitle: { fontFamily: fonts.bold, fontSize: 13.8 },
  rowTitleDone: { color: "#99959f", textDecorationLine: "line-through" },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  rowMetaText: { fontSize: 11.5, color: colors.muted },
  deleteBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.coralSoft,
    borderRadius: 10,
  },
  empty: { alignItems: "center", paddingVertical: 28, paddingHorizontal: 10 },
  emptyTitle: { marginTop: -7, fontFamily: fonts.display, fontSize: 15 },
  emptyText: {
    maxWidth: 230,
    marginTop: 5,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    textAlign: "center",
  },
  actions: { flexDirection: "row", gap: 10, marginTop: 13 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    padding: 12,
    backgroundColor: "rgba(39,36,61,0.36)",
  },
  modal: {
    padding: 22,
    backgroundColor: colors.paper,
    borderRadius: 26,
    ...shadow(colors.ink, 0.25, 30, 20, 12),
  },
  modalHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  modalLabel: {
    marginTop: 14,
    marginBottom: 7,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontSize: 11.5,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  pickerBox: {
    marginTop: 8,
    overflow: "hidden",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 999,
  },
  chipText: { fontFamily: fonts.bold, fontSize: 12 },
  locPicker: { flexDirection: "row", alignItems: "center", gap: 8 },
  locMenu: {
    marginTop: 6,
    padding: 6,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
  },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, padding: 4 },
  modalInput: {
    height: 48,
    paddingHorizontal: 14,
    color: colors.ink,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 13,
    fontFamily: fonts.body,
    fontSize: 14,
  },
});
