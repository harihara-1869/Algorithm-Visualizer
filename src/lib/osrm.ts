import { Coordinate, OsrmResult } from '../types';

export async function fetchOsrmRoute(start: Coordinate, end: Coordinate, signal?: AbortSignal): Promise<OsrmResult> {
  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}`
  );
  url.searchParams.set('overview', 'full');
  url.searchParams.set('geometries', 'geojson');

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`OSRM request failed with ${response.status}`);
  }

  const json = await response.json();
  const route = json.routes?.[0];
  if (!route) throw new Error('No OSRM route found');

  return {
    distance: route.distance,
    duration: route.duration,
    coordinates: route.geometry.coordinates
  };
}
