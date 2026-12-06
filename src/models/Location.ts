// ----------------------------------------------------------------------------
// 1. LOCATION DOMAIN MODEL
// ----------------------------------------------------------------------------
export const DEFAULT_GEOFENCE_METERS = 100;
export class Location {
  private latitude: number;
  private longitude: number;
  private radiusMeters: number;
  private addressName: string;

  /**
   * @throws RangeError if latitude is outside [-90, 90], longitude is outside
   * [-180, 180], or radiusMeters is negative / not a finite number.
   */
  constructor(
    latitude: number,
    longitude: number,
    radiusMeters: number = 50,
    addressName: string = ""
  ) {
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new RangeError(`Invalid latitude: ${latitude}`);
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new RangeError(`Invalid longitude: ${longitude}`);
    }
    if (!Number.isFinite(radiusMeters) || radiusMeters < 0) {
      throw new RangeError(`Invalid radius: ${radiusMeters}`);
    }
    this.latitude = latitude;
    this.longitude = longitude;
    this.radiusMeters = radiusMeters;
    this.addressName = addressName;
  }

  /** Great-circle (haversine) distance in meters. */
  public distanceTo(other: Location): number {
    const R = 6371e3; // Earth radius in meters
    const phi1 = (this.latitude * Math.PI) / 180;
    const phi2 = (other.latitude * Math.PI) / 180;
    const deltaPhi = ((other.latitude - this.latitude) * Math.PI) / 180;
    const deltaLambda = ((other.longitude - this.longitude) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) *
        Math.cos(phi2) *
        Math.sin(deltaLambda / 2) *
        Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  /**
   * True if `userLocation` is inside this location's geofence.
   *
   * @param accuracyMeters GPS accuracy reported by the device (e.g.
   *   `coords.accuracy` from expo-location). The fence is widened by this much
   *   so users standing at the edge aren't rejected because of GPS noise.
   */
  public contains(userLocation: Location, accuracyMeters: number = 0): boolean {
    const slack =
      Number.isFinite(accuracyMeters) && accuracyMeters > 0 ? accuracyMeters : 0;
    return this.distanceTo(userLocation) <= this.radiusMeters + slack;
  }

  // ==========================================================================
  // HELPER FUNCTIONS
  // ==========================================================================

  // --- Getters --------------------------------------------------------------

  public getLatitude(): number {
    return this.latitude;
  }
  public getLongitude(): number {
    return this.longitude;
  }
  public getRadiusMeters(): number {
    return this.radiusMeters;
  }
  public getAddressName(): string {
    return this.addressName;
  }
}
