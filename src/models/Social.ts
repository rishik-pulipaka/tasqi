import { PetState } from "./Pet";

// One friend in the app: who they are, their pet, and how their day is going.
export type FriendProfile = {
  id: string;
  username: string;
  displayName: string;
  petName: string;
  // 0-100, the same scale as Pet health.
  petHealth: number;
  streakDays: number;
  tasksDone: number;
  tasksTotal: number;
  points: number;
};

// One task shared with a friend. It only counts when both people finish it.
export type JointTaskItem = {
  id: string;
  title: string;
  friendId: string;
  myDone: boolean;
  friendDone: boolean;
};

// All the social data the app keeps: everyone in the app, who is a friend,
// the friend requests going each way, and the joint tasks.
export type SocialState = {
  directory: FriendProfile[];
  friendIds: string[];
  incomingIds: string[];
  outgoingIds: string[];
  jointTasks: JointTaskItem[];
};

// Finds one person in the directory by id.
export function profileById(state: SocialState, id: string): FriendProfile | undefined {
  return state.directory.find((p) => p.id === id);
}

// Turns the friend id list into full friend profiles.
export function friendsOf(state: SocialState): FriendProfile[] {
  return state.friendIds
    .map((id) => profileById(state, id))
    .filter((p): p is FriendProfile => !!p);
}

// Turns a health number into the pet state, using the same cutoffs as the Pet class.
export function stateForHealth(petHealth: number): PetState {
  if (petHealth <= 0) return PetState.DEAD_PASSED_OUT;
  if (petHealth < 40) return PetState.DYING;
  if (petHealth < 66) return PetState.SAD;
  if (petHealth < 95) return PetState.REGULAR;
  return PetState.HYPED;
}

// Turns the incoming request id list into full profiles.
export function incomingRequests(state: SocialState): FriendProfile[] {
  return state.incomingIds
    .map((id) => profileById(state, id))
    .filter((p): p is FriendProfile => !!p);
}

// Sends a friend request. If that person already asked you, it accepts theirs instead.
export function sendRequest(state: SocialState, id: string): SocialState {
  if (!profileById(state, id)) return state;
  if (state.friendIds.includes(id) || state.outgoingIds.includes(id)) return state;
  if (state.incomingIds.includes(id)) return acceptRequest(state, id);
  return { ...state, outgoingIds: [...state.outgoingIds, id] };
}

// Accepts a friend request: they move from requests into friends.
export function acceptRequest(state: SocialState, id: string): SocialState {
  if (!state.incomingIds.includes(id)) return state;
  return {
    ...state,
    incomingIds: state.incomingIds.filter((x) => x !== id),
    friendIds: state.friendIds.includes(id) ? state.friendIds : [...state.friendIds, id],
  };
}

// Declines a friend request: the request goes away, no friendship.
export function declineRequest(state: SocialState, id: string): SocialState {
  return { ...state, incomingIds: state.incomingIds.filter((x) => x !== id) };
}

// Takes back a request you sent.
export function cancelRequest(state: SocialState, id: string): SocialState {
  return { ...state, outgoingIds: state.outgoingIds.filter((x) => x !== id) };
}

// Works out a score from a day's work: 10 points per finished task, 5 per streak day.
export function pointsFor(tasksDone: number, streakDays: number): number {
  return Math.max(0, tasksDone * 10 + streakDays * 5);
}

// Sorts people into leaderboard order: most points first,
// then most tasks done, then name, so ties never shuffle.
export function leaderboard(people: FriendProfile[]): FriendProfile[] {
  return [...people].sort(
    (a, b) => b.points - a.points || b.tasksDone - a.tasksDone || a.displayName.localeCompare(b.displayName),
  );
}

// Finds where one person ranks on a leaderboard, starting at 1.
export function rankOf(board: FriendProfile[], id: string): number {
  const index = board.findIndex((p) => p.id === id);
  return index === -1 ? 0 : index + 1;
}

// Starts a joint task with a friend. Both sides start unfinished.
export function startJointTask(
  state: SocialState,
  id: string,
  title: string,
  friendId: string,
): SocialState {
  const clean = title.trim();
  if (!clean || !state.friendIds.includes(friendId)) return state;
  if (state.jointTasks.some((j) => j.id === id)) return state;
  const item: JointTaskItem = { id, title: clean, friendId, myDone: false, friendDone: false };
  return { ...state, jointTasks: [...state.jointTasks, item] };
}

// Marks your side of a joint task done, or back to not done.
export function setMyJointDone(state: SocialState, jointId: string, done: boolean): SocialState {
  return {
    ...state,
    jointTasks: state.jointTasks.map((j) => (j.id === jointId ? { ...j, myDone: done } : j)),
  };
}

// Marks the friend's side of a joint task done, or back to not done.
// With a server this update would come from the friend's phone.
export function setFriendJointDone(state: SocialState, jointId: string, done: boolean): SocialState {
  return {
    ...state,
    jointTasks: state.jointTasks.map((j) => (j.id === jointId ? { ...j, friendDone: done } : j)),
  };
}

// Counts the bonus points from finished joint tasks. A normal task pays 10,
// and a finished joint task pays 10 more on top, which is the double reward.
export function jointBonus(state: SocialState): number {
  return state.jointTasks.filter((j) => j.myDone && j.friendDone).length * 10;
}

// Writes the short message the Share button sends out of the app.
export function progressShareText(me: FriendProfile, rank: number): string {
  return (
    `My Tasqi pet ${me.petName} is at ${Math.round(me.petHealth)}% health. ` +
    `I finished ${me.tasksDone}/${me.tasksTotal} tasks today, I am on a ${me.streakDays} day streak, ` +
    `and I rank #${rank} on my friends leaderboard with ${me.points} points.`
  );
}