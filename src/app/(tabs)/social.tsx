import { useState } from "react"
import { Pressable, Share, StyleSheet, TextInput, View } from "react-native"
import Pet from "../../components/Pet"
import Screen from "../../components/Screen"
import Text from "../../components/Text"
import TopBar from "../../components/TopBar"
import { useApp } from "../../context/AppContext"
import {
  acceptRequest,
  cancelRequest,
  declineRequest,
  friendsOf,
  incomingRequests,
  jointBonus,
  leaderboard,
  pointsFor,
  progressShareText,
  rankOf,
  sendRequest,
  setFriendJointDone,
  setMyJointDone,
  startJointTask,
  stateForHealth,
  type FriendProfile,
  type JointTaskItem,
} from "../../models"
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
// The two buttons stand in for the two phones: yours, and your friend's.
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

// The Social tab: requests on top, then your friends, the leaderboard,
// joint tasks, then people you can add.
export default function SocialScreen() {
  const { social, setSocial, tasks, pet, username, streak } = useApp()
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
    username: username ?? "you",
    displayName: username ?? "You",
    petName: "Tasqi",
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
  // The joint task form: a title, and which friend it is with.
  const [jointTitle, setJointTitle] = useState("")
  const [jointFriendId, setJointFriendId] = useState<string | null>(null)
  const addJoint = () => {
    if (!jointFriendId) return
    setSocial((s) => startJointTask(s, `joint-${Date.now()}`, jointTitle, jointFriendId))
    setJointTitle("")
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
              onAccept={() => setSocial((s) => acceptRequest(s, p.id))}
              onDecline={() => setSocial((s) => declineRequest(s, p.id))}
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
            onFriendDone={() => setSocial((s) => setFriendJointDone(s, j.id, !j.friendDone))}
            onMyDone={() => setSocial((s) => setMyJointDone(s, j.id, !j.myDone))}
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
        {people.map((p) => (
          <PersonRow
            key={p.id}
            onAdd={() => setSocial((s) => sendRequest(s, p.id))}
            onCancel={() => setSocial((s) => cancelRequest(s, p.id))}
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