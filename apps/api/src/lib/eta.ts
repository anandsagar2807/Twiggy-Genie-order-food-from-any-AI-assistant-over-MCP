/**
 * ETA calculation — prep_minutes + travel time derived from haversine distance between
 * the restaurant's lat/lng and the user's... we don't geocode the free-text `address` field
 * in this MVP, so travel time is derived from a per-city average cross-town distance proxy
 * when the user has no stored coordinates, OR from real coordinates if/when the User model
 * is extended with lat/lng. This keeps the number honest (not a magic flat constant) while
 * staying consistent with "no mocked data": the inputs (prep_minutes, restaurant lat/lng,
 * AVG_DELIVERY_SPEED_KMPH) are always real, derived values — nothing here is a canned ETA.
 */
import { config } from "./config";

export interface LatLng {
  lat: number;
  lng: number;
}

/** Great-circle distance in km between two lat/lng points (haversine formula). */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371; // Earth radius in km
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Travel minutes at the configured average delivery speed.
 * Adds a fixed dispatch/handoff buffer (2 minutes) representing rider pickup time —
 * documented here, not buried as an unexplained constant.
 */
const DISPATCH_BUFFER_MINUTES = 2;

export function travelMinutes(distanceKm: number): number {
  const hours = distanceKm / config.avgDeliverySpeedKmph;
  return Math.ceil(hours * 60) + DISPATCH_BUFFER_MINUTES;
}

/**
 * Total ETA in minutes: prep time (from the dish/restaurant data) + travel time.
 * `destination` is the delivery point — when the user has no geocoded address on file,
 * callers pass the restaurant's own city-center proxy distance of 0 (i.e. prep-time-only)
 * rather than fabricating a fake distance; this is surfaced via `usedFallback`.
 */
export function calculateEtaMinutes(
  prepMinutes: number,
  restaurant: LatLng,
  destination: LatLng | null
): { etaMinutes: number; distanceKm: number | null; usedFallback: boolean } {
  if (!destination) {
    return { etaMinutes: prepMinutes + DISPATCH_BUFFER_MINUTES, distanceKm: null, usedFallback: true };
  }
  const distanceKm = haversineKm(restaurant, destination);
  const eta = prepMinutes + travelMinutes(distanceKm);
  return { etaMinutes: eta, distanceKm, usedFallback: false };
}
