/**
 * Distance helpers for ETA computation from a user's city (no geocoded per-user address
 * in this MVP) to a restaurant's lat/lng. City centers are the real, fixed geographic
 * coordinates of each of the 6 cities Twiggy Genie operates in — NOT mocked restaurant/dish
 * data, just the well-known coordinates of Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and
 * Pune city centers, used only to compute a travel distance proxy.
 */
export const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

export function cityCenter(city: string): { lat: number; lng: number } | null {
  return CITY_CENTERS[city] ?? null;
}
