export type Coordinate = {
  lat: number;
  lng: number;
};

export type RoadNode = Coordinate & {
  id: string;
  osmId: number;
};

export type RoadEdge = {
  id: string;
  from: string;
  to: string;
  distance: number;
  path: [number, number][];
  name?: string;
};

export type RoadGraph = {
  nodes: Map<string, RoadNode>;
  edges: Map<string, RoadEdge>;
  adjacency: Map<string, RoadEdge[]>;
  source: Coordinate;
  radiusMeters: number;
};

export type AlgorithmName = 'dijkstra' | 'astar' | 'greedy' | 'bidirectional';

export type NodeDisplayState =
  | 'default'
  | 'start'
  | 'end'
  | 'open'
  | 'open-forward'
  | 'open-backward'
  | 'closed'
  | 'path'
  | 'active'
  | 'preview';

export type EdgeDisplayState = 'default' | 'open' | 'closed' | 'path';

export type AlgorithmSnapshot = {
  openNodeIds: string[];
  closedNodeIds: string[];
  pathNodeIds: string[];
  openEdgeIds: string[];
  closedEdgeIds: string[];
  pathEdgeIds: string[];
  activeNodeId?: string;
  message: string;
  visitedCount: number;
  pathLength: number;
};

export type PathResultStats = {
  visited: number;
  steps: number;
  pathLength: number;
  elapsedMs: number;
};

export type OsrmResult = {
  distance: number;
  duration: number;
  coordinates: [number, number][];
};
