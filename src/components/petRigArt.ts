import type { PetState } from "../models"

/**
 * Vector art for the layered pet rig (see PetRig.tsx).
 *
 * The pet is split into parts that animate on their own. Every part is drawn
 * in the same 260x240 coordinate space, so parts line up when stacked, and
 * each has a pivot point it rotates/scales around (shoulder, ear base...).
 *
 * This file is plain data (no React) so it is easy to tweak shapes and colors,
 * and so future accessories can use the same coordinate space and anchors.
 */

export const VIEW = { w: 260, h: 240 }

export type Shape =
  | { kind: "path"; d: string; fill?: string; stroke?: string; sw?: number; opacity?: number }
  | { kind: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number; opacity?: number }
  | {
      kind: "ellipse"
      cx: number
      cy: number
      rx: number
      ry: number
      rotate?: number
      fill?: string
      stroke?: string
      sw?: number
      opacity?: number
    }

export type PartName = "earL" | "earR" | "body" | "armL" | "armR" | "face" | "eyes" | "mouth" | "tear"

/** Back-to-front drawing order. */
export const PART_ORDER: PartName[] = ["earL", "earR", "body", "armL", "armR", "face", "eyes", "mouth", "tear"]

/** The point each part rotates / scales around. */
export const PIVOTS: Record<PartName, [number, number]> = {
  earL: [85, 94],
  earR: [175, 94],
  body: [130, 222],
  armL: [46, 150],
  armR: [214, 150],
  face: [130, 130],
  eyes: [130, 140],
  mouth: [130, 168],
  tear: [96, 160],
}

/** Where accessories go, per mood (for hats, mustaches, glasses later). */
export const ANCHORS = {
  headTop: [130, 70] as [number, number],
  eyes: [130, 140] as [number, number],
  mouth: [130, 168] as [number, number],
}

// --- Palette -----------------------------------------------------------------
const INK = "#2b2440"
const PURPLE = "#7150c8"
const PURPLE_LINE = "#4b3292"
const PURPLE_INNER = "#9e86e6"
const BELLY = "#c6a3fa"
const LILAC_LINE = "#cbb2fb"
const CHEEK = "#f07fb9"
const TEAR = "#6fcdf5"
const GHOST = "#cbcbc7"
const GHOST_LINE = "#5e5e5a"
const GHOST_DARK = "#a6a59f"

// --- Shared shapes ----------------------------------------------------------
const EAR = "M72 100C56 74 54 44 66 30c7-8 17-6 20 3c6 20 9 42 10 62Z"
const EAR_INNER = "M76 86C68 68 67 50 72 42c3-4 7-3 9 2c4 14 5 28 4 40Z"
// Mirror images of the above around x = 130
const EAR_R = "M188 100C204 74 206 44 194 30c-7-8-17-6-20 3c-6 20-9 42-10 62Z"
const EAR_INNER_R = "M184 86C192 68 193 50 188 42c-3-4-7-3-9 2c-4 14-5 28-4 40Z"

const earShapes = (d: string, inner: string, fill: string, line: string, innerFill?: string): Shape[] => [
  { kind: "path", d, fill, stroke: line, sw: 4 },
  ...(innerFill ? [{ kind: "path" as const, d: inner, fill: innerFill }] : []),
]

const arm = (cx: number, rotate: number, fill: string, line: string): Shape[] => [
  { kind: "ellipse", cx, cy: 170, rx: 11, ry: 21, rotate, fill, stroke: line, sw: 4 },
]

const BLOB = "M130 66c60 0 94 36 94 84c0 48-36 72-94 72s-94-24-94-72c0-48 34-84 94-84Z"
const BELLY_D = "M84 219c4-28 22-44 46-44s42 16 46 44c-14 2-30 3-46 3s-32-1-46-3Z"
const GHOST_D = `M130 64c52 0 88 36 88 84v62${"q-11 12-22 0".repeat(8)}V148c0-48 36-84 88-84Z`

const cheeks = (opacity: number): Shape[] => [
  { kind: "ellipse", cx: 76, cy: 166, rx: 12, ry: 9, fill: CHEEK, opacity },
  { kind: "ellipse", cx: 184, cy: 166, rx: 12, ry: 9, fill: CHEEK, opacity },
]

const purpleBody = (cheekOpacity: number): Shape[] => [
  { kind: "path", d: BLOB, fill: PURPLE, stroke: PURPLE_LINE, sw: 4 },
  { kind: "path", d: BELLY_D, fill: BELLY },
  ...(cheekOpacity ? cheeks(cheekOpacity) : []),
  // Outline again on top so the belly doesn't cover it
  { kind: "path", d: BLOB, stroke: PURPLE_LINE, sw: 4 },
]

const stroke = (d: string, color: string, sw = 5): Shape => ({ kind: "path", d, stroke: color, sw })

// --- Per-mood art -----------------------------------------------------------
type Art = Record<PartName, Shape[]>

const purpleLimbs = {
  earL: earShapes(EAR, EAR_INNER, PURPLE, PURPLE_LINE, PURPLE_INNER),
  earR: earShapes(EAR_R, EAR_INNER_R, PURPLE, PURPLE_LINE, PURPLE_INNER),
  armL: arm(36, 20, PURPLE, PURPLE_LINE),
  armR: arm(224, -20, PURPLE, PURPLE_LINE),
}

const ART: Record<`${PetState}`, Art> = {
  HYPED: {
    ...purpleLimbs,
    body: purpleBody(0.9),
    face: [],
    eyes: [
      { kind: "circle", cx: 100, cy: 138, r: 18, fill: "#fff" },
      { kind: "circle", cx: 160, cy: 138, r: 18, fill: "#fff" },
      { kind: "circle", cx: 101, cy: 140, r: 13, fill: INK },
      { kind: "circle", cx: 159, cy: 140, r: 13, fill: INK },
      { kind: "circle", cx: 97, cy: 134, r: 4.5, fill: "#fff" },
      { kind: "circle", cx: 155, cy: 134, r: 4.5, fill: "#fff" },
      { kind: "circle", cx: 104, cy: 136, r: 2.5, fill: "#fff" },
      { kind: "circle", cx: 162, cy: 136, r: 2.5, fill: "#fff" },
    ],
    mouth: [
      { kind: "path", d: "M113 164q17 4 34 0q-3 22-17 22t-17-22Z", fill: INK },
      { kind: "ellipse", cx: 130, cy: 179, rx: 8, ry: 5, fill: CHEEK },
    ],
    tear: [],
  },
  REGULAR: {
    ...purpleLimbs,
    body: purpleBody(0.85),
    face: [],
    eyes: [
      { kind: "circle", cx: 100, cy: 140, r: 10, fill: INK },
      { kind: "circle", cx: 160, cy: 140, r: 10, fill: INK },
      { kind: "circle", cx: 103, cy: 136, r: 3.5, fill: "#fff" },
      { kind: "circle", cx: 163, cy: 136, r: 3.5, fill: "#fff" },
    ],
    mouth: [stroke("M116 164q14 12 28 0", INK)],
    tear: [],
  },
  SAD: {
    ...purpleLimbs,
    body: purpleBody(0.35),
    face: [stroke("M86 124L108 117", INK, 4.5), stroke("M174 124L152 117", INK, 4.5)],
    eyes: [
      { kind: "circle", cx: 100, cy: 146, r: 8, fill: INK },
      { kind: "circle", cx: 160, cy: 146, r: 8, fill: INK },
      { kind: "circle", cx: 102, cy: 143, r: 2.5, fill: "#fff" },
      { kind: "circle", cx: 162, cy: 143, r: 2.5, fill: "#fff" },
    ],
    mouth: [stroke("M116 174q14-12 28 0", INK)],
    tear: [],
  },
  DYING: {
    ...purpleLimbs,
    body: purpleBody(0),
    face: [],
    eyes: [stroke("M88 138q12 12 24 0", LILAC_LINE, 6), stroke("M148 138q12 12 24 0", LILAC_LINE, 6)],
    mouth: [stroke("M112 166q9-8 18 0t18 0", LILAC_LINE, 6)],
    tear: [{ kind: "path", d: "M96 152c-5 8-7 12-7 15a7 7 0 0 0 14 0c0-3-2-7-7-15Z", fill: TEAR }],
  },
  DEAD_PASSED_OUT: {
    earL: earShapes(EAR, EAR_INNER, GHOST, GHOST_LINE),
    earR: earShapes(EAR_R, EAR_INNER_R, GHOST, GHOST_LINE),
    armL: [],
    armR: [],
    body: [{ kind: "path", d: GHOST_D, fill: GHOST, stroke: GHOST_LINE, sw: 5 }],
    face: [stroke("M84 118L110 127", GHOST_LINE, 5), stroke("M176 118L150 127", GHOST_LINE, 5)],
    eyes: [
      { kind: "circle", cx: 100, cy: 144, r: 13, fill: GHOST_DARK, stroke: GHOST_LINE, sw: 4 },
      { kind: "circle", cx: 160, cy: 144, r: 13, fill: GHOST_DARK, stroke: GHOST_LINE, sw: 4 },
    ],
    mouth: [stroke("M110 180q10-9 20 0t20 0", GHOST_LINE, 5)],
    tear: [],
  },
}

export const rigArt = (state: PetState): Art => ART[state]

/** The body's outline per mood. Shirts are trimmed to it, then re-outlined. */
export type Silhouette = { d: string; line: string; sw: number }

const SILHOUETTES: Record<`${PetState}`, Silhouette> = {
  HYPED: { d: BLOB, line: PURPLE_LINE, sw: 4 },
  REGULAR: { d: BLOB, line: PURPLE_LINE, sw: 4 },
  SAD: { d: BLOB, line: PURPLE_LINE, sw: 4 },
  DYING: { d: BLOB, line: PURPLE_LINE, sw: 4 },
  DEAD_PASSED_OUT: { d: GHOST_D, line: GHOST_LINE, sw: 5 },
}

export const silhouette = (state: PetState): Silhouette => SILHOUETTES[state]

/** Resting angle (degrees) of each limb per mood; animations move around these. */
export type Pose = { earL: number; earR: number; armL: number; armR: number }

const POSES: Record<`${PetState}`, Pose> = {
  HYPED: { earL: 0, earR: 0, armL: 0, armR: 0 },
  REGULAR: { earL: 0, earR: 0, armL: 0, armR: 0 },
  SAD: { earL: -78, earR: 78, armL: -8, armR: 8 },
  DYING: { earL: -100, earR: 100, armL: -14, armR: 14 },
  DEAD_PASSED_OUT: { earL: 0, earR: 0, armL: 0, armR: 0 },
}

export const restPose = (state: PetState): Pose => POSES[state]
