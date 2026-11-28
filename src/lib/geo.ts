export type FuelStation = {
  id: string;
  name: string;
  brand?: string;
  lat: number;
  lon: number;
  distance: number;
};

export function haversine(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const cache = new Map<string, { at: number; data: FuelStation[] }>();
const TTL = 10 * 60 * 1000;

export async function nearbyFuelStations(
  lat: number,
  lon: number,
  radius = 150
): Promise<FuelStation[]> {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)},${radius}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  const query = `[out:json][timeout:15];
    (
      node["amenity"="fuel"](around:${radius},${lat},${lon});
      way["amenity"="fuel"](around:${radius},${lat},${lon});
    );
    out center 8;`;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "data=" + encodeURIComponent(query),
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const data: FuelStation[] = (json.elements ?? [])
      .map((el: any) => {
        const plat = el.lat ?? el.center?.lat;
        const plon = el.lon ?? el.center?.lon;
        if (typeof plat !== "number" || typeof plon !== "number") return null;
        const tags = el.tags ?? {};
        const name = tags.name || tags.brand || tags.operator || "Posto de combustível";
        return {
          id: String(el.id),
          name,
          brand: tags.brand,
          lat: plat,
          lon: plon,
          distance: Math.round(haversine(lat, lon, plat, plon)),
        } as FuelStation;
      })
      .filter(Boolean)
      .sort((a: FuelStation, b: FuelStation) => a.distance - b.distance)
      .slice(0, 6);

    cache.set(key, { at: Date.now(), data });
    return data;
  } catch {
    return [];
  }
}
