// DEV ONLY: temporary button to put the pet back at 100 health while testing.
// To remove: delete this file and the <DevResetPet /> line (+ import) in app/(tabs)/index.tsx.
import { Pressable } from "react-native"
import { useApp } from "../context/AppContext"
import Text from "./Text"

export default function DevResetPet() {
  const { setPet } = useApp()

  if (!__DEV__) return null

  return (
    <Pressable
      onPress={() => setPet((p) => ({ ...p, currentHealth: 100, recoveryStreakDays: 0 }))}
      style={{ alignSelf: "center", marginTop: 10, padding: 6 }}
    >
      <Text style={{ fontSize: 12, textDecorationLine: "underline" }}>[dev] Reset pet to 100</Text>
    </Pressable>
  )
}
