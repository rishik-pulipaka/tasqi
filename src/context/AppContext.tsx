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
import { initialTasks } from "../data/initialTasks"
import { Pet, type PetData } from "../models"
import { runWithUser, type UiTask } from "../models/taskBridge"
import type { Task } from "../types"

// How often to look for missed deadlines while the app is open
const EXPIRY_CHECK_MS = 60 * 1000

type AppState = {
  tasks: Task[]
  setTasks: Dispatch<SetStateAction<Task[]>>
  // Plain data so React re-renders on change; build a Pet from it with restoreState()
  pet: PetData
  setPet: Dispatch<SetStateAction<PetData>>
  username: string | null
  login: (name: string) => void
  logout: () => void
}

const AppContext = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [pet, setPet] = useState<PetData>(() => new Pet("pet-1", "Tasqi").toData())
  const [username, setUsername] = useState<string | null>(null)

  // Latest state for the timer below, so the interval is set up once instead
  // of restarting every time a task or the pet changes.
  const latest = useRef({ tasks, pet })
  useEffect(() => {
    latest.current = { tasks, pet }
  }, [tasks, pet])

  // Missed deadlines cost the pet health even if the Tasks screen is never
  // opened. Each task is penalized at most once (its `expired` flag).
  // Timers pause in the background, so also check when the app comes back.
  useEffect(() => {
    const checkExpirations = () => {
      const current = latest.current.tasks as UiTask[]
      const next = runWithUser(current, latest.current.pet)
      const wasExpired = new Set(current.filter((t) => t.expired).map((t) => t.id))
      // Only update state when something actually expired, to avoid a re-render every minute
      if (!next.tasks.some((t) => t.expired && !wasExpired.has(t.id))) return
      latest.current = next
      setTasks(next.tasks)
      setPet(next.pet)
    }

    checkExpirations()
    const timer = setInterval(checkExpirations, EXPIRY_CHECK_MS)
    const subscription = RNAppState.addEventListener("change", (status) => {
      if (status === "active") checkExpirations()
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
    }
  }, [])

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
