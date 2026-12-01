import { useFocusEffect } from "expo-router"
import { useCallback, useState } from "react"
import { Pressable, Share, StyleSheet, TextInput, View } from "react-native"
import Pet from "../../components/Pet"
import Screen from "../../components/Screen"
import Text from "../../components/Text"
import TopBar from "../../components/TopBar"
import { useApp } from "../../context/AppContext"
import {
  friendsOf,
  incomingRequests,
  jointBonus,
  leaderboard,
  pointsFor,
  progressShareText,
  rankOf,
  stateForHealth,
  type FriendProfile,
  type JointTaskItem,
  type SocialState,
} from "../../models"
import {
  acceptFriendship,
  createJointTask,
  deleteFriendship,
  fetchDirectory,
  fetchFriendships,
  fetchJointTasks,
  findProfileByCode,
  sendFriendRequest,
  updateJointTask,
  type FriendshipRow,
  type JointTaskRow,
  type Profile,
} from "../../services/backend"
import { colors, fonts, type } from "../../theme"

// Picks the health bar color: green when the pet is fine, yellow when sad, coral when dying.
function healthColor(health: number): string {
  if (health >= 66) return "#5da564"
  if (health >= 40) return colors.yellow
  return colors.coral
}

// The little health bar under a friend's name.
function HealthBar({ health }: { health: number }) {
  return (
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.max(0, Math.min(100, health))}%`, backgroundColor: healthColor(health) },
        ]}
      />
    </View>
  )
}

// A small pill button, used for Add, Accept, Decline, and Requested.
function SmallButton({
  label,
  onPress,
  soft,
}: {
  label: string
  onPress: () => void
  soft?: boolean
}) {
  return (
    <Pressable onPress={onPress} style={[styles.smallButton, soft && styles.smallButtonSoft]}>
      <Text style={[styles.smallButtonText, soft && styles.smallButtonTextSoft]}>{label}</Text>
    </Pressable>
  )
}

// One friend's card: their pet's picture, health bar, and how their day is going.
function FriendCard({ profile }: { profile: FriendProfile }) {
  return (
    <View style={styles.friendCard}>
      <View style={styles.petThumb}>
        <Pet small state={stateForHealth(profile.petHealth)} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>{profile.displayName}</Text>
        <Text style={styles.friendMeta}>
          {profile.petName} · {Math.round(profile.petHealth)}% health · {profile.streakDays} day
          streak
        </Text>
        <HealthBar health={profile.petHealth} />
        <Text style={styles.friendMeta}>
          {profile.tasksDone}/{profile.tasksTotal} tasks today · {profile.points} points
        </Text>
      </View>
    </View>
  )
}

// One person asking to be your friend, with Accept and Decline buttons.
function RequestRow({
  profile,
  onAccept,
  onDecline,
}: {
  profile: FriendProfile
  onAccept: () => void
  onDecline: () => void
}) {
  return (
    <View style={styles.friendCard}>
      <View style={styles.petThumb}>
        <Pet small state={stateForHealth(profile.petHealth)} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>{profile.displayName}</Text>
        <Text style={styles.friendMeta}>
          {profile.petName} · {Math.round(profile.petHealth)}% health
        </Text>
        <View style={styles.buttonRow}>
          <SmallButton label="Accept" onPress={onAccept} />
          <SmallButton label="Decline" onPress={onDecline} soft />
        </View>
      </View>
    </View>
  )
}

// One person you could add, with an Add button. After you tap it, the
// button says Requested, and tapping again takes the request back.
function PersonRow({
  profile,
  requested,
  onAdd,
  onCancel,
}: {
  profile: FriendProfile
  requested: boolean
  onAdd: () => void
  onCancel: () => void
}) {
  return (
    <View style={styles.friendCard}>
      <View style={styles.petThumb}>
        <Pet small state={stateForHealth(profile.petHealth)} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>{profile.displayName}</Text>
        <Text style={styles.friendMeta}>
          @{profile.username} · {profile.petName} · {Math.round(profile.petHealth)}% health
        </Text>
      </View>
      {requested ? (
        <SmallButton label="Requested" onPress={onCancel} soft />
      ) : (
        <SmallButton label="Add" onPress={onAdd} />
      )}
    </View>
  )
}

// One row on the leaderboard: rank number, name, pet, and points.
// Your own row is highlighted so you can spot yourself fast.
function LeaderRow({ rank, profile, isMe }: { rank: number; profile: FriendProfile; isMe: boolean }) {
  return (
    <View style={[styles.leaderRow, isMe && styles.leaderRowMe]}>
      <View style={styles.rankBadge}>
        <Text style={styles.rankText}>{rank}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>
          {profile.displayName}
          {isMe ? " (you)" : ""}
        </Text>
        <Text style={styles.friendMeta}>
          {profile.petName} · {profile.tasksDone}/{profile.tasksTotal} tasks · {profile.streakDays}{" "}
          day streak
        </Text>
      </View>
      <Text style={styles.pointsText}>{profile.points} pts</Text>
    </View>
  )
}

// One joint task: what it is, who it is with, and who has finished their side.
function JointRow({
  item,
  friendName,
  onMyDone,
  onFriendDone,
}: {
  item: JointTaskItem
  friendName: string
  onMyDone: () => void
  onFriendDone: () => void
}) {
  const finished = item.myDone && item.friendDone
  return (
    <View style={styles.friendCard}>
      <View style={{ flex: 1 }}>
        <Text style={styles.friendName}>{item.title}</Text>
        <Text style={styles.friendMeta}>
          With {friendName} · You: {item.myDone ? "done" : "not yet"} · {friendName.split(" ")[0]}:{" "}
          {item.friendDone ? "done" : "not yet"}
          {finished ? " · +10 bonus paid" : ""}
        </Text>
        <View style={styles.buttonRow}>
          <SmallButton
            label={item.myDone ? "Undo mine" : "I did it"}
            onPress={onMyDone}
            soft={item.myDone}
          />
          <SmallButton
            label={item.friendDone ? "Undo theirs" : "They did it"}
            onPress={onFriendDone}
            soft={item.friendDone}
          />
        </View>
      </View>
    </View>
  )
}

// Turns a backend account profile into the friend shape the screen uses.
// Points use the app's own rule, so the leaderboard compares everyone fairly.
function toFriendProfile(profile: Profile): FriendProfile {
  return {
    id: profile.id,
    username: profile.username,
    displayName: `${profile.firstName} ${profile.lastName}`.trim() || profile.username,
    petName: profile.petName,
    petHealth: profile.petHealth,
    streakDays: profile.streakDays,
    tasksDone: profile.tasksDone,
    tasksTotal: profile.tasksTotal,
    points: pointsFor(profile.tasksDone, profile.streakDays),
  }
}

// The Social tab: requests on top, then your friends, the leaderboard,
// joint tasks, then people you can add. Everything on this screen is read
// from the backend: real accounts, real friendship rows, real joint tasks.
// The screen reloads every time it is opened, so changes a friend makes on
// their phone show up here the next time you look.
export default function SocialScreen() {
  const { social, setSocial, tasks, pet, profile, streak } = useApp()
  const [ready, setReady] = useState(false)
  // The raw server rows behind the screen, kept so the buttons know which
  // row to accept, delete, or update.
  const [friendshipRows, setFriendshipRows] = useState<FriendshipRow[]>([])
  const [jointRows, setJointRows] = useState<JointTaskRow[]>([])

  // Loads the whole social picture from the backend and rebuilds the
  // screen's state from it: directory, friends, requests, joint tasks.
  const load = useCallback(async () => {
    if (!profile) return
    const [profiles, friendships, joints] = await Promise.all([
      fetchDirectory(),
      fetchFriendships(profile.id),
      fetchJointTasks(profile.id),
    ])
    const directory = profiles.filter((p) => p.id !== profile.id).map(toFriendProfile)
    const friendIds: string[] = []
    const incomingIds: string[] = []
    const outgoingIds: string[] = []
    for (const row of friendships) {
      const other = row.requesterId === profile.id ? row.addresseeId : row.requesterId
      if (row.status === "accepted") friendIds.push(other)
      else if (row.addresseeId === profile.id) incomingIds.push(other)
      else outgoingIds.push(other)
    }
    const jointTasks: JointTaskItem[] = joints.map((row) => {
      const iAmCreator = row.creatorId === profile.id
      return {
        id: row.id,
        title: row.title,
        friendId: iAmCreator ? row.partnerId : row.creatorId,
        myDone: iAmCreator ? row.creatorDone : row.partnerDone,
        friendDone: iAmCreator ? row.partnerDone : row.creatorDone,
      }
    })
    const built: SocialState = { directory, friendIds, incomingIds, outgoingIds, jointTasks }
    setFriendshipRows(friendships)
    setJointRows(joints)
    setSocial(built)
    setReady(true)
  }, [profile, setSocial])

  // Reload every time the tab is opened.
  useFocusEffect(
    useCallback(() => {
      load().catch(() => {})
    }, [load]),
  )

  const friends = friendsOf(social)
  const requests = incomingRequests(social)
  // People you can add: everyone who is not already a friend or asking you.
  const people = social.directory.filter(
    (p) => !social.friendIds.includes(p.id) && !social.incomingIds.includes(p.id),
  )
  // Your own profile, built from your real tasks, pet, and streak,
  // so the leaderboard compares you on the same numbers as everyone else.
  const myDone = tasks.filter((t) => t.done).length
  const me: FriendProfile = {
    id: "me",
    username: profile?.username ?? "you",
    displayName: profile ? `${profile.firstName} ${profile.lastName}`.trim() : "You",
    petName: profile?.petName ?? "Tasqi",
    petHealth: pet.currentHealth,
    streakDays: streak,
    tasksDone: myDone,
    tasksTotal: tasks.length,
    points: pointsFor(myDone, streak) + jointBonus(social),
  }
  const board = leaderboard([me, ...social.directory])
  const myRank = rankOf(board, "me")
  // Opens the phone's share sheet with your progress written out.
  const shareProgress = () => {
    Share.share({ message: progressShareText(me, myRank) }).catch(() => {})
  }

  // Finds the pending row where this person asked me, for Accept and Decline.
  const incomingRowFor = (personId: string) =>
    friendshipRows.find(
      (r) => r.requesterId === personId && r.addresseeId === profile?.id && r.status === "pending",
    )
  // Finds the pending row where I asked this person, for cancelling.
  const outgoingRowFor = (personId: string) =>
    friendshipRows.find(
      (r) => r.requesterId === profile?.id && r.addresseeId === personId && r.status === "pending",
    )

  // Accepts a friend request on the server, then reloads.
  const onAccept = async (personId: string) => {
    const row = incomingRowFor(personId)
    if (!row) return
    await acceptFriendship(row.id)
    await load()
  }
  // Declines a friend request on the server, then reloads.
  const onDecline = async (personId: string) => {
    const row = incomingRowFor(personId)
    if (!row) return
    await deleteFriendship(row.id)
    await load()
  }
  // Sends a friend request on the server, then reloads.
  const onAdd = async (personId: string) => {
    if (!profile) return
    await sendFriendRequest(profile.id, personId)
    await load()
  }
  // Takes back a request I sent, then reloads.
  const onCancel = async (personId: string) => {
    const row = outgoingRowFor(personId)
    if (!row) return
    await deleteFriendship(row.id)
    await load()
  }

  // Adding a friend by their friend code instead of the directory list.
  const [code, setCode] = useState("")
  const [codeMessage, setCodeMessage] = useState<string | null>(null)
  // Looks the code up and sends the request if it belongs to someone new.
  const addByCode = async () => {
    if (!profile || !code.trim()) return
    const target = await findProfileByCode(code)
    if (!target) {
      setCodeMessage("No account has that code. Check it and try again.")
      return
    }
    if (target.id === profile.id) {
      setCodeMessage("That is your own code. Give it to a friend instead.")
      return
    }
    if (social.friendIds.includes(target.id) || social.outgoingIds.includes(target.id)) {
      setCodeMessage(`You are already connected with ${target.firstName}.`)
      return
    }
    if (social.incomingIds.includes(target.id)) {
      const row = incomingRowFor(target.id)
      if (row) await acceptFriendship(row.id)
      setCodeMessage(`${target.firstName} had already asked you. You are friends now.`)
    } else {
      await sendFriendRequest(profile.id, target.id)
      setCodeMessage(`Request sent to ${target.firstName}.`)
    }
    setCode("")
    await load()
  }
  // Shares my own friend code so someone can add me.
  const shareMyCode = () => {
    if (!profile) return
    Share.share({ message: `Add me on Tasqi with my friend code: ${profile.friendCode}` }).catch(() => {})
  }

  // The joint task form: a title, and which friend it is with.
  const [jointTitle, setJointTitle] = useState("")
  const [jointFriendId, setJointFriendId] = useState<string | null>(null)
  // Creates the joint task on the server, then reloads.
  const addJoint = async () => {
    if (!profile || !jointFriendId || !jointTitle.trim()) return
    await createJointTask(profile.id, jointFriendId, jointTitle)
    setJointTitle("")
    await load()
  }
  // Flips my side of a joint task on the server, then reloads.
  const onMyJointDone = async (item: JointTaskItem) => {
    const row = jointRows.find((r) => r.id === item.id)
    if (!row || !profile) return
    const next = !item.myDone
    await updateJointTask(row.id, row.creatorId === profile.id ? { creatorDone: next } : { partnerDone: next })
    await load()
  }
  // Flips the friend's side of a joint task on the server, then reloads.
  // The row is shared, so both people on it can update it.
  const onFriendJointDone = async (item: JointTaskItem) => {
    const row = jointRows.find((r) => r.id === item.id)
    if (!row || !profile) return
    const next = !item.friendDone
    await updateJointTask(row.id, row.creatorId === profile.id ? { partnerDone: next } : { creatorDone: next })
    await load()
  }

  if (!ready) {
    return (
      <Screen>
        <TopBar detail="Progress is better together" title="Social" />
        <Text style={styles.emptyCopy}>Loading your circle...</Text>
      </Screen>
    )
  }

  return (
    <Screen>
      <TopBar detail="Progress is better together" title="Social" />

      <View style={styles.hero}>
        <Text style={type.eyebrow}>Your Tasqi circle</Text>
        <Text style={[type.h2, { fontSize: 25 }]}>
          {friends.length} {friends.length === 1 ? "friend" : "friends"}
        </Text>
        <Text style={styles.copy}>
          See how your friends' pets are doing. A healthy pet means they are keeping up with their
          tasks.
        </Text>
        <Text style={styles.heroRank}>
          You are #{myRank} on the leaderboard with {me.points} points.
        </Text>
        <View style={{ marginTop: 12, alignSelf: "flex-start" }}>
          <SmallButton label="Share my progress" onPress={shareProgress} />
        </View>
      </View>

      {requests.length > 0 ? (
        <View style={{ marginTop: 26 }}>
          <Text style={type.eyebrow}>Requests</Text>
          <Text style={type.h2}>Friend requests</Text>
          {requests.map((p) => (
            <RequestRow
              key={p.id}
              onAccept={() => onAccept(p.id)}
              onDecline={() => onDecline(p.id)}
              profile={p}
            />
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: 26 }}>
        <Text style={type.eyebrow}>Friends</Text>
        <Text style={type.h2}>Your circle</Text>
        {friends.length === 0 ? (
          <Text style={styles.emptyCopy}>No friends yet. They will show up here once you add them.</Text>
        ) : (
          friends.map((p) => <FriendCard key={p.id} profile={p} />)
        )}
      </View>

      <View style={{ marginTop: 26 }}>
        <Text style={type.eyebrow}>Leaderboard</Text>
        <Text style={type.h2}>Top Tasqis</Text>
        <View style={styles.leaderCard}>
          {board.map((p, i) => (
            <LeaderRow isMe={p.id === "me"} key={p.id} profile={p} rank={i + 1} />
          ))}
        </View>
      </View>

      <View style={{ marginTop: 26 }}>
        <Text style={type.eyebrow}>Joint tasks</Text>
        <Text style={type.h2}>Better together</Text>
        <Text style={styles.copy}>
          A task you share with a friend. When both of you finish it, you get a bonus 10 points on
          top of the normal 10, so it pays double.
        </Text>
        {social.jointTasks.map((j) => (
          <JointRow
            friendName={social.directory.find((p) => p.id === j.friendId)?.displayName ?? "Friend"}
            item={j}
            key={j.id}
            onFriendDone={() => onFriendJointDone(j)}
            onMyDone={() => onMyJointDone(j)}
          />
        ))}
        <TextInput
          onChangeText={setJointTitle}
          placeholder="New joint task, like Gym together at 5"
          placeholderTextColor={colors.muted}
          style={styles.input}
          value={jointTitle}
        />
        <View style={styles.buttonRow}>
          {friends.map((f) => (
            <SmallButton
              key={f.id}
              label={f.displayName.split(" ")[0]}
              onPress={() => setJointFriendId(f.id)}
              soft={jointFriendId !== f.id}
            />
          ))}
        </View>
        <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
          <SmallButton label="Start joint task" onPress={addJoint} />
        </View>
      </View>

      <View style={{ marginTop: 26 }}>
        <Text style={type.eyebrow}>Find people</Text>
        <Text style={type.h2}>Add friends</Text>
        <Text style={styles.copy}>
          Your friend code is {profile?.friendCode}. Share it, and anyone who enters it can add
          you.
        </Text>
        <View style={{ marginTop: 8, alignSelf: "flex-start" }}>
          <SmallButton label="Share my code" onPress={shareMyCode} />
        </View>
        <TextInput
          autoCapitalize="characters"
          autoCorrect={false}
          onChangeText={setCode}
          placeholder="Enter a friend code"
          placeholderTextColor={colors.muted}
          style={styles.input}
          value={code}
        />
        {codeMessage ? <Text style={styles.friendMeta}>{codeMessage}</Text> : null}
        <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
          <SmallButton label="Add by code" onPress={addByCode} />
        </View>
        {people.map((p) => (
          <PersonRow
            key={p.id}
            onAdd={() => onAdd(p.id)}
            onCancel={() => onCancel(p.id)}
            profile={p}
            requested={social.outgoingIds.includes(p.id)}
          />
        ))}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  hero: {
    padding: 20,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: colors.lavenderLine,
    borderRadius: 26,
  },
  copy: { marginTop: 8, color: colors.muted, fontSize: 13, lineHeight: 19 },
  friendCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
  },
  petThumb: {
    width: 92,
    height: 86,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  friendName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  friendMeta: { color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  barTrack: {
    height: 7,
    marginVertical: 6,
    backgroundColor: "#e7e3da",
    borderRadius: 999,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 999 },
  emptyCopy: { marginTop: 10, color: colors.muted, fontSize: 13, lineHeight: 19 },
  buttonRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  smallButton: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: colors.lavender,
    borderRadius: 999,
  },
  smallButtonSoft: { backgroundColor: colors.lavenderSoft },
  smallButtonText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.white },
  smallButtonTextSoft: { color: colors.lavender },
  heroRank: { marginTop: 10, fontFamily: fonts.semibold, fontSize: 13, color: colors.lavender },
  leaderCard: {
    marginTop: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 22,
  },
  leaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderRadius: 14,
  },
  leaderRowMe: { backgroundColor: colors.lavenderSoft, marginHorizontal: -8, paddingHorizontal: 8 },
  rankBadge: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.lavenderSoft,
    borderRadius: 999,
  },
  rankText: { fontFamily: fonts.bold, fontSize: 13, color: colors.lavender },
  pointsText: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  input: {
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
  },
})
