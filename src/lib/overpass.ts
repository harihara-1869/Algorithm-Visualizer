import { Coordinate, RoadEdge, RoadGraph, RoadNode } from '../types';
import { haversineMeters, ROAD_RADIUS_METERS } from './geo';

type OverpassElement = {
  type: 'node' | 'way';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
};

const EXCLUDED_HIGHWAYS = [
  'footway',
  'bridleway',
  'steps',
  'path',
  'cycleway',
  'pedestrian',
  'construction',
  'proposed',
  'raceway'
];

export async function fetchRoadGraph(center: Coordinate, signal?: AbortSignal): Promise<RoadGraph> {
  const query = `
    [out:json][timeout:30];
    (
      way(around:${ROAD_RADIUS_METERS},${center.lat},${center.lng})
        ["highway"]
        ["highway"!~"${EXCLUDED_HIGHWAYS.join('|')}"];
    );
    (._;>;);
    out body;
  `;

  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: query,
    signal
  });

  if (!response.ok) {
    throw new Error(`Overpass request failed with ${response.status}`);
  }

  const json = (await response.json()) as { elements: OverpassElement[] };
  return buildRoadGraph(json.elements, center, ROAD_RADIUS_METERS);
}

export function buildRoadGraph(elements: OverpassElement[], source: Coordinate, radiusMeters: number): RoadGraph {
  const osmNodes = new Map<number, RoadNode>();
  const graphNodes = new Map<string, RoadNode>();
  const edges = new Map<string, RoadEdge>();
  const adjacency = new Map<string, RoadEdge[]>();

  elements.forEach((element) => {
    if (element.type === 'node' && typeof element.lat === 'number' && typeof element.lon === 'number') {
      const node: RoadNode = {
        id: `n${element.id}`,
        osmId: element.id,
        lat: element.lat,
        lng: element.lon
      };
      osmNodes.set(element.id, node);
    }
  });

  elements.forEach((element) => {
    if (element.type !== 'way' || !element.nodes || element.nodes.length < 2) return;
    const isOneWay = element.tags?.oneway === 'yes' || element.tags?.junction === 'roundabout';
    const roadName = element.tags?.name;

    for (let i = 1; i < element.nodes.length; i += 1) {
      const a = osmNodes.get(element.nodes[i - 1]);
      const b = osmNodes.get(element.nodes[i]);
      if (!a || !b) continue;
      if (haversineMeters(source, a) > radiusMeters + 50 || haversineMeters(source, b) > radiusMeters + 50) continue;
      graphNodes.set(a.id, a);
      graphNodes.set(b.id, b);
      addEdge(edges, adjacency, a, b, element.id, roadName);
      if (!isOneWay) addEdge(edges, adjacency, b, a, element.id, roadName);
    }
  });

  return { nodes: graphNodes, edges, adjacency, source, radiusMeters };
}

function addEdge(
  edges: Map<string, RoadEdge>,
  adjacency: Map<string, RoadEdge[]>,
  from: RoadNode,
  to: RoadNode,
  wayId: number,
  name?: string
) {
  const id = `e${wayId}-${from.osmId}-${to.osmId}`;
  const edge: RoadEdge = {
    id,
    from: from.id,
    to: to.id,
    distance: haversineMeters(from, to),
    path: [
      [from.lng, from.lat],
      [to.lng, to.lat]
    ],
    name
  };
  edges.set(id, edge);
  const list = adjacency.get(from.id) ?? [];
  list.push(edge);
  adjacency.set(from.id, list);
}
