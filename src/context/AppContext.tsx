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
import { initialSocialState } from "../data/socialSeed"
import { emptyWardrobe, Pet, type PetData, type SocialState, type UserData, type Wardrobe } from "../models"
import { closeFinishedDays, runWithUser, type UiTask } from "../models/taskBridge"
import {
  activeReminders,
  applyNotificationSettings,
  defaultNotificationSettings,
  setupNotifications,
  type NotificationSettings,
} from "../services/notifications"
import type { Task } from "../types"

// How often to look for missed deadlines while the app is open
const EXPIRY_CHECK_MS = 60 * 1000

// Where the app's data is saved on the phone, so it survives the app closing.
const STORAGE_KEYS = {
  tasks: "tasqi.tasks",
  pet: "tasqi.pet",
  user: "tasqi.user",
  social: "tasqi.social",
  username: "tasqi.username",
  notifications: "tasqi.notifications",
}

type AppState = {
  tasks: Task[]
  setTasks: Dispatch<SetStateAction<Task[]>>
  // Plain data so React re-renders on change; build a Pet from it with restoreState()
  pet: PetData
  setPet: Dispatch<SetStateAction<PetData>>
  username: string | null
  login: (name: string) => void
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

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [pet, setPet] = useState<PetData>(() => new Pet("pet-1", "Tasqi").toData())
  // The user's day progress (streak, last settled day). Internal for now; it
  // drives reviving a passed-out pet in checkExpirations() below.
  const [userData, setUserData] = useState<UserData>({
    currentStreak: 0,
    lastClosedDay: null,
    protectedDays: [],
    activeThemeKey: null,
  })
  const [username, setUsername] = useState<string | null>(null)
  // BACKEND: not saved yet, so purchases are lost on restart (the coins spent
  // are not refunded). Save and load it with the user, cleaning it on load
  // with restoreWardrobe(shop, saved) from models/shopBridge.ts.
  const [wardrobe, setWardrobe] = useState<Wardrobe>(emptyWardrobe)
  const [social, setSocial] = useState<SocialState>(initialSocialState)
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(defaultNotificationSettings)
  // False until the saved data has been read back from the phone.
  const [loaded, setLoaded] = useState(false)
  // Same flag as a ref, so the expiry timer below can see it too.
  const loadedRef = useRef(false)

  // Reads the saved data once when the app starts. Anything that was never
  // saved (first run) keeps the starter data from the useState calls above.
  useEffect(() => {
    const load = async () => {
      try {
        const savedTasks = await AsyncStorage.getItem(STORAGE_KEYS.tasks)
        if (savedTasks) setTasks(JSON.parse(savedTasks))
        const savedPet = await AsyncStorage.getItem(STORAGE_KEYS.pet)
        if (savedPet) setPet(JSON.parse(savedPet))
        const savedUser = await AsyncStorage.getItem(STORAGE_KEYS.user)
        if (savedUser) setUserData(JSON.parse(savedUser))
        const savedSocial = await AsyncStorage.getItem(STORAGE_KEYS.social)
        if (savedSocial) setSocial(JSON.parse(savedSocial))
        const savedName = await AsyncStorage.getItem(STORAGE_KEYS.username)
        if (savedName) setUsername(savedName)
        const savedNotifications = await AsyncStorage.getItem(STORAGE_KEYS.notifications)
        if (savedNotifications) {
          setNotificationSettings({ ...defaultNotificationSettings, ...JSON.parse(savedNotifications) })
        }
      } catch {
        // A broken save should never stop the app from opening.
      }
      loadedRef.current = true
      setLoaded(true)
    }
    load()
  }, [])

  // Saves everything whenever any of it changes. Skipped until the load
  // above has finished, so the starter data never overwrites a real save.
  useEffect(() => {
    if (!loaded) return
    AsyncStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks)).catch(() => {})
    AsyncStorage.setItem(STORAGE_KEYS.pet, JSON.stringify(pet)).catch(() => {})
    AsyncStorage.setItem(STORAGE_KEYS.user, JSON.stringify(userData)).catch(() => {})
    AsyncStorage.setItem(STORAGE_KEYS.social, JSON.stringify(social)).catch(() => {})
    if (username) AsyncStorage.setItem(STORAGE_KEYS.username, username).catch(() => {})
    AsyncStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notificationSettings)).catch(() => {})
  }, [loaded, tasks, pet, userData, social, username, notificationSettings])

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
        login: setUsername,
        logout: () => setUsername(null),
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