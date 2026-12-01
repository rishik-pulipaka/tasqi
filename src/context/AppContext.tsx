import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import { AppState as RNAppState } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { initialTasks } from "../data/initialTasks"
import { shop } from "../data/shopCatalog"
import { initialSocialState } from "../data/socialSeed"
import {
  emptyWardrobe,
  Pet,
  restoreWardrobe,
  type PetData,
  type SocialState,
  type UserData,
  type Wardrobe,
} from "../models"
import { closeFinishedDays, runWithUser, type UiTask } from "../models/taskBridge"
import {
  activeReminders,
  applyNotificationSettings,
  defaultNotificationSettings,
  setupNotifications,
  type NotificationSettings,
} from "../services/notifications"
import { dayKey } from "../utils/dates"
import {
  fetchTasks,
  restoreSessionProfile,
  signOut as backendSignOut,
  syncTasks,
  updateProfileStats,
  type Profile,
  type ServerTask,
} from "../services/backend"
import type { Task } from "../types"

// How often to look for missed deadlines while the app is open
const EXPIRY_CHECK_MS = 60 * 1000

// The signed-out bucket, where the app's data lived before accounts existed.
// The first account to sign in on a phone claims this data (the dev account);
// every account after that gets its own bucket and a fresh start.
const LEGACY_KEYS = {
  tasks: "tasqi.tasks",
  pet: "tasqi.pet",
  user: "tasqi.user",
  social: "tasqi.social",
  wardrobe: "tasqi.wardrobe",
  username: "tasqi.username",
}

// The Settings notification switches. They belong to the phone, not to an
// account (the reminders are scheduled on this phone), so they are kept
// outside the account buckets.
const NOTIFICATION_SETTINGS_KEY = "tasqi.notifications"

// Remembers which account claimed the pre-account data on this phone.
const MIGRATED_TO_KEY = "tasqi.migratedTo"

// The storage keys for one account's own bucket on this phone.
function keysFor(accountId: string) {
  return {
    tasks: `tasqi.acct.${accountId}.tasks`,
    pet: `tasqi.acct.${accountId}.pet`,
    user: `tasqi.acct.${accountId}.user`,
    social: `tasqi.acct.${accountId}.social`,
    wardrobe: `tasqi.acct.${accountId}.wardrobe`,
  }
}

// A brand new account's social state: no fake people, nobody yet.
const EMPTY_SOCIAL: SocialState = {
  directory: [],
  friendIds: [],
  incomingIds: [],
  outgoingIds: [],
  jointTasks: [],
}

// A brand new account's day progress.
const FRESH_USER_DATA: UserData = {
  currentStreak: 0,
  lastClosedDay: null,
  protectedDays: [],
  activeThemeKey: null,
}

type AppState = {
  tasks: Task[]
  setTasks: Dispatch<SetStateAction<Task[]>>
  // Plain data so React re-renders on change; build a Pet from it with restoreState()
  pet: PetData
  setPet: Dispatch<SetStateAction<PetData>>
  // The signed-in account's username, or null when signed out.
  username: string | null
  // The signed-in account's profile from the backend, or null when signed out.
  profile: Profile | null
  // True only for accounts marked dev in the backend. Dev tools check this.
  isDev: boolean
  // Called by the login screen after a successful sign in or sign up.
  signInAs: (profile: Profile) => void
  // Signs the account out on the backend and clears the local profile.
  logout: () => void
  // Friends and the people directory for the Social tab.
  social: SocialState
  setSocial: Dispatch<SetStateAction<SocialState>>
  // Current day streak, settled by closeFinishedDays in the expiry check.
  streak: number
  // The Notifications / Task reminders switches on the Settings screen.
  notificationSettings: NotificationSettings
  setNotificationSettings: Dispatch<SetStateAction<NotificationSettings>>
  // Accessories bought in the shop and the ones the pet is wearing.
  wardrobe: Wardrobe
  setWardrobe: Dispatch<SetStateAction<Wardrobe>>
}

// Turns a UI task into the shape the server stores.
function toServerTask(task: UiTask): ServerTask {
  return {
    id: task.id,
    title: task.title,
    date: task.date,
    time: task.time,
    type: task.type ?? "other",
    done: task.done,
    expired: task.expired ?? false,
    rewarded: task.rewarded ?? false,
    locationName: task.location?.name ?? null,
  }
}

// Turns a server task back into a UI task. Place coordinates were never
// real in this app (the place search is a stub), so they come back as 0, 0.
function fromServerTask(task: ServerTask): UiTask {
  return {
    id: task.id,
    title: task.title,
    date: task.date,
    time: task.time,
    done: task.done,
    type: task.type as UiTask["type"],
    expired: task.expired,
    rewarded: task.rewarded,
    location: task.locationName ? { name: task.locationName, lat: 0, lng: 0 } : undefined,
  }
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [pet, setPet] = useState<PetData>(() => new Pet("pet-1", "Tasqi").toData())
  // The user's day progress (streak, last settled day). Internal for now; it
  // drives reviving a passed-out pet in checkExpirations() below.
  const [userData, setUserData] = useState<UserData>(FRESH_USER_DATA)
  const [username, setUsername] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  // Accessories bought in the shop. Saved in each account's bucket on this
  // phone, like the pet (not on the server yet).
  const [wardrobe, setWardrobe] = useState<Wardrobe>(emptyWardrobe)
  const [social, setSocial] = useState<SocialState>(initialSocialState)
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(defaultNotificationSettings)
  // False until the saved data has been read back from the phone.
  const [loaded, setLoaded] = useState(false)
  // Same flag as a ref, so the expiry timer below can see it too.
  const loadedRef = useRef(false)
  // The account whose bucket is currently loaded in memory (null = the
  // signed-out legacy bucket). Saves only ever write to the active bucket,
  // so one account's data can never leak into another account's bucket.
  const activeAccountRef = useRef<string | null>(null)
  // True once any account has settled on this phone. After that, the
  // signed-out state writes nothing: logging out must never stamp the
  // outgoing account's data over the pre-account bucket.
  const hasAccountRef = useRef(false)
  // The account id whose server pull has fully finished. Pushes are gated
  // on this, so a half-settled account can never push its starter state
  // over its real server data.
  const pulledForRef = useRef<string | null>(null)

  // Remembers the signed-in account locally and in state.
  const signInAs = (next: Profile) => {
    setProfile(next)
    setUsername(next.username)
  }

  // Signs out on the backend, then clears the local account state.
  const logout = () => {
    void backendSignOut()
    pulledForRef.current = null
    activeAccountRef.current = null
    setProfile(null)
    setUsername(null)
    AsyncStorage.removeItem(LEGACY_KEYS.username).catch(() => {})
  }

  // Reads the pre-account data once when the app starts, then restores the
  // backend session, if one was saved, so a signed-in account stays signed
  // in across restarts. The account effect below then swaps in that
  // account's own bucket.
  useEffect(() => {
    const load = async () => {
      try {
        const savedTasks = await AsyncStorage.getItem(LEGACY_KEYS.tasks)
        if (savedTasks) setTasks(JSON.parse(savedTasks))
        const savedPet = await AsyncStorage.getItem(LEGACY_KEYS.pet)
        if (savedPet) setPet(JSON.parse(savedPet))
        const savedUser = await AsyncStorage.getItem(LEGACY_KEYS.user)
        if (savedUser) setUserData(JSON.parse(savedUser))
        const savedSocial = await AsyncStorage.getItem(LEGACY_KEYS.social)
        if (savedSocial) setSocial(JSON.parse(savedSocial))
        const savedWardrobe = await AsyncStorage.getItem(LEGACY_KEYS.wardrobe)
        if (savedWardrobe) setWardrobe(restoreWardrobe(shop, JSON.parse(savedWardrobe)))
        const savedName = await AsyncStorage.getItem(LEGACY_KEYS.username)
        if (savedName) setUsername(savedName)
        const savedNotifications = await AsyncStorage.getItem(NOTIFICATION_SETTINGS_KEY)
        if (savedNotifications) {
          setNotificationSettings({ ...defaultNotificationSettings, ...JSON.parse(savedNotifications) })
        }
      } catch {
        // A broken save should never stop the app from opening.
      }
      const sessionProfile = await restoreSessionProfile().catch(() => null)
      if (sessionProfile) signInAs(sessionProfile)
      loadedRef.current = true
      setLoaded(true)
    }
    load()
  }, [])

  // When an account signs in, its own bucket becomes the app's data:
  // - The account already has a bucket on this phone: load it.
  // - No bucket yet, and the pre-account data was never claimed: this
  //   account claims it (the dev account keeps everything built up locally).
  // - No bucket, but this account is the one that claimed the pre-account
  //   data: load that data back from the pre-account bucket.
  // - No bucket, and the pre-account data belongs to another account: a
  //   fresh start. Starter tasks, a healthy pet, no friends, no fake people.
  // The settled data is written into the account's bucket right away, and
  // only after the server pull finishes is the account marked pulled, so
  // the push effect can never race ahead of the pull and overwrite the
  // server with half-settled state.
  useEffect(() => {
    if (!loaded || !profile) return
    if (activeAccountRef.current === profile.id) return
    const accountId = profile.id
    const settle = async () => {
      const keys = keysFor(accountId)
      // The data this account ends up with, tracked by hand because React
      // state updates land after this function moves on. Starts as whatever
      // is in memory, which at first sign in is the pre-account data.
      let settledTasks = tasks as UiTask[]
      let settledPet = pet
      let settledUser = userData
      let settledSocial = social
      let settledWardrobe = wardrobe
      // Writes the settled data into this account's bucket immediately.
      const writeBucket = async () => {
        await AsyncStorage.setItem(keys.tasks, JSON.stringify(settledTasks)).catch(() => {})
        await AsyncStorage.setItem(keys.pet, JSON.stringify(settledPet)).catch(() => {})
        await AsyncStorage.setItem(keys.user, JSON.stringify(settledUser)).catch(() => {})
        await AsyncStorage.setItem(keys.social, JSON.stringify(settledSocial)).catch(() => {})
        await AsyncStorage.setItem(keys.wardrobe, JSON.stringify(settledWardrobe)).catch(() => {})
      }
      // Loads a full data set (from either bucket) into state and locals.
      const adopt = async (source: typeof LEGACY_KEYS | ReturnType<typeof keysFor>) => {
        const savedTasks = await AsyncStorage.getItem(source.tasks)
        if (savedTasks) {
          settledTasks = JSON.parse(savedTasks)
          setTasks(settledTasks)
        }
        const savedPet = await AsyncStorage.getItem(source.pet)
        if (savedPet) {
          settledPet = JSON.parse(savedPet)
          setPet(settledPet)
        }
        const savedUser = await AsyncStorage.getItem(source.user)
        if (savedUser) {
          settledUser = JSON.parse(savedUser)
          setUserData(settledUser)
        }
        const savedSocial = await AsyncStorage.getItem(source.social)
        if (savedSocial) {
          settledSocial = JSON.parse(savedSocial)
          setSocial(settledSocial)
        }
        // Always set, so an account saved before the shop existed starts
        // with nothing instead of keeping the last account's accessories.
        const savedWardrobe = await AsyncStorage.getItem(source.wardrobe)
        settledWardrobe = restoreWardrobe(shop, savedWardrobe ? JSON.parse(savedWardrobe) : null)
        setWardrobe(settledWardrobe)
      }
      try {
        const bucketTasks = await AsyncStorage.getItem(keys.tasks)
        if (bucketTasks) {
          await adopt(keys)
        } else {
          const migratedTo = await AsyncStorage.getItem(MIGRATED_TO_KEY)
          if (!migratedTo) {
            await AsyncStorage.setItem(MIGRATED_TO_KEY, accountId)
            await writeBucket()
          } else if (migratedTo === accountId) {
            await adopt(LEGACY_KEYS)
            await writeBucket()
          } else {
            // Fresh accounts get the starter tasks, but any unfinished
            // starter dated today is moved to tomorrow: its time may
            // already have passed, and a brand new pet should not be
            // fined for sample tasks it never had a chance to do.
            const tomorrow = new Date()
            tomorrow.setDate(tomorrow.getDate() + 1)
            const tomorrowKey = dayKey(tomorrow)
            settledTasks = (initialTasks as UiTask[]).map((task) =>
              !task.done && task.date < tomorrowKey ? { ...task, date: tomorrowKey } : task,
            )
            settledPet = new Pet("pet-1", profile.petName).toData()
            settledUser = FRESH_USER_DATA
            settledSocial = EMPTY_SOCIAL
            settledWardrobe = emptyWardrobe
            setTasks(settledTasks)
            setPet(settledPet)
            setUserData(settledUser)
            setSocial(settledSocial)
            setWardrobe(settledWardrobe)
            await writeBucket()
          }
        }
      } catch {
        // A broken save should never stop the app from opening.
      }
      hasAccountRef.current = true
      activeAccountRef.current = accountId

      const serverTasks = await fetchTasks(accountId).catch(() => [])
      if (serverTasks.length) {
        setTasks(serverTasks.map(fromServerTask))
      } else if (settledTasks.length) {
        await syncTasks(accountId, settledTasks.map(toServerTask)).catch(() => {})
      }
      // The pull is done; pushes are allowed from here on.
      pulledForRef.current = accountId
    }
    settle()
  }, [loaded, profile])

  // Saves everything whenever any of it changes, into the active bucket
  // only. Skipped until the load above has finished, so the starter data
  // never overwrites a real save. Once any account has settled on this
  // phone, the signed-out state saves nothing at all, so logging out can
  // never stamp the outgoing account's data over another bucket.
  useEffect(() => {
    if (!loaded) return
    if (!profile && hasAccountRef.current) return
    if ((profile?.id ?? null) !== activeAccountRef.current) return
    const keys = profile ? keysFor(profile.id) : LEGACY_KEYS
    AsyncStorage.setItem(keys.tasks, JSON.stringify(tasks)).catch(() => {})
    AsyncStorage.setItem(keys.pet, JSON.stringify(pet)).catch(() => {})
    AsyncStorage.setItem(keys.user, JSON.stringify(userData)).catch(() => {})
    AsyncStorage.setItem(keys.social, JSON.stringify(social)).catch(() => {})
    AsyncStorage.setItem(keys.wardrobe, JSON.stringify(wardrobe)).catch(() => {})
    if (username) AsyncStorage.setItem(LEGACY_KEYS.username, username).catch(() => {})
  }, [loaded, profile, tasks, pet, userData, social, wardrobe, username])

  // After the pull, every change to tasks, the pet, or the streak is pushed
  // to the server: the task list itself, plus the headline numbers on the
  // profile row that friends and the leaderboard read.
  useEffect(() => {
    if (!loaded || !profile) return
    if (pulledForRef.current !== profile.id) return
    if (activeAccountRef.current !== profile.id) return
    const uiTasks = tasks as UiTask[]
    syncTasks(profile.id, uiTasks.map(toServerTask)).catch(() => {})
    updateProfileStats(profile.id, {
      petHealth: pet.currentHealth,
      coins: pet.coins,
      streakDays: userData.currentStreak,
      tasksDone: uiTasks.filter((task) => task.done).length,
      tasksTotal: uiTasks.length,
    }).catch(() => {})
  }, [loaded, profile, tasks, pet, userData])

  // Saves the notification switches whenever they change.
  useEffect(() => {
    if (!loaded) return
    AsyncStorage.setItem(NOTIFICATION_SETTINGS_KEY, JSON.stringify(notificationSettings)).catch(() => {})
  }, [loaded, notificationSettings])

  // Latest state for the timer below, so the interval is set up once instead
  // of restarting every time a task or the pet changes.
  const latest = useRef({ tasks, pet, userData })
  useEffect(() => {
    latest.current = { tasks, pet, userData }
  }, [tasks, pet, userData])

  // Missed deadlines cost the pet health even if the Tasks screen is never
  // opened. Each task is penalized at most once (its `expired` flag).
  // Finished days are also settled here, which is how a passed-out pet
  // recovers (see closeFinishedDays in models/taskBridge.ts).
  // Timers pause in the background, so also check when the app comes back.
  // Each check also keeps the 30-minute task reminders up to date.
  const checkRef = useRef(() => {})
  useEffect(() => {
    const checkExpirations = () => {
      // Wait until the saved data is back, so the starter tasks are
      // never the ones getting checked.
      if (!loadedRef.current) return
      const current = latest.current.tasks as UiTask[]
      const next = runWithUser(
        current,
        latest.current.pet,
        closeFinishedDays,
        latest.current.userData,
        activeReminders()
      )
      const wasExpired = new Set(current.filter((t) => t.expired).map((t) => t.id))
      const newlyExpired = next.tasks.some((t) => t.expired && !wasExpired.has(t.id))
      const dayClosed = next.user.lastClosedDay !== latest.current.userData.lastClosedDay
      // Only update state when something actually changed, to avoid a re-render every minute
      if (!newlyExpired && !dayClosed) return
      latest.current = { tasks: next.tasks, pet: next.pet, userData: next.user }
      setTasks(next.tasks)
      setPet(next.pet)
      setUserData(next.user)
    }

    checkRef.current = checkExpirations
    checkExpirations()
    // Ask for notification permission, then check again so reminders get
    // scheduled right away instead of on the next tick.
    setupNotifications().then(checkExpirations)
    const timer = setInterval(checkExpirations, EXPIRY_CHECK_MS)
    const subscription = RNAppState.addEventListener("change", (status) => {
      if (status === "active") checkExpirations()
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
    }
  }, [])

  // Check as soon as the saved data is back, instead of on the next tick.
  useEffect(() => {
    if (loaded) checkRef.current()
  }, [loaded])

  // Apply the Settings switches. The check afterwards schedules task
  // reminders again right away when they are switched back on.
  useEffect(() => {
    if (!loaded) return
    applyNotificationSettings(notificationSettings).then(() => checkRef.current())
  }, [loaded, notificationSettings])

  // Nothing renders until the saved data is back, so no screen ever
  // flashes the starter data over the user's real data.
  if (!loaded) return null

  return (
    <AppContext.Provider
      value={{
        tasks,
        setTasks,
        pet,
        setPet,
        username,
        profile,
        isDev: profile?.isDev ?? false,
        signInAs,
        logout,
        social,
        setSocial,
        streak: userData.currentStreak,
        notificationSettings,
        setNotificationSettings,
        wardrobe,
        setWardrobe,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error("useApp must be used inside AppProvider")
  return ctx
}
