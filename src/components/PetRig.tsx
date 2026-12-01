import { Fragment, useEffect, useId, type ReactNode } from "react"
import { StyleSheet, View } from "react-native"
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
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path } from "react-native-svg"
import { PetState } from "../models"
import { resolveAccessories, type AccessoryMotion } from "./accessories/catalog"
import { PART_ORDER, PIVOTS, restPose, rigArt, silhouette, VIEW, type PartName, type Shape } from "./petRigArt"

/**
 * The pet drawn as separate layers (ears, arms, eyes, mouth...) so each part
 * can move on its own. Whole-body movement (hops, tilts, the dance) comes
 * from PetMotion, which wraps this. Art and resting poses live in petRigArt.ts.
 *
 *  HYPED    ears wiggle and arms wave to the dance beat, mouth chatters, blinks
 *  REGULAR  ears twitch now and then, arms sway gently, blinks
 *  SAD      ears droop and sway slowly, slow heavy blinks
 *  DYING    ears hang limp, a tear keeps rolling down
 *  GHOST    ears twitch grumpily, suspicious squint
 */

const smooth = Easing.inOut(Easing.sin)
const to = (value: number, duration: number, easing = smooth) => withTiming(value, { duration, easing })
const loop = (...steps: number[]) => withRepeat(withSequence(...steps), -1, false)

const B = 360 // dance beat, same as PetMotion's HYPED loop

export function renderShape(s: Shape, i: number) {
  const paint = {
    fill: s.fill ?? "none",
    stroke: s.stroke,
    strokeWidth: s.sw,
    opacity: s.opacity,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  }
  if (s.kind === "path") return <Path d={s.d} key={i} {...paint} />
  if (s.kind === "circle") return <Circle cx={s.cx} cy={s.cy} key={i} r={s.r} {...paint} />
  return (
    <Ellipse
      cx={s.cx}
      cy={s.cy}
      key={i}
      rx={s.rx}
      ry={s.ry}
      transform={s.rotate ? `rotate(${s.rotate} ${s.cx} ${s.cy})` : undefined}
      {...paint}
    />
  )
}

/** One part, full-size, rotating/scaling around its pivot (or a custom one). */
function Layer({
  part,
  pivot,
  style,
  children,
}: {
  part: PartName
  pivot?: [number, number]
  style?: object
  children: ReactNode
}) {
  const [px, py] = pivot ?? PIVOTS[part]
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transformOrigin: `${(px / VIEW.w) * 100}% ${(py / VIEW.h) * 100}%` }, style]}
    >
      <Svg height="100%" style={{ overflow: "visible" }} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} width="100%">
        {children}
      </Svg>
    </Animated.View>
  )
}

/**
 * The moving piece of an accessory: a spinning propeller, a bubblegum bubble
 * that grows and pops, a cape that flutters. Holds still with Reduce Motion.
 */
function MovingAccessory({
  motion,
  pivot,
  children,
}: {
  motion: AccessoryMotion
  pivot: [number, number]
  children: ReactNode
}) {
  const reduceMotion = useReducedMotion()
  const sx = useSharedValue(1)
  const scale = useSharedValue(1)
  const rot = useSharedValue(0)
  const opacity = useSharedValue(1)

  useEffect(() => {
    const all = [sx, scale, rot, opacity]
    if (reduceMotion) return
    if (motion === "spin") {
      // Blades seen from the side: squash through zero and flip, fast
      sx.set(loop(to(-1, 180, Easing.linear), to(1, 180, Easing.linear)))
    } else if (motion === "bubble") {
      // Grow, hold, pop, pause, start small again
      scale.set(0.2)
      scale.set(loop(to(1, 1600, Easing.out(Easing.quad)), to(1, 300), to(1.3, 120), to(1.3, 600), to(0.2, 1)))
      opacity.set(loop(to(1, 1600), to(1, 300), to(0, 120), to(0, 600), to(1, 1)))
    } else {
      // Flutter: a gentle sway and ripple
      rot.set(loop(to(2.5, 700), to(-2.5, 700)))
      sx.set(loop(to(1.04, 500), to(1, 500)))
    }
    return () => {
      all.forEach((v) => cancelAnimation(v))
      sx.set(1)
      scale.set(1)
      rot.set(0)
      opacity.set(1)
    }
  }, [motion, reduceMotion, sx, scale, rot, opacity])

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ rotate: `${rot.get()}deg` }, { scaleX: sx.get() * scale.get() }, { scaleY: scale.get() }],
  }))

  return (
    <Layer part="face" pivot={pivot} style={style}>
      {children}
    </Layer>
  )
}

type Parts = {
  earL: SharedValue<number>
  earR: SharedValue<number>
  armL: SharedValue<number>
  armR: SharedValue<number>
  blink: SharedValue<number>
  mouth: SharedValue<number>
  tearY: SharedValue<number>
  tearO: SharedValue<number>
}

function startParts(state: PetState, p: Parts) {
  const pose = restPose(state)
  // Every part first eases into the new mood's pose (e.g. ears droop), then loops
  const into = (v: SharedValue<number>, target: number, ...steps: number[]) =>
    v.set(steps.length ? withSequence(to(target, 350), loop(...steps)) : to(target, 350))

  switch (state) {
    case PetState.HYPED:
      into(p.earL, 0, to(-12, B / 2), to(6, B / 2))
      into(p.earR, 0, to(12, B / 2), to(-6, B / 2))
      into(p.armL, 0, to(100, B), to(10, B))
      into(p.armR, 0, to(-10, B), to(-100, B))
      into(p.mouth, 1, to(1.12, B / 2), to(1, B / 2))
      into(p.blink, 1, to(1, 2600), to(0.1, 70), to(1, 90))
      break
    case PetState.REGULAR:
      into(p.earL, 0, to(0, 2500), to(-10, 120), to(0, 200), to(0, 1800))
      into(p.earR, 0, to(0, 4000), to(10, 120), to(0, 200), to(0, 300))
      into(p.armL, 0, to(6, 1500), to(0, 1500))
      into(p.armR, 0, to(-6, 1500), to(0, 1500))
      into(p.mouth, 1)
      into(p.blink, 1, to(1, 3500), to(0.1, 80), to(1, 100))
      break
    case PetState.SAD:
      into(p.earL, pose.earL, to(pose.earL - 6, 2600), to(pose.earL, 2600))
      into(p.earR, pose.earR, to(pose.earR + 6, 2600), to(pose.earR, 2600))
      into(p.armL, pose.armL)
      into(p.armR, pose.armR)
      into(p.mouth, 1)
      into(p.blink, 1, to(1, 4500), to(0.1, 140), to(1, 220))
      break
    case PetState.DYING:
      into(p.earL, pose.earL, to(pose.earL - 4, 1800), to(pose.earL, 1800))
      into(p.earR, pose.earR, to(pose.earR + 4, 1800), to(pose.earR, 1800))
      into(p.armL, pose.armL)
      into(p.armR, pose.armR)
      into(p.mouth, 1)
      into(p.blink, 1)
      // A tear wells up, rolls down and fades, over and over
      p.tearY.set(loop(to(0, 1), to(0, 500), to(24, 1000, Easing.in(Easing.quad)), to(24, 700)))
      p.tearO.set(loop(to(0, 1), to(1, 500), to(0, 1000), to(0, 700)))
      break
    case PetState.DEAD_PASSED_OUT:
      into(p.earL, 0, to(0, 3000), to(-10, 90), to(0, 160))
      into(p.earR, 0, to(0, 3000), to(10, 90), to(0, 160))
      into(p.armL, 0)
      into(p.armR, 0)
      into(p.mouth, 1)
      // Suspicious squint instead of a blink
      into(p.blink, 1, to(1, 3200), to(0.55, 200), to(0.55, 600), to(1, 200))
      break
  }
}

export default function PetRig({
  state,
  width,
  height,
  accessories,
}: {
  state: PetState
  width: number
  height: number
  /** Accessory ids to draw (see accessories/catalog.ts). Display only. */
  accessories?: readonly string[]
}) {
  const reduceMotion = useReducedMotion()
  const pose = restPose(state)

  const earL = useSharedValue(pose.earL)
  const earR = useSharedValue(pose.earR)
  const armL = useSharedValue(pose.armL)
  const armR = useSharedValue(pose.armR)
  const blink = useSharedValue(1)
  const mouth = useSharedValue(1)
  const tearY = useSharedValue(0)
  const tearO = useSharedValue(state === PetState.DYING ? 1 : 0)

  useEffect(() => {
    const p = { earL, earR, armL, armR, blink, mouth, tearY, tearO }
    const all = Object.values(p)
    all.forEach((v) => cancelAnimation(v))
    tearY.set(0)
    tearO.set(state === PetState.DYING ? 1 : 0)

    if (reduceMotion) {
      // Hold the mood's pose without looping
      const rest = restPose(state)
      earL.set(rest.earL)
      earR.set(rest.earR)
      armL.set(rest.armL)
      armR.set(rest.armR)
      blink.set(1)
      mouth.set(1)
    } else {
      startParts(state, p)
    }
    return () => all.forEach((v) => cancelAnimation(v))
  }, [state, reduceMotion, earL, earR, armL, armR, blink, mouth, tearY, tearO])

  const styles: Partial<Record<PartName, object>> = {
    earL: useAnimatedStyle(() => ({ transform: [{ rotate: `${earL.get()}deg` }] })),
    earR: useAnimatedStyle(() => ({ transform: [{ rotate: `${earR.get()}deg` }] })),
    armL: useAnimatedStyle(() => ({ transform: [{ rotate: `${armL.get()}deg` }] })),
    armR: useAnimatedStyle(() => ({ transform: [{ rotate: `${armR.get()}deg` }] })),
    eyes: useAnimatedStyle(() => ({ transform: [{ scaleY: blink.get() }] })),
    mouth: useAnimatedStyle(() => ({ transform: [{ scaleY: mouth.get() }] })),
    // tearY is in art units; convert to on-screen pixels
    tear: useAnimatedStyle(() => ({ opacity: tearO.get(), transform: [{ translateY: tearY.get() * (width / VIEW.w) }] })),
  }

  const art = rigArt(state)
  const worn = resolveAccessories(accessories)
  const shirt = worn.find((a) => a.slot === "shirt")
  const extras = worn.filter((a) => a.slot !== "shirt")
  const behind = worn.filter((a) => a.moving?.behind)
  const body = silhouette(state)
  // Unique per pet so two pets on screen (web) don't share a clip id
  const clipId = `pet-body-${useId().replace(/[^a-zA-Z0-9]/g, "")}`

  return (
    <View
      accessibilityLabel={`Tasqi, your digital pet (${state.toLowerCase()})`}
      accessible
      style={{ width, height }}
    >
      {/* Accessory pieces that hang behind the whole body (e.g. a cape) */}
      {behind.map((a) =>
        a.moving ? (
          <MovingAccessory key={a.id} motion={a.moving.motion} pivot={a.moving.pivot}>
            {a.moving.art.map(renderShape)}
          </MovingAccessory>
        ) : null
      )}
      {PART_ORDER.map((part) => (
        <Fragment key={part}>
          {art[part].length ? (
            <Layer part={part} style={styles[part]}>
              {art[part].map(renderShape)}
            </Layer>
          ) : null}
          {/* The shirt is trimmed to the body's outline and sits behind the arms and face */}
          {part === "body" && shirt ? (
            <Layer part="body">
              <Defs>
                <ClipPath id={clipId}>
                  <Path d={body.d} />
                </ClipPath>
              </Defs>
              <G clipPath={`url(#${clipId})`}>{shirt.art.map(renderShape)}</G>
              <Path d={body.d} fill="none" stroke={body.line} strokeWidth={body.sw} strokeLinejoin="round" />
            </Layer>
          ) : null}
          {/* Other accessories sit just above the face and move with the whole pet */}
          {part === "mouth" && extras.length ? (
            <Layer part="face">
              {extras.map((a) => (
                <G key={a.id}>{a.art.map(renderShape)}</G>
              ))}
            </Layer>
          ) : null}
          {part === "mouth"
            ? extras.map((a) =>
                a.moving && !a.moving.behind ? (
                  <MovingAccessory key={a.id} motion={a.moving.motion} pivot={a.moving.pivot}>
                    {a.moving.art.map(renderShape)}
                  </MovingAccessory>
                ) : null
              )
            : null}
        </Fragment>
      ))}
    </View>
  )
}
