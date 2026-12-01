// DEV ONLY: free coins for testing the shop without finishing tasks.
// To remove: delete this file and the <DevCoins /> line (+ import) in app/(tabs)/shop.tsx.
import { Pressable, View } from "react-native"
import { useApp } from "../context/AppContext"
import Text from "./Text"

export default function DevCoins() {
  const { setPet, isDev } = useApp()

  if (!__DEV__ || !isDev) return null

  return (
    <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 4, marginTop: 10 }}>
      <Text style={{ fontSize: 12 }}>[dev]</Text>
      <Pressable onPress={() => setPet((p) => ({ ...p, coins: p.coins + 100 }))} style={{ padding: 6 }}>
        <Text style={{ fontSize: 12, textDecorationLine: "underline" }}>+100 coins</Text>
      </Pressable>
    </View>
  )
}
