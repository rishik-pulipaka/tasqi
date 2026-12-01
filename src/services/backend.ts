import { supabase } from "./supabase"

// Talks to the Supabase backend: accounts, profiles, and (in later steps)
// tasks and social. Screens never call Supabase directly; they go through
// the functions here, the same way screens use the task bridge for models.

// One account's public profile row, as stored in the profiles table.
export type Profile = {
  id: string
  username: string
  firstName: string
  lastName: string
  petName: string
  friendCode: string
  isDev: boolean
  petHealth: number
  coins: number
  streakDays: number
  tasksDone: number
  tasksTotal: number
}

// The fields a new account gives at sign up.
export type SignUpDetails = {
  firstName: string
  lastName: string
  petName: string
  username: string
  email: string
  password: string
}

// Turns a profiles table row into the Profile shape the app uses.
function rowToProfile(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    username: String(row.username),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    petName: String(row.pet_name),
    friendCode: String(row.friend_code),
    isDev: Boolean(row.is_dev),
    petHealth: Number(row.pet_health),
    coins: Number(row.coins),
    streakDays: Number(row.streak_days),
    tasksDone: Number(row.tasks_done),
    tasksTotal: Number(row.tasks_total),
  }
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

// Makes a random friend code, 8 characters with no look-alike letters.
export function makeFriendCode(): string {
  let code = ""
  for (let i = 0; i < 8; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]
  }
  return code
}

// Creates the auth account, then its profile row. The friend code is
// retried if it happens to collide with an existing one.
export async function signUp(details: SignUpDetails): Promise<{ profile: Profile } | { error: string }> {
  const { data, error } = await supabase.auth.signUp({
    email: details.email.trim(),
    password: details.password,
  })
  if (error) return { error: error.message }
  const userId = data.user?.id
  if (!userId) return { error: "Sign up did not return an account. Is email confirmation still on?" }

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: row, error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: userId,
        username: details.username.trim(),
        first_name: details.firstName.trim(),
        last_name: details.lastName.trim(),
        pet_name: details.petName.trim() || "Tasqi",
        friend_code: makeFriendCode(),
      })
      .select()
      .single()
    if (!insertError && row) return { profile: rowToProfile(row) }
    // A username that is taken fails every time; only code collisions retry.
    if (insertError && !String(insertError.message).includes("friend_code")) {
      return { error: insertError.message }
    }
  }
  return { error: "Could not create a unique friend code. Try again." }
}

// Signs in with email and password, then loads the account's profile.
export async function signIn(email: string, password: string): Promise<{ profile: Profile } | { error: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) return { error: error.message }
  const profile = await fetchProfile(data.user.id)
  if (!profile) return { error: "This account has no profile row yet." }
  return { profile }
}

// Signs the current account out on this device.
export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

// Loads one account's profile by its auth id, or null if there is none.
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).single()
  if (error || !data) return null
  return rowToProfile(data)
}

// Restores the signed-in profile on app start, if a session was saved.
export async function restoreSessionProfile(): Promise<Profile | null> {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) return null
  return fetchProfile(userId)
}

// The task shape the sync functions move around. It mirrors the Tasks
// screen's UiTask fields that belong on the server; purely local fields
// (like a device calendar event id) never leave the phone.
export type ServerTask = {
  id: number
  title: string
  date: string
  time: string
  type: string
  done: boolean
  expired: boolean
  rewarded: boolean
  locationName: string | null
}

// Loads every task the account owns from the server.
export async function fetchTasks(userId: string): Promise<ServerTask[]> {
  const { data, error } = await supabase.from("tasks").select("*").eq("user_id", userId)
  if (error || !data) return []
  return data.map((row) => ({
    id: Number(row.id),
    title: String(row.title),
    date: String(row.date),
    time: String(row.time),
    type: String(row.type),
    done: Boolean(row.done),
    expired: Boolean(row.expired),
    rewarded: Boolean(row.rewarded),
    locationName: row.location_name ? String(row.location_name) : null,
  }))
}

// Saves the account's whole task list to the server: upserts every task
// and deletes the rows whose ids are no longer in the list.
export async function syncTasks(userId: string, tasks: ServerTask[]): Promise<void> {
  const rows = tasks.map((task) => ({
    id: String(task.id),
    user_id: userId,
    title: task.title,
    date: task.date,
    time: task.time,
    type: task.type,
    done: task.done,
    expired: task.expired,
    rewarded: task.rewarded,
    location_name: task.locationName,
  }))
  if (rows.length) {
    await supabase.from("tasks").upsert(rows)
  }
  const { data } = await supabase.from("tasks").select("id").eq("user_id", userId)
  const keep = new Set(rows.map((row) => row.id))
  const stale = (data ?? []).map((row) => String(row.id)).filter((id) => !keep.has(id))
  if (stale.length) {
    await supabase.from("tasks").delete().eq("user_id", userId).in("id", stale)
  }
}

// Loads every account's profile. This is the people directory and the
// leaderboard's raw material; profiles are public to signed-in users.
export async function fetchDirectory(): Promise<Profile[]> {
  const { data, error } = await supabase.from("profiles").select("*")
  if (error || !data) return []
  return data.map(rowToProfile)
}

// Finds the account that owns a friend code, or null if nobody does.
export async function findProfileByCode(code: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("friend_code", code.trim().toUpperCase())
    .single()
  if (error || !data) return null
  return rowToProfile(data)
}

// One friendship row: a request between two accounts, pending or accepted.
export type FriendshipRow = {
  id: string
  requesterId: string
  addresseeId: string
  status: "pending" | "accepted"
}

// Loads every friendship row the account is part of, sent or received.
export async function fetchFriendships(userId: string): Promise<FriendshipRow[]> {
  const { data, error } = await supabase
    .from("friendships")
    .select("*")
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
  if (error || !data) return []
  return data.map((row) => ({
    id: String(row.id),
    requesterId: String(row.requester_id),
    addresseeId: String(row.addressee_id),
    status: row.status === "accepted" ? "accepted" : "pending",
  }))
}

// Sends a friend request from one account to another.
export async function sendFriendRequest(requesterId: string, addresseeId: string): Promise<{ error?: string }> {
  const { error } = await supabase
    .from("friendships")
    .insert({ requester_id: requesterId, addressee_id: addresseeId, status: "pending" })
  return error ? { error: error.message } : {}
}

// Accepts a pending friendship row.
export async function acceptFriendship(id: string): Promise<void> {
  await supabase.from("friendships").update({ status: "accepted" }).eq("id", id)
}

// Deletes a friendship row: declining, cancelling, or unfriending.
export async function deleteFriendship(id: string): Promise<void> {
  await supabase.from("friendships").delete().eq("id", id)
}

// One joint task row, shared by exactly two accounts.
export type JointTaskRow = {
  id: string
  title: string
  creatorId: string
  partnerId: string
  creatorDone: boolean
  partnerDone: boolean
}

// Loads every joint task the account is part of.
export async function fetchJointTasks(userId: string): Promise<JointTaskRow[]> {
  const { data, error } = await supabase
    .from("joint_tasks")
    .select("*")
    .or(`creator_id.eq.${userId},partner_id.eq.${userId}`)
  if (error || !data) return []
  return data.map((row) => ({
    id: String(row.id),
    title: String(row.title),
    creatorId: String(row.creator_id),
    partnerId: String(row.partner_id),
    creatorDone: Boolean(row.creator_done),
    partnerDone: Boolean(row.partner_done),
  }))
}

// Creates a joint task between the signed-in account and a friend.
export async function createJointTask(creatorId: string, partnerId: string, title: string): Promise<void> {
  await supabase
    .from("joint_tasks")
    .insert({ creator_id: creatorId, partner_id: partnerId, title: title.trim() })
}

// Updates one side's done flag on a joint task row.
export async function updateJointTask(
  id: string,
  patch: { creatorDone?: boolean; partnerDone?: boolean },
): Promise<void> {
  const update: Record<string, boolean> = {}
  if (patch.creatorDone !== undefined) update.creator_done = patch.creatorDone
  if (patch.partnerDone !== undefined) update.partner_done = patch.partnerDone
  await supabase.from("joint_tasks").update(update).eq("id", id)
}

// Pushes the account's headline numbers onto its profile row, which is
// what friends, the leaderboard, and the friend cards all read.
export async function updateProfileStats(
  userId: string,
  stats: { petHealth: number; coins: number; streakDays: number; tasksDone: number; tasksTotal: number },
): Promise<void> {
  await supabase
    .from("profiles")
    .update({
      pet_health: stats.petHealth,
      coins: stats.coins,
      streak_days: stats.streakDays,
      tasks_done: stats.tasksDone,
      tasks_total: stats.tasksTotal,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId)
}
