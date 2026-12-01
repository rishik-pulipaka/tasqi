import type { Shape } from "../petRigArt"

/**
 * ACCESSORY VISUALS — what each accessory looks like on the pet.
 *
 * This file is display-only: no prices, ownership, or equip rules (that is
 * shop logic in src/models/, Item.ts / User.ts / Shop).
 *
 * FOR THE SHOP:
 *  - To sell an accessory, create it with the SAME id and slot as here:
 *      new Accessory("grad-cap", "Graduation cap", <price>, "head")
 *  - To show what the pet wears, pass the equipped ids to the pet:
 *      <Pet state={state} accessories={["grad-cap", "ucr-shirt"]} />
 *  - Unknown ids are ignored. One accessory per slot (last one wins).
 *
 * Art is drawn in the pet rig's 260x240 space (see petRigArt.ts), so it lines
 * up with the pet and moves with it in every mood.
 */

export const ACCESSORY_SLOTS = ["head", "eyes", "face", "neck", "shirt"] as const
export type AccessorySlot = (typeof ACCESSORY_SLOTS)[number]

/** spin: flips like a propeller · bubble: grows and pops · flutter: sways like cloth */
export type AccessoryMotion = "spin" | "bubble" | "flutter"

export type AccessoryVisual = {
  id: string
  name: string
  slot: AccessorySlot
  art: Shape[]
  /** Optional piece that animates on its own (around `pivot`), drawn behind the body if `behind`. */
  moving?: { art: Shape[]; motion: AccessoryMotion; pivot: [number, number]; behind?: boolean }
}

const INK = "#2b2440"
const GOLD = "#ffd24d"
const GOLD_LINE = "#b8860b"
// Shirt base (everything below a scooped neckline) and its collar line
const SHIRT = "M0 240V172Q70 172 108 177Q130 181 152 177Q190 172 260 172V240Z"
const COLLAR = "M36 173Q74 174 108 178Q130 182 152 178Q186 174 224 173"

export const ACCESSORIES: AccessoryVisual[] = [
  // --- Head -----------------------------------------------------------------
  {
    id: "grad-cap",
    name: "Graduation cap",
    slot: "head",
    art: [
      { kind: "path", d: "M106 58v16q24 8 48 0V58Z", fill: INK },
      { kind: "path", d: "M84 54L130 38L176 54L130 70Z", fill: INK, stroke: "#3d3657", sw: 2 },
      { kind: "path", d: "M130 54L164 60V82", stroke: GOLD, sw: 3 },
      { kind: "circle", cx: 164, cy: 85, r: 4.5, fill: GOLD },
      { kind: "circle", cx: 130, cy: 54, r: 3.5, fill: GOLD },
    ],
  },
  {
    id: "viking-helmet",
    name: "Viking helmet",
    slot: "head",
    art: [
      { kind: "path", d: "M100 62c-14-2-26-14-26-32c8 10 18 15 30 15Z", fill: "#f4ecd8", stroke: "#b9a983", sw: 3 },
      { kind: "path", d: "M160 62c14-2 26-14 26-32c-8 10-18 15-30 15Z", fill: "#f4ecd8", stroke: "#b9a983", sw: 3 },
      { kind: "path", d: "M96 82c0-26 15-40 34-40s34 14 34 40Z", fill: "#9aa3ad", stroke: "#5f6670", sw: 3 },
      { kind: "path", d: "M94 79h72", stroke: "#c98a2b", sw: 8 },
      { kind: "circle", cx: 108, cy: 79, r: 2.2, fill: "#7a5a1c" },
      { kind: "circle", cx: 130, cy: 79, r: 2.2, fill: "#7a5a1c" },
      { kind: "circle", cx: 152, cy: 79, r: 2.2, fill: "#7a5a1c" },
    ],
  },
  {
    // The propeller spins
    id: "propeller-beanie",
    name: "Propeller beanie",
    slot: "head",
    art: [
      { kind: "path", d: "M130 40V28", stroke: INK, sw: 3 },
      { kind: "path", d: "M98 82c0-28 14-42 32-42s32 14 32 42Z", fill: "#e8455f" },
      { kind: "path", d: "M130 40c-7 8-11 24-11 42h22c0-18-4-34-11-42Z", fill: "#ffd24d" },
      { kind: "path", d: "M96 80h68", stroke: "#4fb6f0", sw: 8 },
    ],
    moving: {
      motion: "spin",
      pivot: [130, 28],
      art: [
        { kind: "ellipse", cx: 115, cy: 28, rx: 15, ry: 4, fill: "#4fb6f0" },
        { kind: "ellipse", cx: 145, cy: 28, rx: 15, ry: 4, fill: "#e8455f" },
        { kind: "circle", cx: 130, cy: 28, r: 3.5, fill: INK },
      ],
    },
  },
  {
    id: "headphones",
    name: "Headphones",
    slot: "head",
    art: [
      { kind: "path", d: "M48 124C44 72 84 56 130 56S216 72 212 124", stroke: INK, sw: 7 },
      { kind: "ellipse", cx: 46, cy: 132, rx: 11, ry: 18, fill: "#e8455f", stroke: INK, sw: 3 },
      { kind: "ellipse", cx: 214, cy: 132, rx: 11, ry: 18, fill: "#e8455f", stroke: INK, sw: 3 },
    ],
  },
  {
    id: "wizard-hat",
    name: "Wizard hat",
    slot: "head",
    art: [
      { kind: "path", d: "M100 78C108 52 122 28 152 14C142 32 152 56 160 78Z", fill: "#2c3e8c", stroke: "#1e2a63", sw: 3 },
      { kind: "ellipse", cx: 130, cy: 79, rx: 46, ry: 9, fill: "#2c3e8c", stroke: "#1e2a63", sw: 3 },
      { kind: "path", d: "M127 51L128.9 55.4L133.7 55.8L130 59L131.1 63.7L127 61.2L122.9 63.7L124 59L120.3 55.8L125.1 55.4Z", fill: "#ffd24d" },
      { kind: "path", d: "M143 33.5L144.2 36.4L147.3 36.6L144.9 38.6L145.6 41.6L143 40L140.4 41.6L141.1 38.6L138.7 36.6L141.8 36.4Z", fill: "#ffd24d" },
      { kind: "circle", cx: 117, cy: 70, r: 2, fill: "#ffd24d" },
    ],
  },
  // --- Eyes -----------------------------------------------------------------
  {
    id: "pixel-shades",
    name: "Pixel shades",
    slot: "eyes",
    art: [
      { kind: "path", d: "M70 118h120v8H70Z", fill: "#111111" },
      { kind: "path", d: "M76 120h48v20h-6v10h-6v8h-24v-8h-6v-10h-6Z", fill: "#111111" },
      { kind: "path", d: "M136 120h48v20h-6v10h-6v8h-24v-8h-6v-10h-6Z", fill: "#111111" },
      { kind: "path", d: "M82 128h6v6h-6Z", fill: "#ffffff" },
      { kind: "path", d: "M142 128h6v6h-6Z", fill: "#ffffff" },
    ],
  },
  {
    id: "ski-goggles",
    name: "Ski goggles",
    slot: "eyes",
    art: [
      { kind: "path", d: "M38 138h184", stroke: "#e8455f", sw: 8 },
      { kind: "path", d: "M80 118h100q14 0 14 16v8q0 16-14 16h-30q-8 0-12-8q-8-6-16 0q-4 8-12 8h-30q-14 0-14-16v-8q0-16 14-16Z", fill: "#ffd24d", stroke: "#b8860b", sw: 3 },
      { kind: "path", d: "M84 123h92q9 0 9 11v7q0 12-9 12h-26q-6 0-10-6q-10-6-20 0q-4 6-10 6h-26q-9 0-9-12v-7q0-11 9-11Z", fill: "#4fb6f0" },
      { kind: "path", d: "M90 130h22", stroke: "#ffffff", sw: 3, opacity: 0.7 },
      { kind: "path", d: "M148 130h22", stroke: "#ffffff", sw: 3, opacity: 0.7 },
    ],
  },
  {
    id: "nerd-glasses",
    name: "Nerd glasses",
    slot: "eyes",
    art: [
      { kind: "path", d: "M76 118h48v40h-48Z", stroke: INK, sw: 6 },
      { kind: "path", d: "M136 118h48v40h-48Z", stroke: INK, sw: 6 },
      { kind: "path", d: "M124 134h12", stroke: INK, sw: 6 },
      { kind: "path", d: "M123 128h14v12h-14Z", fill: "#ffffff", stroke: "#d8d2c4", sw: 1.5 },
    ],
  },
  {
    id: "cyber-visor",
    name: "Cyber visor",
    slot: "eyes",
    art: [
      { kind: "path", d: "M68 126q62-12 124 0v22q-62 12-124 0Z", fill: "#22d3ee", opacity: 0.75, stroke: "#0e7490", sw: 3 },
      { kind: "path", d: "M82 133q48-8 96 0", stroke: "#ffffff", sw: 3, opacity: 0.75 },
    ],
  },
  {
    id: "aviators",
    name: "Aviators",
    slot: "eyes",
    art: [
      { kind: "path", d: "M120 118q10-4 20 0", stroke: "#c9a227", sw: 3 },
      { kind: "path", d: "M124 126h12", stroke: "#c9a227", sw: 3 },
      { kind: "path", d: "M76 120h48c0 22-8 36-22 36c-16 0-26-14-26-36Z", fill: "#3a3f4b", opacity: 0.92, stroke: "#c9a227", sw: 3 },
      { kind: "path", d: "M136 120h48c0 22-10 36-26 36c-14 0-22-14-22-36Z", fill: "#3a3f4b", opacity: 0.92, stroke: "#c9a227", sw: 3 },
      { kind: "path", d: "M84 128l10 0", stroke: "#ffffff", sw: 3, opacity: 0.5 },
      { kind: "path", d: "M144 128l10 0", stroke: "#ffffff", sw: 3, opacity: 0.5 },
    ],
  },
  // --- Face -----------------------------------------------------------------
  {
    id: "face-paint",
    name: "Face paint",
    slot: "face",
    art: [
      { kind: "path", d: "M64 160l20-5", stroke: "#e8455f", sw: 5 },
      { kind: "path", d: "M66 170l20-5", stroke: "#ffffff", sw: 5 },
      { kind: "path", d: "M196 160l-20-5", stroke: "#e8455f", sw: 5 },
      { kind: "path", d: "M194 170l-20-5", stroke: "#ffffff", sw: 5 },
    ],
  },
  {
    id: "band-aid",
    name: "Band-aid",
    slot: "face",
    art: [
      { kind: "path", d: "M150 93h32a6.5 6.5 0 0 1 0 13h-32a6.5 6.5 0 0 1 0-13Z", fill: "#f3c79a", stroke: "#c99a6a", sw: 2 },
      { kind: "path", d: "M160 93h12v13h-12Z", fill: "#e7b183" },
      { kind: "circle", cx: 153, cy: 99.5, r: 1.2, fill: "#c99a6a" },
      { kind: "circle", cx: 179, cy: 99.5, r: 1.2, fill: "#c99a6a" },
    ],
  },
  {
    id: "heart-stickers",
    name: "Heart stickers",
    slot: "face",
    art: [
      { kind: "path", d: "M76 176c-8-5-13-10-13-15c0-4 3-7 6.5-7c2.5 0 5 1.5 6.5 4c1.5-2.5 4-4 6.5-4c3.5 0 6.5 3 6.5 7c0 5-5 10-13 15Z", fill: "#f0679a", stroke: "#ffffff", sw: 2.5 },
      { kind: "path", d: "M184 176c-8-5-13-10-13-15c0-4 3-7 6.5-7c2.5 0 5 1.5 6.5 4c1.5-2.5 4-4 6.5-4c3.5 0 6.5 3 6.5 7c0 5-5 10-13 15Z", fill: "#f0679a", stroke: "#ffffff", sw: 2.5 },
    ],
  },
  {
    // Blows a bubble that grows and pops
    id: "bubblegum",
    name: "Bubblegum",
    slot: "face",
    art: [

    ],
    moving: {
      motion: "bubble",
      pivot: [130, 174],
      art: [
        { kind: "circle", cx: 130, cy: 174, r: 16, fill: "#f78fc0", opacity: 0.92, stroke: "#e0559a", sw: 2 },
        { kind: "circle", cx: 124, cy: 168, r: 3.5, fill: "#ffffff", opacity: 0.8 },
      ],
    },
  },
  {
    id: "vampire-fangs",
    name: "Vampire fangs",
    slot: "face",
    art: [
      { kind: "path", d: "M116 165l4 11l4-11Z", fill: "#ffffff", stroke: "#d8d2c4", sw: 1.5 },
      { kind: "path", d: "M136 165l4 11l4-11Z", fill: "#ffffff", stroke: "#d8d2c4", sw: 1.5 },
    ],
  },
  // --- Neck -----------------------------------------------------------------
  {
    id: "gold-chain",
    name: "Gold chain",
    slot: "neck",
    art: [
      { kind: "ellipse", cx: 92, cy: 184, rx: 5, ry: 3.4, rotate: 42.3, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 98.3, cy: 189.7, rx: 5, ry: 3.4, rotate: 41.3, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 104.7, cy: 195, rx: 5, ry: 3.4, rotate: 38.2, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 111, cy: 199.6, rx: 5, ry: 3.4, rotate: 32.7, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 117.3, cy: 203.1, rx: 5, ry: 3.4, rotate: 24.5, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 123.7, cy: 205.3, rx: 5, ry: 3.4, rotate: 13.2, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 130, cy: 206, rx: 5, ry: 3.4, rotate: 0, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 136.3, cy: 205.3, rx: 5, ry: 3.4, rotate: -13.2, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 142.7, cy: 203.1, rx: 5, ry: 3.4, rotate: -24.5, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 149, cy: 199.6, rx: 5, ry: 3.4, rotate: -32.7, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 155.3, cy: 195, rx: 5, ry: 3.4, rotate: -38.2, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 161.7, cy: 189.7, rx: 5, ry: 3.4, rotate: -41.3, stroke: GOLD, sw: 2.5 },
      { kind: "ellipse", cx: 168, cy: 184, rx: 5, ry: 3.4, rotate: -42.3, stroke: GOLD, sw: 2.5 },
      { kind: "circle", cx: 130, cy: 214, r: 7, fill: GOLD, stroke: GOLD_LINE, sw: 2.5 },
    ],
  },
  {
    id: "lanyard",
    name: "Lanyard",
    slot: "neck",
    art: [
      { kind: "path", d: "M94 178L130 206L166 178", stroke: "#e8455f", sw: 5 },
      { kind: "path", d: "M118 204h24v22h-24Z", fill: "#ffffff", stroke: "#9aa3ad", sw: 2 },
      { kind: "path", d: "M122 208h8v8h-8Z", fill: "#c6a3fa" },
      { kind: "path", d: "M133 210h6", stroke: "#9aa3ad", sw: 2 },
      { kind: "path", d: "M133 214h6", stroke: "#9aa3ad", sw: 2 },
      { kind: "path", d: "M122 221h16", stroke: "#9aa3ad", sw: 2 },
    ],
  },
  {
    // The cape hangs behind the body and flutters
    id: "cape",
    name: "Cape",
    slot: "neck",
    art: [
      { kind: "path", d: "M92 182Q130 196 168 182", stroke: GOLD_LINE, sw: 3 },
      { kind: "circle", cx: 92, cy: 182, r: 5, fill: GOLD, stroke: GOLD_LINE, sw: 2 },
      { kind: "circle", cx: 168, cy: 182, r: 5, fill: GOLD, stroke: GOLD_LINE, sw: 2 },
    ],
    moving: {
      motion: "flutter",
      pivot: [130, 112],
      behind: true,
      art: [
        { kind: "path", d: "M64 112C34 150 18 200 12 232Q40 224 70 232Q100 222 130 232Q160 222 190 232Q220 224 248 232C242 200 226 150 196 112Z", fill: "#c7314a", stroke: "#a3253a", sw: 3 },
      ],
    },
  },
  {
    id: "lei",
    name: "Flower lei",
    slot: "neck",
    art: [
      { kind: "circle", cx: 92, cy: 179.8, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 96, cy: 182.7, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 94.5, cy: 187.4, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 89.5, cy: 187.4, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 88, cy: 182.7, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 92, cy: 184, r: 2.2, fill: "#ffd24d" },
      { kind: "circle", cx: 101.5, cy: 188.2, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 105.5, cy: 191.1, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 104, cy: 195.8, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 99, cy: 195.8, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 97.5, cy: 191.1, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 101.5, cy: 192.4, r: 2.2, fill: "#e0559a" },
      { kind: "circle", cx: 111, cy: 195.4, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 115, cy: 198.3, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 113.5, cy: 203, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 108.5, cy: 203, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 107, cy: 198.3, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 111, cy: 199.6, r: 2.2, fill: "#e0559a" },
      { kind: "circle", cx: 120.5, cy: 200.1, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 124.5, cy: 203, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 123, cy: 207.7, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 118, cy: 207.7, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 116.5, cy: 203, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 120.5, cy: 204.3, r: 2.2, fill: "#ffd24d" },
      { kind: "circle", cx: 130, cy: 201.8, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 134, cy: 204.7, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 132.5, cy: 209.4, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 127.5, cy: 209.4, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 126, cy: 204.7, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 130, cy: 206, r: 2.2, fill: "#e0559a" },
      { kind: "circle", cx: 139.5, cy: 200.1, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 143.5, cy: 203, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 142, cy: 207.7, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 137, cy: 207.7, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 135.5, cy: 203, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 139.5, cy: 204.3, r: 2.2, fill: "#e0559a" },
      { kind: "circle", cx: 149, cy: 195.4, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 153, cy: 198.3, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 151.5, cy: 203, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 146.5, cy: 203, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 145, cy: 198.3, r: 3.6, fill: "#f78fc0" },
      { kind: "circle", cx: 149, cy: 199.6, r: 2.2, fill: "#ffd24d" },
      { kind: "circle", cx: 158.5, cy: 188.2, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 162.5, cy: 191.1, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 161, cy: 195.8, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 156, cy: 195.8, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 154.5, cy: 191.1, r: 3.6, fill: "#ffd24d" },
      { kind: "circle", cx: 158.5, cy: 192.4, r: 2.2, fill: "#e0559a" },
      { kind: "circle", cx: 168, cy: 179.8, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 172, cy: 182.7, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 170.5, cy: 187.4, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 165.5, cy: 187.4, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 164, cy: 182.7, r: 3.6, fill: "#ffffff" },
      { kind: "circle", cx: 168, cy: 184, r: 2.2, fill: "#e0559a" },
    ],
  },
  {
    id: "camera",
    name: "Camera",
    slot: "neck",
    art: [
      { kind: "path", d: "M88 178L118 202", stroke: INK, sw: 4 },
      { kind: "path", d: "M172 178L142 202", stroke: INK, sw: 4 },
      { kind: "path", d: "M112 198h36v24h-36Z", fill: "#3a3f4b", stroke: INK, sw: 2.5 },
      { kind: "circle", cx: 130, cy: 210, r: 8, fill: "#9aa3ad", stroke: INK, sw: 3 },
      { kind: "circle", cx: 130, cy: 210, r: 3.5, fill: INK },
      { kind: "path", d: "M138 201h6v4h-6Z", fill: "#ffffff" },
    ],
  },
  // --- Shirt ----------------------------------------------------------------
  // Shirts are trimmed to the pet's body outline, so they can be drawn as big
  // shapes; only the part over the body shows.
  {
    // The one UCR-themed item: UCR blue with gold "UCR" lettering
    id: "ucr-shirt",
    name: "UCR shirt",
    slot: "shirt",
    art: [
      { kind: "path", d: SHIRT, fill: "#1f5bb5" },
      { kind: "path", d: COLLAR, stroke: "#ffc72c", sw: 5 },
      { kind: "path", d: "M104 190v10q0 8 7 8t7-8v-10", stroke: "#ffc72c", sw: 4.5 },
      { kind: "path", d: "M138 193q-3-4-8-4q-8 0-8 10t8 10q5 0 8-4", stroke: "#ffc72c", sw: 4.5 },
      { kind: "path", d: "M143 208v-19h7q7 0 7 6t-7 6h-7M150 201l7 7", stroke: "#ffc72c", sw: 4.5 },
    ],
  },
  {
    id: "hoodie",
    name: "Hoodie",
    slot: "shirt",
    art: [
      { kind: "path", d: SHIRT, fill: "#525b66" },
      { kind: "path", d: COLLAR, stroke: "#3f4650", sw: 9 },
      { kind: "path", d: "M100 200h60l-6 24h-48Z", fill: "#474f59", stroke: "#3f4650", sw: 2.5 },
      { kind: "path", d: "M120 182v14", stroke: "#ffffff", sw: 3 },
      { kind: "path", d: "M140 182v14", stroke: "#ffffff", sw: 3 },
    ],
  },
  {
    id: "tuxedo",
    name: "Tuxedo",
    slot: "shirt",
    art: [
      { kind: "path", d: SHIRT, fill: "#1d1a2b" },
      { kind: "path", d: "M106 176L130 182L154 176L144 240H116Z", fill: "#ffffff" },
      { kind: "path", d: "M106 177L120 214", stroke: "#3d3657", sw: 3 },
      { kind: "path", d: "M154 177L140 214", stroke: "#3d3657", sw: 3 },
      { kind: "circle", cx: 130, cy: 198, r: 2.5, fill: "#1d1a2b" },
      { kind: "circle", cx: 130, cy: 210, r: 2.5, fill: "#1d1a2b" },
    ],
  },
  {
    id: "hero-suit",
    name: "Hero suit",
    slot: "shirt",
    art: [
      { kind: "path", d: SHIRT, fill: "#4361ee" },
      { kind: "path", d: COLLAR, stroke: "#2f47b8", sw: 4 },
      { kind: "circle", cx: 130, cy: 202, r: 14, fill: "#ffffff", stroke: "#2f47b8", sw: 2.5 },
      { kind: "path", d: "M134 189l-12 14h8l-4 13l12-15h-8Z", fill: "#e8455f" },
    ],
  },
  {
    // Number 7
    id: "jersey",
    name: "Sports jersey",
    slot: "shirt",
    art: [
      { kind: "path", d: SHIRT, fill: "#e8455f" },
      { kind: "path", d: COLLAR, stroke: "#ffffff", sw: 5 },
      { kind: "path", d: "M56 176V240", stroke: "#ffffff", sw: 6 },
      { kind: "path", d: "M204 176V240", stroke: "#ffffff", sw: 6 },
      { kind: "path", d: "M118 190h22l-12 24", stroke: "#ffffff", sw: 6 },
    ],
  },
  {
    id: "lab-coat",
    name: "Lab coat",
    slot: "shirt",
    art: [
      { kind: "path", d: "M0 240V172Q70 172 108 177L124 240Z", fill: "#fbf7ee" },
      { kind: "path", d: "M260 240V172Q190 172 152 177L136 240Z", fill: "#fbf7ee" },
      { kind: "path", d: "M108 177L118 202", stroke: "#d8d2c4", sw: 3 },
      { kind: "path", d: "M152 177L142 202", stroke: "#d8d2c4", sw: 3 },
      { kind: "path", d: "M64 200h24v14h-24Z", stroke: "#d8d2c4", sw: 2.5 },
      { kind: "path", d: "M80 194v10", stroke: "#4fb6f0", sw: 3 },
      { kind: "circle", cx: 150, cy: 210, r: 2.5, fill: "#c9bfa8" },
    ],
  },
]

const BY_ID = new Map(ACCESSORIES.map((a) => [a.id, a]))

/** Visuals for the given ids: unknown ids dropped, one per slot (last wins). */
export function resolveAccessories(ids: readonly string[] = []): AccessoryVisual[] {
  const bySlot = new Map<AccessorySlot, AccessoryVisual>()
  for (const id of ids) {
    const visual = BY_ID.get(id)
    if (visual) bySlot.set(visual.slot, visual)
  }
  // Draw back to front: shirt, neck, face, eyes, head
  return (["shirt", "neck", "face", "eyes", "head"] as const).flatMap((slot) => bySlot.get(slot) ?? [])
}
