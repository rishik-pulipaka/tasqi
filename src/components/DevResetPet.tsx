// DEV ONLY: temporary buttons to set the pet's health while testing
// (each one lands in a different mood, to preview its animation).
// To remove: delete this file and the <DevResetPet /> line (+ import) in app/(tabs)/index.tsx.
import { Pressable, View } from "react-native"
import { useApp } from "../context/AppContext"
import Text from "./Text"

const PRESETS = [
  { label: "Hyped", health: 100 },
  { label: "Okay", health: 80 },
  { label: "Sad", health: 50 },
  { label: "Dying", health: 20 },
  { label: "Out", health: 0 },
]

export default function DevResetPet() {
  const { setPet, isDev } = useApp()

  if (!__DEV__ || !isDev) return null

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 4, marginTop: 10 }}>
      <Text style={{ fontSize: 12 }}>[dev]</Text>
      {PRESETS.map(({ label, health }) => (
        <Pressable
          key={label}
          onPress={() => setPet((p) => ({ ...p, currentHealth: health, recoveryStreakDays: 0 }))}
          style={{ padding: 6 }}
        >
          <Text style={{ fontSize: 12, textDecorationLine: "underline" }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  )
}
