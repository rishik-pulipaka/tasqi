import { intersect, shapesBounds } from "../../src/components/accessories/bounds";
import { ACCESSORIES } from "../../src/components/accessories/catalog";

describe("shapesBounds", () => {
  it("measures circles and ellipses, including their stroke", () => {
    expect(shapesBounds([{ kind: "circle", cx: 10, cy: 20, r: 5, sw: 2 }])).toEqual({ x: 4, y: 14, w: 12, h: 12 });
    expect(shapesBounds([{ kind: "ellipse", cx: 0, cy: 0, rx: 4, ry: 2 }])).toEqual({ x: -4, y: -4, w: 8, h: 8 });
  });

  it("follows absolute and relative path commands", () => {
    expect(shapesBounds([{ kind: "path", d: "M10 10h20v5H10Z" }])).toEqual({ x: 10, y: 10, w: 20, h: 5 });
    expect(shapesBounds([{ kind: "path", d: "M0 0l10 0l0 10" }])).toEqual({ x: 0, y: 0, w: 10, h: 10 });
    expect(shapesBounds([{ kind: "path", d: "M0 0q5-8 10 0" }])).toEqual({ x: 0, y: -8, w: 10, h: 8 });
  });

  it("returns null for nothing to measure", () => {
    expect(shapesBounds([])).toBeNull();
  });

  it("finds a sensible box for every accessory", () => {
    for (const a of ACCESSORIES) {
      const box = shapesBounds([...a.art, ...(a.moving?.art ?? [])]);
      expect(box).not.toBeNull();
      expect(box!.w).toBeGreaterThan(0);
      expect(box!.h).toBeGreaterThan(0);
      // Inside the pet's 260x240 art space, give or take a stroke
      expect(box!.x).toBeGreaterThanOrEqual(-10);
      expect(box!.y).toBeGreaterThanOrEqual(-10);
      expect(box!.x + box!.w).toBeLessThanOrEqual(270);
      expect(box!.y + box!.h).toBeLessThanOrEqual(250);
    }
  });
});

describe("intersect", () => {
  it("keeps only the overlap", () => {
    expect(intersect({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toEqual({ x: 5, y: 5, w: 5, h: 5 });
  });
});
