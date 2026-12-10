export type CurrentPin = { latitude: number; longitude: number; address: string };

function readPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function locationError(err: unknown, fallback: string) {
  const code = typeof err === 'object' && err && 'code' in err ? (err as { code: number }).code : 0;
  if (code === 1) return 'Allow location access so we can fill the address.';
  if (code === 2) return 'Location is unavailable. Turn on GPS or location services, then try again.';
  if (code === 3) return 'Location timed out. Try again in an open area.';
  return fallback;
}

function uniqueParts(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => (part ?? '').replace(/\s+/g, ' ').trim())
    .filter((part, index, all) => part && all.findIndex((item) => item.toLowerCase() === part.toLowerCase()) === index);
}

const BARANGAY_TYPES = new Set(['quarter', 'suburb', 'neighbourhood', 'hamlet', 'village']);

type LocalityHit = { name: string; type: string; distance: number };

function sameName(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Barangay San Juan in Pili was officially the area still labeled Poblacion on the map. */
function officialBarangay(name: string, town: string, province: string) {
  if (sameName(name, 'Poblacion') && sameName(town, 'Pili') && province.toLowerCase().includes('camarines sur')) {
    return 'San Juan';
  }
  return name.trim();
}

export function formatLocatedAddress(address: Record<string, string>, localities: LocalityHit[] = []): string {
  const town = (address.town || address.city || address.municipality || '').replace(/\s+/g, ' ').trim();
  const province = (address.state || '').replace(/\s+/g, ' ').trim();
  const street = [address.house_number, address.road || address.pedestrian || address.footway]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const ranked = localities
    .map((item) => ({ ...item, name: item.name.replace(/\s+/g, ' ').trim() }))
    .filter((item) => item.name && BARANGAY_TYPES.has(item.type) && !sameName(item.name, town) && !sameName(item.name, province))
    .sort((a, b) => a.distance - b.distance);

  let barangay = '';
  if (ranked.length > 0) {
    const limit = ranked[0].distance + 0.004;
    const close = ranked.filter((item) => item.distance <= limit);
    const specific = close.filter((item) => item.type !== 'village');
    barangay = officialBarangay((specific[0] ?? close[0]).name, town, province);
  } else {
    const raw = (address.suburb || address.neighbourhood || address.quarter || address.hamlet || address.village || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (raw) barangay = officialBarangay(raw, town, province);
  }

  return uniqueParts([street, barangay, town, province, address.postcode]).join(', ');
}

async function nearbyLocalities(osmType: string | undefined, osmId: number | undefined): Promise<LocalityHit[]> {
  const kind = osmType?.slice(0, 1).toUpperCase();
  if (!kind || !osmId || !'NWR'.includes(kind)) return [];
  const response = await fetch(
    `https://nominatim.openstreetmap.org/details?osmtype=${kind}&osmid=${osmId}&format=json&addressdetails=1`,
    { headers: { Accept: 'application/json', 'Accept-Language': 'en' } }
  );
  if (!response.ok) return [];
  const data = (await response.json()) as {
    address?: Array<{ localname?: string; class?: string; type?: string; distance?: number }>;
  };
  return (data.address ?? [])
    .filter((part) => part.class === 'place' && part.localname && BARANGAY_TYPES.has(part.type ?? ''))
    .map((part) => ({ name: part.localname as string, type: part.type as string, distance: part.distance ?? 0 }));
}

export async function lookupStreetAddress(latitude: number, longitude: number): Promise<string> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
      { headers: { Accept: 'application/json', 'Accept-Language': 'en' } }
    );
    if (response.ok) {
      const data = (await response.json()) as {
        osm_type?: string;
        osm_id?: number;
        address?: Record<string, string>;
      };
      const place = data.address ?? {};
      let localities: LocalityHit[] = [];
      try {
        localities = await nearbyLocalities(data.osm_type, data.osm_id);
      } catch {
        localities = [];
      }
      const formatted = formatLocatedAddress(place, localities);
      if (formatted) return formatted;
    }
  } catch {
    // Try the city lookup when the street service is unavailable.
  }
  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
    );
    if (response.ok) {
      const data = (await response.json()) as { locality?: string; city?: string; principalSubdivision?: string };
      const parts = uniqueParts([data.locality, data.city, data.principalSubdivision]);
      if (parts.length > 0) return parts.join(', ');
    }
  } catch {
    // The pin is still saved when the street name cannot be looked up.
  }
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export async function readCurrentPlace(): Promise<CurrentPin> {
  if (!window.isSecureContext) {
    throw new Error('Location only works on a secure connection. Open the site with https.');
  }
  if (!navigator.geolocation) throw new Error('This browser cannot read your location.');
  let position: GeolocationPosition;
  try {
    position = await readPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 0 });
  } catch (err) {
    const code = typeof err === 'object' && err && 'code' in err ? (err as { code: number }).code : 0;
    if (code === 1) throw new Error(locationError(err, 'Allow location access so we can fill the address.'));
    try {
      position = await readPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    } catch (retry) {
      throw new Error(locationError(retry, 'Could not get your current location.'));
    }
  }
  const latitude = position.coords.latitude;
  const longitude = position.coords.longitude;
  return { latitude, longitude, address: await lookupStreetAddress(latitude, longitude) };
}