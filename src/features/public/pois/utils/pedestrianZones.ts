/**
 * Walking-street zones where motorbikes and cars are restricted at set hours. A route from Mapbox ignores
 * these rules (it has no motorbike profile), so the POI page and the guidance warn the traveler instead.
 *
 * The hours come from local guides (no official notice found, see the 21/12/2026 research note); they
 * change with the season and holidays, so the wording always says "thường" (usually).
 * Keep in sync with the Mobile copy (`pedestrian_zones.dart`).
 */

type LngLat = [number, number];

export interface PedestrianZone {
  id: string;
  name: string;
  /** Closed ring of [lng, lat] points. */
  polygon: LngLat[];
  /** Restricted periods in minutes after midnight, Vietnam time; end is exclusive. */
  restrictedMinutes: { start: number; end: number }[];
}

const minutes = (hours: number, mins = 0) => hours * 60 + mins;

export const PEDESTRIAN_ZONES: PedestrianZone[] = [
  {
    id: 'hoi-an-old-town',
    name: 'Phố cổ Hội An',
    // Core between Phan Châu Trinh, Hoàng Văn Thụ, the Bạch Đằng riverside and the Japanese Bridge (Chùa Cầu).
    polygon: [
      [108.3245, 15.8805],
      [108.3345, 15.8805],
      [108.3345, 15.8758],
      [108.3245, 15.8752],
      [108.3245, 15.8805],
    ],
    restrictedMinutes: [
      { start: minutes(9), end: minutes(11) },
      { start: minutes(15), end: minutes(21, 30) },
    ],
  },
];

function insidePolygon(lng: number, lat: number, polygon: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function findPedestrianZone(lng: number, lat: number): PedestrianZone | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return PEDESTRIAN_ZONES.find((zone) => insidePolygon(lng, lat, zone.polygon)) ?? null;
}

/** Vietnam has no daylight saving time: UTC+7 all year. */
export function isZoneRestrictedAt(zone: PedestrianZone, at: Date): boolean {
  const vietnamMinutes = (((at.getUTCHours() + 7) % 24) * 60) + at.getUTCMinutes();
  return zone.restrictedMinutes.some(({ start, end }) => vietnamMinutes >= start && vietnamMinutes < end);
}

const clock = (value: number) => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;

export function pedestrianZoneNotice(zone: PedestrianZone): string {
  const periods = zone.restrictedMinutes.map(({ start, end }) => `${clock(start)}–${clock(end)}`).join(' và ');
  return `${zone.name} hạn chế xe máy và ô tô theo khung giờ, thường ${periods}. Nên gửi xe bên ngoài rồi đi bộ vào.`;
}
