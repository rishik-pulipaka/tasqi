import { Location } from "../../src/models";

// Meters in one degree along a great circle, using the same Earth radius
// (6,371 km) as Location.distanceTo.
const METERS_PER_DEGREE = (6371e3 * Math.PI) / 180; // ~111,195 m

describe("Location", () => {
  describe("constructor and getters", () => {
    it("stores the values passed in", () => {
      const loc = new Location(33.9737, -117.3281, 120, "Bourns Hall");

      expect(loc.getLatitude()).toBe(33.9737);
      expect(loc.getLongitude()).toBe(-117.3281);
      expect(loc.getRadiusMeters()).toBe(120);
      expect(loc.getAddressName()).toBe("Bourns Hall");
    });

    it.each([
      ["latitude above 90", 90.1, 0, 50],
      ["longitude above 180", 0, 180.5, 50],
      ["a negative radius", 0, 0, -1],
    ])("rejects %s", (_label, lat, lng, radius) => {
      expect(() => new Location(lat, lng, radius)).toThrow(RangeError);
    });
  });

  describe("distanceTo", () => {

    it("measures one degree of latitude as ~111,195 m", () => {
      const a = new Location(0, 0);
      const b = new Location(1, 0);
      expect(a.distanceTo(b)).toBeCloseTo(METERS_PER_DEGREE, 0);
    });

  });

  describe("contains", () => {
    const center = new Location(33.9737, -117.3281, 100, "Bourns Hall");

    it("contains a point exactly on the edge of the radius", () => {
      const user = new Location(34, -117);
      const exactEdge = new Location(
        33.99,
        -117,
        new Location(33.99, -117).distanceTo(user)
      );

      expect(exactEdge.contains(user)).toBe(true);
    });

    it("widens the fence by the GPS accuracy", () => {
      // 0.0011° of latitude ≈ 122 m, just outside the 100 m fence
      const edge = new Location(33.9748, -117.3281);

      expect(center.contains(edge)).toBe(false);
      expect(center.contains(edge, 10)).toBe(false);
      expect(center.contains(edge, 30)).toBe(true);
    });


  });
});
