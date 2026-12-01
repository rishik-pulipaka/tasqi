import type { Shape } from "../petRigArt"

/** A box in the pet rig's 260x240 art space. */
export type Box = { x: number; y: number; w: number; h: number }

/**
 * Roughly where a set of shapes sits, so a preview can zoom in on it.
 * Curves are measured by their control points, so the box may be a little
 * larger than the drawing, never smaller.
 */
export function shapesBounds(shapes: readonly Shape[]): Box | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const add = (x: number, y: number, pad: number) => {
    minX = Math.min(minX, x - pad)
    minY = Math.min(minY, y - pad)
    maxX = Math.max(maxX, x + pad)
    maxY = Math.max(maxY, y + pad)
  }
  for (const s of shapes) {
    const line = (s.sw ?? 0) / 2
    if (s.kind === "circle") add(s.cx, s.cy, s.r + line)
    else if (s.kind === "ellipse") add(s.cx, s.cy, Math.max(s.rx, s.ry) + line)
    else for (const [x, y, pad] of pathPoints(s.d)) add(x, y, pad + line)
  }
  if (minX === Infinity) return null
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/** The part of `a` that is also inside `b`. */
export function intersect(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

const TOKEN = /[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g

// Every end and control point of an SVG path, as [x, y, padding]
function pathPoints(d: string): [number, number, number][] {
  const tokens = d.match(TOKEN) ?? []
  const points: [number, number, number][] = []
  let i = 0
  let cmd = ""
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  const num = () => parseFloat(tokens[i++])

  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++]
    if (!cmd) break
    const rel = cmd === cmd.toLowerCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    // Reads `pairs` x,y pairs; the last one is where the pen ends up
    const pairs = (count: number) => {
      for (let n = 0; n < count; n++) {
        const px = ox + num()
        const py = oy + num()
        points.push([px, py, 0])
        if (n === count - 1) {
          x = px
          y = py
        }
      }
    }
    switch (cmd.toUpperCase()) {
      case "Z":
        x = startX
        y = startY
        cmd = ""
        break
      case "M":
        pairs(1)
        startX = x
        startY = y
        cmd = rel ? "l" : "L" // extra pairs after a move are lines
        break
      case "L":
      case "T":
        pairs(1)
        break
      case "H":
        x = ox + num()
        points.push([x, y, 0])
        break
      case "V":
        y = oy + num()
        points.push([x, y, 0])
        break
      case "S":
      case "Q":
        pairs(2)
        break
      case "C":
        pairs(3)
        break
      case "A": {
        const r = Math.max(num(), num())
        i += 3 // rotation and the two flags
        x = ox + num()
        y = oy + num()
        points.push([x, y, r])
        break
      }
      default:
        return points
    }
  }
  return points
}
