import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
import { initialTasks } from "../data/initialTasks"
import { Pet, type PetData } from "../models"
import type { Task } from "../types"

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
