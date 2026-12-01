import { useId, useMemo } from "react"
import Svg, { ClipPath, Defs, G, Path } from "react-native-svg"
import { PetState } from "../../models"
import { silhouette } from "../petRigArt"
import { renderShape } from "../PetRig"
import { intersect, shapesBounds } from "./bounds"
import { ACCESSORIES } from "./catalog"

// Small items (a band-aid) are shown at least this big, in art units, so
// they don't get blown up to fill the card.
const MIN_SIZE = 70
const PAD = 6

/**
 * One accessory drawn on its own, without the pet, zoomed to fit (for shop
 * cards). Moving pieces (cape, bubble, propeller) are shown standing still.
 */
export default function AccessoryPreview({ id, width, height }: { id: string; width: number; height: number }) {
  const clipId = `preview-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const accessory = ACCESSORIES.find((a) => a.id === id)

  const viewBox = useMemo(() => {
    if (!accessory) return null
    const all = [...accessory.art, ...(accessory.moving?.art ?? [])]
    let box = shapesBounds(all)
    if (!box) return null
    // Shirts are trimmed to the pet's body, like on the pet itself
    if (accessory.slot === "shirt") {
      const body = shapesBounds([{ kind: "path", d: silhouette(PetState.REGULAR).d }])
      if (body) box = intersect(box, body)
    }
    const w = Math.max(box.w, MIN_SIZE) + PAD * 2
    const h = Math.max(box.h, MIN_SIZE) + PAD * 2
    const cx = box.x + box.w / 2
    const cy = box.y + box.h / 2
    return `${cx - w / 2} ${cy - h / 2} ${w} ${h}`
  }, [accessory])

  if (!accessory || !viewBox) return null
  const { art, moving, slot } = accessory

  return (
    <Svg height={height} viewBox={viewBox} width={width}>
      {moving?.behind ? <G>{moving.art.map(renderShape)}</G> : null}
      {slot === "shirt" ? (
        <>
          <Defs>
            <ClipPath id={clipId}>
              <Path d={silhouette(PetState.REGULAR).d} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clipId})`}>{art.map(renderShape)}</G>
        </>
      ) : (
        <G>{art.map(renderShape)}</G>
      )}
      {moving && !moving.behind ? <G>{moving.art.map(renderShape)}</G> : null}
    </Svg>
  )
}
