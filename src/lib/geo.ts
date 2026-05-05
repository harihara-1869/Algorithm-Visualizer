import { Coordinate, RoadGraph, RoadNode } from '../types';

export const RVCE_CENTER: Coordinate = { lat: 12.9238, lng: 77.4993 };
export const ROAD_RADIUS_METERS = 5000;

export function haversineMeters(a: Coordinate, b: Coordinate): number {
  const radius = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * radius * Math.asin(Math.sqrt(h));
}

export function formatCoord(value: number, axis: 'lat' | 'lng'): string {
  const suffix = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${Math.abs(value).toFixed(4)}° ${suffix}`;
}

export function nearestRoadNode(graph: RoadGraph, coordinate: Coordinate): RoadNode | null {
  let best: RoadNode | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  graph.nodes.forEach((node) => {
    const distance = haversineMeters(coordinate, node);
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  });
  graph.edges.forEach((edge) => {
    edge.path.forEach(([lng, lat]) => {
      const distance = haversineMeters(coordinate, { lat, lng });
      if (distance < bestDistance) {
        const from = graph.nodes.get(edge.from);
        const to = graph.nodes.get(edge.to);
        if (!from || !to) return;
        const fromDistance = haversineMeters(coordinate, from);
        const toDistance = haversineMeters(coordinate, to);
        best = fromDistance <= toDistance ? from : to;
        bestDistance = distance;
      }
    });
  });
  return best;
}

export function pathDistance(graph: RoadGraph, nodeIds: string[]): number {
  let total = 0;
  for (let i = 1; i < nodeIds.length; i += 1) {
    const edge = graph.adjacency.get(nodeIds[i - 1])?.find((candidate) => candidate.to === nodeIds[i]);
    total += edge?.distance ?? 0;
  }
  return total;
}

function toRad(value: number): number {
  return (value * Math.PI) / 180;
}
