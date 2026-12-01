import AsyncStorage from "@react-native-async-storage/async-storage"
import { createClient } from "@supabase/supabase-js"

// The connection to the Tasqi backend (Supabase).
// The anon key is made to live inside apps: it only opens the door, and the
// database's row level security rules decide what each account can touch.
// Paste the Project URL and anon public key from the dashboard here.
const SUPABASE_URL = "https://wqzdfwhbvktzrvrsrric.supabase.co"
const SUPABASE_ANON_KEY = "sb_publishable_6cL1b2PVJmD6e7YsBrAMmA_asBZzWj6"

// Creates the one shared Supabase client for the whole app.
// The login session is stored in AsyncStorage so it survives the app closing.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})
