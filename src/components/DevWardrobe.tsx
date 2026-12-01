// DEV ONLY: try any accessory on the pet while testing visuals. This does NOT
// buy, own, or equip anything (that's shop logic in src/models/).
// To remove: delete this file and the <DevWardrobe /> + devOutfit lines in app/(tabs)/index.tsx.
import { Pressable, View } from "react-native"
import { useApp } from "../context/AppContext"
import { ACCESSORIES, ACCESSORY_SLOTS } from "./accessories/catalog"
import Text from "./Text"

export default function DevWardrobe({
  value,
  onChange,
}: {
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const { isDev } = useApp()

  if (!__DEV__ || !isDev) return null

  // Tapping one toggles it; it replaces anything already in the same slot
  const toggle = (id: string) => {
    if (value.includes(id)) return onChange(value.filter((v) => v !== id))
    const slot = ACCESSORIES.find((a) => a.id === id)?.slot
    const kept = value.filter((v) => ACCESSORIES.find((a) => a.id === v)?.slot !== slot)
    onChange([...kept, id])
  }

  // One row per slot so the list stays readable as accessories are added
  return (
    <View style={{ marginTop: 6 }}>
      {ACCESSORY_SLOTS.map((slot) => (
        <View
          key={slot}
          style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ fontSize: 12 }}>[dev {slot}]</Text>
          {ACCESSORIES.filter((a) => a.slot === slot).map(({ id, name }) => (
            <Pressable key={id} onPress={() => toggle(id)} style={{ paddingVertical: 5, paddingHorizontal: 5 }}>
              <Text
                style={{ fontSize: 12, textDecorationLine: "underline", fontWeight: value.includes(id) ? "700" : "400" }}
              >
                {value.includes(id) ? `✓ ${name}` : name}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  )
}
