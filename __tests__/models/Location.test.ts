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

    it("defaults the radius to 50 m and the address to an empty string", () => {
      const loc = new Location(0, 0);

      expect(loc.getRadiusMeters()).toBe(50);
      expect(loc.getAddressName()).toBe("");
    });

    it("accepts the extreme valid coordinates", () => {
      expect(() => new Location(90, 180)).not.toThrow();
      expect(() => new Location(-90, -180)).not.toThrow();
    });

    it.each([
      ["latitude above 90", 90.1, 0, 50],
      ["latitude below -90", -91, 0, 50],
      ["longitude above 180", 0, 180.5, 50],
      ["longitude below -180", 0, -181, 50],
      ["a NaN latitude", NaN, 0, 50],
      ["a negative radius", 0, 0, -1],
      ["an infinite radius", 0, 0, Infinity],
    ])("rejects %s", (_label, lat, lng, radius) => {
      expect(() => new Location(lat, lng, radius)).toThrow(RangeError);
    });
  });

  describe("distanceTo", () => {
    it("is 0 from a location to itself", () => {
      const loc = new Location(33.9737, -117.3281);
      expect(loc.distanceTo(loc)).toBe(0);
    });

    it("is 0 between two locations with the same coordinates", () => {
      const a = new Location(33.9737, -117.3281, 10);
      const b = new Location(33.9737, -117.3281, 500);
      expect(a.distanceTo(b)).toBe(0);
    });

    it("measures one degree of latitude as ~111,195 m", () => {
      const a = new Location(0, 0);
      const b = new Location(1, 0);
      expect(a.distanceTo(b)).toBeCloseTo(METERS_PER_DEGREE, 0);
    });

    it("measures one degree of longitude at the equator as ~111,195 m", () => {
      const a = new Location(0, 0);
      const b = new Location(0, 1);
      expect(a.distanceTo(b)).toBeCloseTo(METERS_PER_DEGREE, 0);
    });

    it("measures shorter longitude distances away from the equator", () => {
      // At 60° latitude, a degree of longitude is about half as long.
      const a = new Location(60, 0);
      const b = new Location(60, 1);
      const distance = a.distanceTo(b);

      expect(distance).toBeLessThan(METERS_PER_DEGREE * 0.51);
      expect(distance).toBeGreaterThan(METERS_PER_DEGREE * 0.49);
    });

    it("is symmetric", () => {
      const riverside = new Location(33.9806, -117.3755);
      const losAngeles = new Location(34.0522, -118.2437);

      expect(riverside.distanceTo(losAngeles)).toBeCloseTo(
        losAngeles.distanceTo(riverside),
        6
      );
    });

    it("gives a realistic distance between two real cities", () => {
      // Riverside to downtown Los Angeles is roughly 80 km as the crow flies.
      const riverside = new Location(33.9806, -117.3755);
      const losAngeles = new Location(34.0522, -118.2437);
      const km = riverside.distanceTo(losAngeles) / 1000;

      expect(km).toBeGreaterThan(75);
      expect(km).toBeLessThan(85);
    });

    it("handles points on opposite sides of the antimeridian", () => {
      // 179.5°E to 179.5°W is 1 degree apart, not 359.
      const a = new Location(0, 179.5);
      const b = new Location(0, -179.5);
      expect(a.distanceTo(b)).toBeCloseTo(METERS_PER_DEGREE, 0);
    });

    it("ignores the radius of either location", () => {
      const a = new Location(0, 0, 1);
      const b = new Location(1, 0, 1);
      const aWide = new Location(0, 0, 10000);

      expect(aWide.distanceTo(b)).toBe(a.distanceTo(b));
    });
  });

  describe("contains", () => {
    const center = new Location(33.9737, -117.3281, 100, "Bourns Hall");

    it("contains its own center", () => {
      expect(center.contains(new Location(33.9737, -117.3281))).toBe(true);
    });

    it("contains a point inside the radius", () => {
      // 0.0004° of latitude ≈ 44 m
      const nearby = new Location(33.9741, -117.3281);
      expect(center.contains(nearby)).toBe(true);
    });

    it("does not contain a point outside the radius", () => {
      // 0.0018° of latitude ≈ 200 m
      const outside = new Location(33.9755, -117.3281);
      expect(center.contains(outside)).toBe(false);
    });

    it("contains a point exactly on the edge of the radius", () => {
      const user = new Location(34, -117);
      const exactEdge = new Location(
        33.99,
        -117,
        new Location(33.99, -117).distanceTo(user)
      );

      expect(exactEdge.contains(user)).toBe(true);
    });

    it("uses this location's radius, not the other location's", () => {
      const small = new Location(0, 0, 10);
      const big = new Location(0.0005, 0, 1000); // ~56 m from `small`

      expect(small.contains(big)).toBe(false);
      expect(big.contains(small)).toBe(true);
    });

    it("widens the fence by the GPS accuracy", () => {
      // 0.0011° of latitude ≈ 122 m, just outside the 100 m fence
      const edge = new Location(33.9748, -117.3281);

      expect(center.contains(edge)).toBe(false);
      expect(center.contains(edge, 10)).toBe(false);
      expect(center.contains(edge, 30)).toBe(true);
    });

    it.each([-50, NaN])("ignores a GPS accuracy of %p", (accuracy) => {
      const edge = new Location(33.9748, -117.3281);
      expect(center.contains(edge, accuracy)).toBe(false);
    });

    it("with a radius of 0, only contains the exact same point", () => {
      const pin = new Location(10, 10, 0);

      expect(pin.contains(new Location(10, 10))).toBe(true);
      expect(pin.contains(new Location(10.00001, 10))).toBe(false);
    });
  });
});
