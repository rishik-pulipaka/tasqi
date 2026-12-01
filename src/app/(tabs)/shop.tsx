import { Check, Coins, Lock } from "lucide-react-native"
import { useMemo, useRef, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native"
import AccessoryPreview from "../../components/accessories/AccessoryPreview"
import { ACCESSORY_SLOTS } from "../../components/accessories/catalog"
import DevCoins from "../../components/DevCoins" // DEV ONLY
import Pet from "../../components/Pet"
import Screen from "../../components/Screen"
import Text from "../../components/Text"
import TopBar from "../../components/TopBar"
import { useApp } from "../../context/AppContext"
import { shop } from "../../data/shopCatalog"
import {
  Accessory,
  buyItem,
  equipItem,
  itemStatus,
  Pet as PetModel,
  unequipItem,
  type EquipResult,
  type ItemStatus,
  type PurchaseResult,
} from "../../models"
import { colors, fonts, type } from "../../theme"

const SLOT_TITLES: Record<(typeof ACCESSORY_SLOTS)[number], string> = {
  head: "Head",
  eyes: "Eyes",
  face: "Face",
  neck: "Neck",
  shirt: "Shirts",
}

type Message = { tone: "info" | "success" | "error"; text: string }

export default function ShopScreen() {
  const { pet, setPet, wardrobe, setWardrobe } = useApp()
  // An item tapped once, waiting for a second tap to confirm buying it
  const [pending, setPending] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  // Swipeable pages, one per slot (head, eyes, ...). Pages are as wide as
  // the content area, which is only known after layout.
  const [page, setPage] = useState(0)
  const [pageWidth, setPageWidth] = useState(0)
  const pager = useRef<ScrollViewInstance>(null)
  const goToPage = (i: number) => {
    setPage(i)
    pager.current?.scrollTo({ x: i * pageWidth, animated: true })
  }

  const state = useMemo(() => {
    const model = new PetModel("pet-1", "Tasqi")
    model.restoreState(pet)
    return model.getState()
  }, [pet])

  const accessories = shop.getCatalog().filter((i): i is Accessory => i instanceof Accessory)

  // Tap: buy (tap twice to confirm) -> wear -> take off -> wear again
  const onTap = (item: Accessory) => {
    const id = item.getItemId()
    const name = item.getName()
    const price = item.getPriceInCoins()
    const status = itemStatus(shop, pet, wardrobe, id)

    if (status === "EQUIPPED" || status === "OWNED") {
      setPending(null)
      const out = status === "EQUIPPED" ? unequipItem(shop, wardrobe, id) : equipItem(shop, wardrobe, id)
      if (out.result !== "SUCCESS") return setMessage({ tone: "error", text: equipFailure(out.result, name) })
      setWardrobe(out.wardrobe)
      setMessage(null)
      return
    }

    if (status === "AFFORDABLE" && pending !== id) {
      setPending(id)
      setMessage({ tone: "info", text: `Tap ${name} again to buy it for ${price} coins.` })
      return
    }

    // Locked items go through here too, so the shop rules give the reason
    setPending(null)
    const bought = buyItem(shop, pet, wardrobe, id)
    if (bought.result !== "SUCCESS") {
      return setMessage({ tone: "error", text: purchaseFailure(bought.result, name, price - pet.coins) })
    }
    const worn = equipItem(shop, bought.wardrobe, id)
    setPet(bought.pet)
    setWardrobe(worn.wardrobe)
    setMessage({ tone: "success", text: `You bought ${name}! Tap it again to take it off.` })
  }

  return (
    <Screen>
      <TopBar detail="Treat your companion" title="Tasqi shop" />

      <View style={styles.hero}>
        <View style={styles.heroCircle} />
        <View style={{ flex: 1.3 }}>
          <Text style={type.eyebrow}>Wardrobe</Text>
          <Text style={[type.h2, { fontSize: 25, lineHeight: 27, maxWidth: 170 }]}>Make Tasqi yours</Text>
          <Text style={styles.heroCopy}>Each task earns 20 coins. Tap an item to buy it, tap again to take it off.</Text>
        </View>
        <View style={styles.heroPet}>
          <Pet accessories={wardrobe.equipped} small state={state} />
        </View>
      </View>
      <DevCoins />

      {message ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.message, styles[`message_${message.tone}`]]}
        >
          <Text style={[styles.messageText, styles[`messageText_${message.tone}`]]}>{message.text}</Text>
        </View>
      ) : null}

      <View accessibilityRole="tablist" style={styles.tabs}>
        {ACCESSORY_SLOTS.map((slot, i) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: i === page }}
            key={slot}
            onPress={() => goToPage(i)}
            style={[styles.tab, i === page && styles.tabActive]}
          >
            <Text style={[styles.tabText, i === page && styles.tabTextActive]}>{SLOT_TITLES[slot]}</Text>
          </Pressable>
        ))}
      </View>

      <View onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
        {pageWidth > 0 ? (
          <ScrollView
            horizontal
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / pageWidth))}
            pagingEnabled
            ref={pager}
            scrollEventThrottle={16}
            showsHorizontalScrollIndicator={false}
          >
            {ACCESSORY_SLOTS.map((slot) => (
              <View key={slot} style={[styles.grid, { width: pageWidth }]}>
                {accessories
                  .filter((a) => a.getSlot() === slot)
                  .map((item) => (
                    <ItemCard
                      item={item}
                      key={item.getItemId()}
                      onPress={() => onTap(item)}
                      pending={pending === item.getItemId()}
                      status={itemStatus(shop, pet, wardrobe, item.getItemId())}
                    />
                  ))}
                {/* Keeps the last row's cards from stretching apart */}
                <View style={styles.spacer} />
                <View style={styles.spacer} />
              </View>
            ))}
          </ScrollView>
        ) : null}
      </View>
    </Screen>
  )
}

function ItemCard({
  item,
  status,
  pending,
  onPress,
}: {
  item: Accessory
  status: ItemStatus
  pending: boolean
  onPress: () => void
}) {
  const price = item.getPriceInCoins()
  const locked = status === "LOCKED"
  const label = {
    LOCKED: `locked, costs ${price} coins`,
    AFFORDABLE: pending ? `tap again to buy for ${price} coins` : `costs ${price} coins`,
    OWNED: "owned, tap to wear",
    EQUIPPED: "wearing, tap to take off",
  }[status]

  return (
    <Pressable
      accessibilityLabel={`${item.getName()}, ${label}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        status === "EQUIPPED" && styles.cardEquipped,
        pending && styles.cardPending,
        pressed && { opacity: 0.75 },
      ]}
    >
      <View style={[styles.preview, locked && { opacity: 0.45 }]}>
        <AccessoryPreview height={58} id={item.getItemId()} width={76} />
      </View>
      {locked ? (
        <View style={styles.lockBadge}>
          <Lock color={colors.muted} size={12} />
        </View>
      ) : null}
      <Text numberOfLines={1} style={styles.cardName}>
        {item.getName()}
      </Text>
      <StatusChip pending={pending} price={price} status={status} />
    </Pressable>
  )
}

function StatusChip({ status, price, pending }: { status: ItemStatus; price: number; pending: boolean }) {
  if (status === "EQUIPPED") {
    return (
      <View style={[styles.chip, { backgroundColor: colors.lavender }]}>
        <Check color={colors.white} size={12} />
        <Text style={[styles.chipText, { color: colors.white }]}>Wearing</Text>
      </View>
    )
  }
  if (status === "OWNED") {
    return (
      <View style={[styles.chip, { backgroundColor: colors.lavenderSoft }]}>
        <Text style={[styles.chipText, { color: colors.lavender }]}>Owned</Text>
      </View>
    )
  }
  if (status === "AFFORDABLE" && pending) {
    return (
      <View style={[styles.chip, { backgroundColor: colors.coral }]}>
        <Text style={[styles.chipText, { color: colors.white }]}>Buy · {price}</Text>
      </View>
    )
  }
  const locked = status === "LOCKED"
  return (
    <View style={[styles.chip, { backgroundColor: locked ? colors.panel : colors.yellowSoft }]}>
      {locked ? <Lock color={colors.muted} size={11} /> : <Coins color="#806120" size={12} />}
      <Text style={[styles.chipText, { color: locked ? colors.muted : "#806120" }]}>{price}</Text>
    </View>
  )
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function purchaseFailure(result: PurchaseResult, name: string, short: number): string {
  if (result === "INSUFFICIENT_COINS") {
    return `You need ${short} more ${short === 1 ? "coin" : "coins"} for ${name}. Finish a few tasks and come back!`
  }
  if (result === "ALREADY_OWNED") return `You already own ${name}.`
  return `${name} isn't for sale right now.`
}

function equipFailure(result: EquipResult, name: string): string {
  if (result === "NOT_OWNED") return `Buy ${name} before Tasqi can wear it.`
  if (result === "NOT_EQUIPPED") return `Tasqi isn't wearing ${name}.`
  return `${name} isn't for sale right now.`
}

const styles = StyleSheet.create({
  hero: {
    minHeight: 190,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    padding: 23,
    backgroundColor: "#f8dd93",
    borderWidth: 1,
    borderColor: "#ecd17f",
    borderRadius: 26,
  },
  heroCircle: {
    position: "absolute",
    right: -45,
    bottom: -80,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(255,253,247,0.42)",
  },
  heroCopy: { maxWidth: 210, marginTop: 10, color: "#6d5a32", fontSize: 12, lineHeight: 18 },
  heroPet: { flex: 0.7, alignItems: "center", alignSelf: "flex-end", transform: [{ scale: 1.1 }, { translateY: 7 }] },
  message: { marginTop: 14, padding: 13, borderRadius: 15 },
  message_info: { backgroundColor: colors.lavenderSoft },
  message_success: { backgroundColor: "#e5f1e6" },
  message_error: { backgroundColor: colors.coralSoft },
  messageText: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 18 },
  messageText_info: { color: colors.lavender },
  messageText_success: { color: "#3f6b44" },
  messageText_error: { color: colors.coralDark },
  tabs: {
    flexDirection: "row",
    gap: 4,
    marginTop: 18,
    marginBottom: 12,
    padding: 4,
    backgroundColor: colors.panel,
    borderRadius: 999,
  },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  tabActive: { backgroundColor: colors.ink },
  tabText: { fontFamily: fonts.bold, fontSize: 12, color: colors.muted },
  tabTextActive: { color: colors.white },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
    justifyContent: "space-between",
    rowGap: 10,
  },
  spacer: { width: "31.5%", height: 0 },
  card: {
    width: "31.5%",
    alignItems: "center",
    gap: 6,
    paddingTop: 10,
    paddingBottom: 9,
    paddingHorizontal: 6,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
  },
  cardEquipped: { borderColor: colors.lavender, borderWidth: 2, backgroundColor: colors.lavenderSoft },
  cardPending: { borderColor: colors.coral, borderWidth: 2 },
  preview: { height: 58, alignItems: "center", justifyContent: "center" },
  lockBadge: {
    position: "absolute",
    top: 7,
    right: 7,
    padding: 4,
    borderRadius: 99,
    backgroundColor: colors.panel,
  },
  cardName: { fontFamily: fonts.bold, fontSize: 11.5, textAlign: "center" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  chipText: { fontFamily: fonts.bold, fontSize: 11 },
})
