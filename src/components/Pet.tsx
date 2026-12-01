import { Image } from "expo-image"
import { useEffect, type ReactNode } from "react"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated"
import Svg, { Circle, Path } from "react-native-svg"
import { PetState } from "../models"
import { colors } from "../theme"
import PetMotion from "./PetMotion"
import PetRig from "./PetRig"

// true: the layered vector pet whose ears/arms/eyes move on their own (PetRig.tsx)
// false: the original drawn PNGs below, animated as a whole
const USE_RIG = true

// One image per pet state (assets/images/pet/). Swap the files to change the art.
const PET_IMAGES: Record<PetState, number> = {
  [PetState.HYPED]: require("../../assets/images/pet/hyped.png"),
  [PetState.REGULAR]: require("../../assets/images/pet/regular.png"),
  [PetState.SAD]: require("../../assets/images/pet/sad.png"),
  [PetState.DYING]: require("../../assets/images/pet/dying.png"),
  [PetState.DEAD_PASSED_OUT]: require("../../assets/images/pet/dead.png"),
}

// A slow up-and-down "breathing" loop so the pet feels alive.
// Stays still when passed out, or when the OS asks for reduced motion.
function Breathing({ still, lift, children }: { still: boolean; lift: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion()
  const y = useSharedValue(0)

  useEffect(() => {
    if (still || reduceMotion) {
      y.set(withTiming(0, { duration: 300 }))
      return
    }
    y.set(withRepeat(withTiming(-lift, { duration: 1800, easing: Easing.inOut(Easing.sin) }), -1, true))
    return () => cancelAnimation(y)
  }, [still, reduceMotion, lift, y])

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  return <Animated.View style={style}>{children}</Animated.View>
}

// Without `state` this draws the original SVG pet (used on Tasks, Shop and Login)
export default function Pet({
  small = false,
  state,
  accessories,
}: {
  small?: boolean
  state?: PetState
  /** Accessory ids to wear (see accessories/catalog.ts). Needs `state`. */
  accessories?: readonly string[]
}) {
  const width = small ? 115 : 236
  const height = small ? 105 : 218
  const lift = small ? 3 : 5

  if (state) {
    return (
      <PetMotion small={small} state={state}>
        {USE_RIG ? (
          <PetRig accessories={accessories} height={height} state={state} width={width} />
        ) : (
          <Image
            accessibilityLabel={`Tasqi, your digital pet (${state.toLowerCase()})`}
            contentFit="contain"
            source={PET_IMAGES[state]}
            style={{ width, height }}
            // Cross-fade when the mood changes instead of snapping
            transition={300}
          />
        )}
      </PetMotion>
    )
  }

  return (
    <Breathing lift={lift} still={false}>
      <Svg
        accessibilityLabel="Tasqi, your digital pet"
        height={height}
        style={{ overflow: "visible" }}
        viewBox="0 0 260 240"
        width={width}
      >
        <Path
          d="M59 205c28-15 118-17 148 0 15 9 7 22-18 27-39 8-106 4-128-6-13-6-14-14-2-21Z"
          fill="rgba(39,36,61,0.11)"
        />
        <Path
          d="M77 78C53 67 44 43 56 25c4-6 10-4 12 3l10 27 16-19c5-6 11-3 11 5 0 17-10 31-28 37Z"
          fill="#9189e4"
          stroke={colors.ink}
          strokeLinejoin="round"
          strokeWidth={5}
        />
        <Path
          d="M184 78c24-11 33-35 21-53-4-6-10-4-12 3l-10 27-16-19c-5-6-11-3-11 5 0 17 10 31 28 37Z"
          fill="#9189e4"
          stroke={colors.ink}
          strokeLinejoin="round"
          strokeWidth={5}
        />
        <Path
          d="M130 53c51 0 85 37 85 88 0 53-28 79-85 79s-85-26-85-79c0-51 34-88 85-88Z"
          fill="#9189e4"
          stroke={colors.ink}
          strokeLinejoin="round"
          strokeWidth={5}
        />
        <Path d="M79 157c20 29 83 38 108 0 1 39-21 57-57 57-35 0-53-18-51-57Z" fill="#aca5ef" />
        <Circle cx={96} cy={126} fill={colors.ink} r={7} />
        <Circle cx={164} cy={126} fill={colors.ink} r={7} />
        <Path
          d="M119 143c7 6 15 6 22 0"
          fill="none"
          stroke={colors.ink}
          strokeLinecap="round"
          strokeWidth={5}
        />
        <Circle cx={78} cy={145} fill="#ef8b91" opacity={0.75} r={10} />
        <Circle cx={182} cy={145} fill="#ef8b91" opacity={0.75} r={10} />
      </Svg>
    </Breathing>
  )
}
