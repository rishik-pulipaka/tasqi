import { Easing, FadeIn, FadeOut, LinearTransition } from "react-native-reanimated"

// Shared timings so every animation in the app feels like the same family.
// Keep these short and soft: the goal is polish, not spectacle.
// One-shot animations already respect the OS "Reduce Motion" setting
// (Reanimated's default); looping ones check useReducedMotion() themselves.

export const DURATION = { fast: 160, base: 220, slow: 420 }

export const EASE_OUT = Easing.out(Easing.cubic)

/** Gentle spring for press feedback and small pops. */
export const SOFT_SPRING = { damping: 15, stiffness: 260, mass: 0.6 }

/** Items appearing / disappearing in a list. */
export const listEnter = FadeIn.duration(DURATION.base)
export const listExit = FadeOut.duration(DURATION.fast)

/** Siblings sliding into place when something above them changes size. */
export const listLayout = LinearTransition.duration(DURATION.base).easing(EASE_OUT)
