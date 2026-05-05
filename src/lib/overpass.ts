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

  return compressDirectedGraph({ nodes: graphNodes, edges, adjacency, source, radiusMeters });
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

function compressDirectedGraph(graph: RoadGraph): RoadGraph {
  const reverseAdjacency = new Map<string, RoadEdge[]>();
  graph.edges.forEach((edge) => {
    const list = reverseAdjacency.get(edge.to) ?? [];
    list.push(edge);
    reverseAdjacency.set(edge.to, list);
  });

  const junctionIds = new Set<string>();
  graph.nodes.forEach((_, nodeId) => {
    const outEdges = graph.adjacency.get(nodeId) ?? [];
    const inEdges = reverseAdjacency.get(nodeId) ?? [];
    const uniqueNeighbors = new Set([...outEdges.map((edge) => edge.to), ...inEdges.map((edge) => edge.from)]);
    const roadNames = new Set([...outEdges, ...inEdges].map((edge) => edge.name ?? '').filter(Boolean));

    if (uniqueNeighbors.size !== 2 || roadNames.size > 1 || outEdges.length === 0 || inEdges.length === 0) {
      junctionIds.add(nodeId);
    }
  });

  const compressedNodes = new Map<string, RoadNode>();
  const compressedEdges = new Map<string, RoadEdge>();
  const compressedAdjacency = new Map<string, RoadEdge[]>();
  const visitedEdges = new Set<string>();

  junctionIds.forEach((nodeId) => {
    const node = graph.nodes.get(nodeId);
    if (node) compressedNodes.set(nodeId, node);
  });

  graph.edges.forEach((edge) => {
    if (visitedEdges.has(edge.id) || !junctionIds.has(edge.from)) return;
    const chain = followChain(graph, junctionIds, edge, visitedEdges);
    const fromNode = graph.nodes.get(chain.from);
    const toNode = graph.nodes.get(chain.to);
    if (!fromNode || !toNode) return;
    compressedNodes.set(chain.from, fromNode);
    compressedNodes.set(chain.to, toNode);
    addCompressedEdge(compressedEdges, compressedAdjacency, chain);
  });

  graph.edges.forEach((edge) => {
    if (visitedEdges.has(edge.id)) return;
    const chain = followChain(graph, junctionIds, edge, visitedEdges);
    const fromNode = graph.nodes.get(chain.from);
    const toNode = graph.nodes.get(chain.to);
    if (!fromNode || !toNode) return;
    compressedNodes.set(chain.from, fromNode);
    compressedNodes.set(chain.to, toNode);
    addCompressedEdge(compressedEdges, compressedAdjacency, chain);
  });

  return {
    nodes: compressedNodes,
    edges: compressedEdges,
    adjacency: compressedAdjacency,
    source: graph.source,
    radiusMeters: graph.radiusMeters
  };
}

function followChain(
  graph: RoadGraph,
  junctionIds: Set<string>,
  firstEdge: RoadEdge,
  visitedEdges: Set<string>
): RoadEdge {
  const path: [number, number][] = [...firstEdge.path];
  const edgeIds = [firstEdge.id];
  let distance = firstEdge.distance;
  let previous = firstEdge.from;
  let current = firstEdge.to;
  let name = firstEdge.name;
  visitedEdges.add(firstEdge.id);

  while (!junctionIds.has(current)) {
    const nextEdges = (graph.adjacency.get(current) ?? []).filter((edge) => !visitedEdges.has(edge.id) && edge.to !== previous);
    if (nextEdges.length !== 1) break;
    const next = nextEdges[0];
    if ((next.name ?? '') !== (name ?? '')) break;
    visitedEdges.add(next.id);
    edgeIds.push(next.id);
    distance += next.distance;
    path.push(...next.path.slice(1));
    previous = current;
    current = next.to;
    name = next.name;
    if (current === firstEdge.from) break;
  }

  return {
    id: `c-${edgeIds.join('__')}`,
    from: firstEdge.from,
    to: current,
    distance,
    path,
    name
  };
}

function addCompressedEdge(
  edges: Map<string, RoadEdge>,
  adjacency: Map<string, RoadEdge[]>,
  edge: RoadEdge
) {
  edges.set(edge.id, edge);
  const list = adjacency.get(edge.from) ?? [];
  list.push(edge);
  adjacency.set(edge.from, list);
}
