import {
  acceptRequest,
  cancelRequest,
  declineRequest,
  friendsOf,
  incomingRequests,
  jointBonus,
  leaderboard,
  pointsFor,
  profileById,
  progressShareText,
  rankOf,
  sendRequest,
  setFriendJointDone,
  setMyJointDone,
  startJointTask,
  stateForHealth,
  type FriendProfile,
  type SocialState,
} from "../../src/models/Social";
import { PetState } from "../../src/models/Pet";

// A small fake directory so every test runs on known numbers.
function person(id: string, points: number, tasksDone = 0): FriendProfile {
  return {
    id,
    username: id,
    displayName: id,
    petName: "Pet",
    petHealth: 80,
    streakDays: 0,
    tasksDone,
    tasksTotal: 5,
    points,
  };
}

// A starting state: b is a friend, c asked us, nobody else is connected.
function baseState(): SocialState {
  return {
    directory: [person("a", 10), person("b", 30), person("c", 20)],
    friendIds: ["b"],
    incomingIds: ["c"],
    outgoingIds: [],
    jointTasks: [],
  };
}

describe("profile lookup", () => {
  // Finds a person who exists.
  it("finds a profile by id", () => {
    expect(profileById(baseState(), "a")?.id).toBe("a");
  });

  // Unknown ids come back empty instead of crashing.
  it("returns undefined for an unknown id", () => {
    expect(profileById(baseState(), "zzz")).toBeUndefined();
  });

  // The friend id list turns into the friend profiles.
  it("friendsOf returns the friend profiles", () => {
    expect(friendsOf(baseState()).map((p) => p.id)).toEqual(["b"]);
  });

  // The incoming id list turns into request profiles.
  it("incomingRequests returns the request profiles", () => {
    expect(incomingRequests(baseState()).map((p) => p.id)).toEqual(["c"]);
  });
});

describe("pet state from health", () => {
  // The top band is the hyped pet.
  it("95 and up is hyped", () => {
    expect(stateForHealth(95)).toBe(PetState.HYPED);
    expect(stateForHealth(100)).toBe(PetState.HYPED);
  });

  // The middle bands match the Pet class cutoffs.
  it("66 to 94 is regular, 40 to 65 is sad, 1 to 39 is dying", () => {
    expect(stateForHealth(66)).toBe(PetState.REGULAR);
    expect(stateForHealth(40)).toBe(PetState.SAD);
    expect(stateForHealth(39)).toBe(PetState.DYING);
    expect(stateForHealth(1)).toBe(PetState.DYING);
  });

  // Zero health is the passed out pet.
  it("0 is dead or passed out", () => {
    expect(stateForHealth(0)).toBe(PetState.DEAD_PASSED_OUT);
  });
});

describe("friend requests", () => {
  // Sending a request puts the id on the outgoing list.
  it("sendRequest adds an outgoing request", () => {
    const next = sendRequest(baseState(), "a");
    expect(next.outgoingIds).toEqual(["a"]);
  });

  // Sending twice does not duplicate the request.
  it("sendRequest does not duplicate", () => {
    const once = sendRequest(baseState(), "a");
    expect(sendRequest(once, "a").outgoingIds).toEqual(["a"]);
  });

  // You cannot request someone who is already a friend or does not exist.
  it("sendRequest ignores friends and unknown ids", () => {
    expect(sendRequest(baseState(), "b").outgoingIds).toEqual([]);
    expect(sendRequest(baseState(), "zzz").outgoingIds).toEqual([]);
  });

  // Sending a request to someone who already asked you accepts them instead.
  it("sendRequest to a requester accepts them", () => {
    const next = sendRequest(baseState(), "c");
    expect(next.friendIds).toContain("c");
    expect(next.incomingIds).toEqual([]);
  });

  // Accepting moves the person from requests into friends.
  it("acceptRequest makes them a friend", () => {
    const next = acceptRequest(baseState(), "c");
    expect(next.friendIds).toContain("c");
    expect(next.incomingIds).toEqual([]);
  });

  // Declining removes the request and adds no friend.
  it("declineRequest just removes the request", () => {
    const next = declineRequest(baseState(), "c");
    expect(next.incomingIds).toEqual([]);
    expect(next.friendIds).toEqual(["b"]);
  });

  // Cancelling takes back a request you sent.
  it("cancelRequest removes the outgoing request", () => {
    const sent = sendRequest(baseState(), "a");
    expect(cancelRequest(sent, "a").outgoingIds).toEqual([]);
  });

  // None of the request functions change the state they were given.
  it("request functions do not mutate the input state", () => {
    const state = baseState();
    sendRequest(state, "a");
    acceptRequest(state, "c");
    declineRequest(state, "c");
    expect(state.outgoingIds).toEqual([]);
    expect(state.incomingIds).toEqual(["c"]);
    expect(state.friendIds).toEqual(["b"]);
  });
});

describe("points and leaderboard", () => {
  // The scoring rule: 10 per task, 5 per streak day.
  it("pointsFor pays 10 per task and 5 per streak day", () => {
    expect(pointsFor(3, 2)).toBe(40);
    expect(pointsFor(0, 0)).toBe(0);
  });

  // The board sorts by points, highest first.
  it("leaderboard sorts by points", () => {
    const board = leaderboard([person("a", 10), person("b", 30), person("c", 20)]);
    expect(board.map((p) => p.id)).toEqual(["b", "c", "a"]);
  });

  // Ties on points break by tasks done, so the order stays steady.
  it("leaderboard breaks point ties by tasks done", () => {
    const board = leaderboard([person("a", 20, 1), person("b", 20, 4)]);
    expect(board.map((p) => p.id)).toEqual(["b", "a"]);
  });

  // Rank counts from 1, and a missing person ranks 0.
  it("rankOf counts from 1", () => {
    const board = leaderboard([person("a", 10), person("b", 30)]);
    expect(rankOf(board, "b")).toBe(1);
    expect(rankOf(board, "a")).toBe(2);
    expect(rankOf(board, "zzz")).toBe(0);
  });

  // Sorting does not change the list it was given.
  it("leaderboard does not mutate its input", () => {
    const people = [person("a", 10), person("b", 30)];
    leaderboard(people);
    expect(people.map((p) => p.id)).toEqual(["a", "b"]);
  });
});

describe("joint tasks", () => {
  // Starting a joint task adds it with both sides unfinished.
  it("startJointTask adds an unfinished task", () => {
    const next = startJointTask(baseState(), "j1", "Gym together", "b");
    expect(next.jointTasks).toHaveLength(1);
    expect(next.jointTasks[0].myDone).toBe(false);
    expect(next.jointTasks[0].friendDone).toBe(false);
  });

  // Joint tasks only work with real friends and a real title.
  it("startJointTask ignores strangers and empty titles", () => {
    expect(startJointTask(baseState(), "j1", "Gym", "a").jointTasks).toHaveLength(0);
    expect(startJointTask(baseState(), "j1", "   ", "b").jointTasks).toHaveLength(0);
  });

  // The bonus only pays when both sides are done, and it pays 10.
  it("jointBonus pays 10 per fully finished joint task", () => {
    let state = startJointTask(baseState(), "j1", "Gym together", "b");
    expect(jointBonus(state)).toBe(0);
    state = setMyJointDone(state, "j1", true);
    expect(jointBonus(state)).toBe(0);
    state = setFriendJointDone(state, "j1", true);
    expect(jointBonus(state)).toBe(10);
  });

  // Undoing one side takes the bonus back.
  it("undoing a side removes the bonus", () => {
    let state = startJointTask(baseState(), "j1", "Gym together", "b");
    state = setMyJointDone(state, "j1", true);
    state = setFriendJointDone(state, "j1", true);
    state = setMyJointDone(state, "j1", false);
    expect(jointBonus(state)).toBe(0);
  });
});

describe("progress sharing", () => {
  // The share message carries the numbers a friend would want to see.
  it("progressShareText includes health, tasks, streak, rank, and points", () => {
    const me: FriendProfile = {
      id: "me",
      username: "me",
      displayName: "Me",
      petName: "Tasqi",
      petHealth: 88,
      streakDays: 4,
      tasksDone: 3,
      tasksTotal: 5,
      points: 50,
    };
    const text = progressShareText(me, 2);
    expect(text).toContain("88%");
    expect(text).toContain("3/5");
    expect(text).toContain("4 day streak");
    expect(text).toContain("#2");
    expect(text).toContain("50 points");
  });
});