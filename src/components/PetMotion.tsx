import { useEffect, useRef, type ReactNode } from "react"
import { Pressable } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"
import { PetState } from "../models"

/**
 * Mood-specific movement for the pet image.
 *
 *  HYPED           dances: bouncy hops with squash & stretch, side-to-side
 *                  tilts, and a big jump with a twirl every few seconds
 *  REGULAR         calm breathing bob with an occasional curious head tilt
 *  SAD             sits lower, rocks slowly, and lets out a big sigh now and then
 *  DYING           trembles, and keeps sagging sideways before catching itself
 *  DEAD_PASSED_OUT floats and drifts like a ghost, slightly see-through
 *
 * Plus reactions: a hop when the mood improves, a flinch when it drops, and
 * a mood-appropriate response when the pet is tapped.
 *
 * Loops (x, y, rot, sx, sy, turn, opacity) and one-shot reactions (r*) use
 * separate values and are combined in the style, so a reaction never
 * interrupts the mood loop. With "Reduce Motion" on, the pet holds still.
 */

// Higher = happier. Used to tell whether the mood went up or down.
const RANK: Record<PetState, number> = {
  [PetState.DEAD_PASSED_OUT]: 0,
  [PetState.DYING]: 1,
  [PetState.SAD]: 2,
  [PetState.REGULAR]: 3,
  [PetState.HYPED]: 4,
}

const smooth = Easing.inOut(Easing.sin)
const rise = Easing.out(Easing.quad)
const fall = Easing.in(Easing.quad)

const to = (value: number, duration: number, easing = smooth) =>
  withTiming(value, { duration, easing })

const loop = (...steps: number[]) =>
  withRepeat(withSequence(...steps), -1, false)

type Motion = {
  x: SharedValue<number>
  y: SharedValue<number>
  rot: SharedValue<number>
  sx: SharedValue<number>
  sy: SharedValue<number>
  turn: SharedValue<number>
  opacity: SharedValue<number>
}

// `k` scales distances so the small pet moves proportionally less
function startMood(state: PetState, m: Motion, k: number) {
  switch (state) {
    case PetState.HYPED: {
      const B = 360 // one dance beat
      const hops: number[] = []
      const stretch: number[] = []
      const widen: number[] = []
      for (let i = 0; i < 6; i++) {
        hops.push(to(-14 * k, B / 2, rise), to(0, B / 2, fall))
        stretch.push(to(1.06, B / 2), to(0.92, B / 2))
        widen.push(to(0.96, B / 2), to(1.06, B / 2))
      }
      // beats 7-8: big jump with a twirl
      m.y.set(loop(...hops, to(-30 * k, B, rise), to(0, B, fall)))
      m.sy.set(loop(...stretch, to(1.08, B), to(0.9, B)))
      m.sx.set(loop(...widen, to(0.95, B), to(1.08, B)))
      m.rot.set(loop(to(7, B), to(-7, B), to(7, B), to(-7, B), to(7, B), to(-7, B), to(0, B), to(0, B)))
      m.turn.set(loop(to(1, 6 * B), to(-1, B), to(1, B)))
      break
    }
    case PetState.REGULAR:
      m.y.set(loop(to(-5 * k, 1500), to(0, 1500)))
      m.sy.set(loop(to(1.02, 1500), to(1, 1500)))
      m.sx.set(loop(to(0.99, 1500), to(1, 1500)))
      // every 6s: a curious head tilt
      m.rot.set(loop(to(0, 3400), to(6, 450), to(6, 900), to(0, 450), to(0, 800)))
      break
    case PetState.SAD:
      m.y.set(withSequence(to(6 * k, 600), loop(to(9 * k, 2200), to(6 * k, 2200))))
      m.rot.set(loop(to(-3, 2600), to(3, 2600)))
      // every 6s: a big sigh (deflate, then slowly refill)
      m.sy.set(loop(to(1, 3800), to(0.92, 700, rise), to(1, 1500)))
      m.sx.set(loop(to(1, 3800), to(1.05, 700, rise), to(1, 1500)))
      break
    case PetState.DYING: {
      const shiver: number[] = []
      for (let i = 0; i < 8; i++) {
        shiver.push(to(1.5 * k, 50, Easing.linear), to(-1.5 * k, 50, Easing.linear))
      }
      m.x.set(loop(...shiver, to(0, 100), to(0, 2300)))
      m.y.set(withSequence(to(8 * k, 600), loop(to(10 * k, 2000), to(8 * k, 2000))))
      m.sy.set(to(0.96, 600))
      m.sx.set(to(1.02, 600))
      // slowly sags to the side... then catches itself
      m.rot.set(loop(to(0, 2400), to(11, 1000, fall), to(11, 250), to(2, 220, rise), to(0, 900)))
      break
    }
    case PetState.DEAD_PASSED_OUT:
      m.y.set(loop(to(-10 * k, 2600), to(0, 2600)))
      m.x.set(loop(to(-4 * k, 3200), to(4 * k, 3200)))
      m.rot.set(loop(to(-3, 2900), to(3, 2900)))
      m.opacity.set(loop(to(0.72, 2600), to(0.95, 2600)))
      break
  }
}

export default function PetMotion({
  state,
  small = false,
  children,
}: {
  state: PetState
  small?: boolean
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const k = small ? 0.6 : 1

  // Mood loop
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const rot = useSharedValue(0)
  const sx = useSharedValue(1)
  const sy = useSharedValue(1)
  const turn = useSharedValue(1)
  const opacity = useSharedValue(1)
  // One-shot reactions (tap / mood change)
  const ry = useSharedValue(0)
  const rrot = useSharedValue(0)
  const rs = useSharedValue(1)
  const rturn = useSharedValue(1)

  const prevState = useRef(state)

  useEffect(() => {
    const m = { x, y, rot, sx, sy, turn, opacity }
    const all = [x, y, rot, sx, sy, turn, opacity]
    all.forEach((v) => cancelAnimation(v))

    // Ease back to neutral, then start the new mood
    x.set(to(0, 300))
    y.set(to(0, 300))
    rot.set(to(0, 300))
    sx.set(to(1, 300))
    sy.set(to(1, 300))
    turn.set(to(1, 300))
    opacity.set(to(1, 300))
    if (!reduceMotion) startMood(state, m, k)

    // Mood changed: hop if it got better, flinch if it got worse
    const before = prevState.current
    prevState.current = state
    if (before !== state && !reduceMotion) {
      if (RANK[state] > RANK[before]) {
        ry.set(withSequence(to(-24 * k, 220, rise), to(0, 260, fall)))
        rs.set(withSequence(to(1.08, 220), to(0.94, 260), to(1, 200)))
      } else {
        rs.set(withSequence(to(0.88, 120, rise), to(1, 500)))
        rrot.set(withSequence(to(-6, 80), to(6, 80), to(-4, 80), to(0, 120)))
      }
    }

    return () => all.forEach((v) => cancelAnimation(v))
  }, [state, reduceMotion, k, x, y, rot, sx, sy, turn, opacity, ry, rs, rrot])

  const onTap = () => {
    if (reduceMotion) return
    switch (state) {
      case PetState.HYPED: // happy twirl
        rturn.set(withSequence(to(-1, 220), to(1, 220)))
        ry.set(withSequence(to(-20 * k, 220, rise), to(0, 220, fall)))
        break
      case PetState.REGULAR: // cheerful hop
        ry.set(withSequence(to(-16 * k, 180, rise), to(0, 220, fall)))
        rs.set(withSequence(to(1.05, 180), to(0.95, 220), to(1, 160)))
        break
      case PetState.SAD: // a tiny, reluctant bounce
        ry.set(withSequence(to(-6 * k, 350), to(0, 450)))
        break
      case PetState.DYING: // weak wobble
        rrot.set(withSequence(to(5, 200), to(-5, 300), to(0, 300)))
        break
      case PetState.DEAD_PASSED_OUT: // grumpy ghost puffs up
        rs.set(withSequence(to(1.08, 150, rise), to(1, 400)))
        break
    }
  }

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [
      { translateX: x.get() },
      { translateY: y.get() + ry.get() },
      { rotate: `${rot.get() + rrot.get()}deg` },
      { scaleX: sx.get() * turn.get() * rturn.get() * rs.get() },
      { scaleY: sy.get() * rs.get() },
    ],
  }))

  return (
    <Pressable accessibilityHint="Tap to play with your pet" onPress={onTap}>
      {/* Pivot at the feet so squashes and tilts look grounded */}
      <Animated.View style={[{ transformOrigin: "50% 100%" }, style]}>{children}</Animated.View>
    </Pressable>
  )
}
