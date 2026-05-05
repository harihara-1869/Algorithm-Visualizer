import { AlgorithmName, AlgorithmSnapshot, RoadGraph, RoadNode } from '../types';
import { haversineMeters, pathDistance } from './geo';

type SearchResult = {
  snapshots: AlgorithmSnapshot[];
  elapsedMs: number;
};

type FrontierEntry = {
  id: string;
  priority: number;
};

export function runAlgorithm(graph: RoadGraph, startId: string, endId: string, algorithm: AlgorithmName): SearchResult {
  const started = performance.now();
  const snapshots =
    algorithm === 'dijkstra'
      ? weightedSearch(graph, startId, endId, 'dijkstra')
      : algorithm === 'astar'
        ? weightedSearch(graph, startId, endId, 'astar')
        : algorithm === 'greedy'
          ? weightedSearch(graph, startId, endId, 'greedy')
          : bidirectionalSearch(graph, startId, endId);
  return { snapshots, elapsedMs: performance.now() - started };
}

function weightedSearch(
  graph: RoadGraph,
  startId: string,
  endId: string,
  mode: 'dijkstra' | 'astar' | 'greedy'
): AlgorithmSnapshot[] {
  const open = new Set<string>([startId]);
  const closed = new Set<string>();
  const openEdges = new Set<string>();
  const closedEdges = new Set<string>();
  const cameFrom = new Map<string, { parent: string; edgeId: string }>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const frontier: FrontierEntry[] = [{ id: startId, priority: 0 }];
  const snapshots: AlgorithmSnapshot[] = [
    makeSnapshot(open, closed, new Set(), openEdges, closedEdges, new Set(), startId, 'Exploring road network', 0, graph)
  ];

  while (frontier.length) {
    const current = popLowest(frontier);
    if (!current || closed.has(current.id)) continue;
    open.delete(current.id);
    closed.add(current.id);

    if (current.id === endId) {
      const path = reconstructPath(cameFrom, startId, endId);
      appendPathRevealSnapshots(graph, snapshots, open, closed, openEdges, closedEdges, current.id, closed.size, path.nodeIds, path.edgeIds);
      return snapshots;
    }

    for (const edge of graph.adjacency.get(current.id) ?? []) {
      if (closed.has(edge.to)) continue;
      const tentativeG = (gScore.get(current.id) ?? Number.POSITIVE_INFINITY) + edge.distance;
      if (tentativeG < (gScore.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        cameFrom.set(edge.to, { parent: current.id, edgeId: edge.id });
        gScore.set(edge.to, tentativeG);
        open.add(edge.to);
        openEdges.add(edge.id);
        const priority =
          mode === 'dijkstra'
            ? tentativeG
            : mode === 'greedy'
              ? heuristic(graph, edge.to, endId)
              : tentativeG + heuristic(graph, edge.to, endId);
        frontier.push({ id: edge.to, priority });
      }
      closedEdges.add(edge.id);
    }

    snapshots.push(
      makeSnapshot(open, closed, new Set(), openEdges, closedEdges, new Set(), current.id, 'Expanding candidates', closed.size, graph)
    );
  }

  snapshots.push(makeSnapshot(open, closed, new Set(), openEdges, closedEdges, new Set(), undefined, 'No path found', closed.size, graph));
  return snapshots;
}

function bidirectionalSearch(graph: RoadGraph, startId: string, endId: string): AlgorithmSnapshot[] {
  const forwardOpen = new Set<string>([startId]);
  const backwardOpen = new Set<string>([endId]);
  const forwardClosed = new Set<string>();
  const backwardClosed = new Set<string>();
  const forwardParent = new Map<string, { parent: string; edgeId: string }>();
  const backwardParent = new Map<string, { parent: string; edgeId: string }>();
  const forwardQueue = [startId];
  const backwardQueue = [endId];
  const openEdges = new Set<string>();
  const closedEdges = new Set<string>();
  const snapshots: AlgorithmSnapshot[] = [];

  while (forwardQueue.length || backwardQueue.length) {
    const forwardMeet = expandBreadth(graph, forwardQueue, forwardOpen, forwardClosed, forwardParent, openEdges, closedEdges);
    const backwardMeet = expandBreadth(graph, backwardQueue, backwardOpen, backwardClosed, backwardParent, openEdges, closedEdges);
    const meeting = forwardMeet ?? backwardMeet ?? intersection(forwardClosed, backwardClosed);
    const closed = new Set([...forwardClosed, ...backwardClosed]);
    const open = new Set([...forwardOpen, ...backwardOpen]);

    if (meeting) {
      const path = reconstructBidirectional(startId, endId, meeting, forwardParent, backwardParent);
      appendPathRevealSnapshots(graph, snapshots, open, closed, openEdges, closedEdges, meeting, closed.size, path.nodeIds, path.edgeIds);
      return snapshots;
    }

    snapshots.push(makeSnapshot(open, closed, new Set(), openEdges, closedEdges, new Set(), undefined, 'Expanding from both ends', closed.size, graph));
  }

  snapshots.push(makeSnapshot(new Set(), new Set([...forwardClosed, ...backwardClosed]), new Set(), openEdges, closedEdges, new Set(), undefined, 'No path found', forwardClosed.size + backwardClosed.size, graph));
  return snapshots;
}

function expandBreadth(
  graph: RoadGraph,
  queue: string[],
  open: Set<string>,
  closed: Set<string>,
  parent: Map<string, { parent: string; edgeId: string }>,
  openEdges: Set<string>,
  closedEdges: Set<string>
): string | null {
  const current = queue.shift();
  if (!current || closed.has(current)) return null;
  open.delete(current);
  closed.add(current);
  for (const edge of graph.adjacency.get(current) ?? []) {
    if (closed.has(edge.to)) continue;
    if (!parent.has(edge.to)) parent.set(edge.to, { parent: current, edgeId: edge.id });
    open.add(edge.to);
    openEdges.add(edge.id);
    closedEdges.add(edge.id);
    queue.push(edge.to);
  }
  return null;
}

function makeSnapshot(
  open: Set<string>,
  closed: Set<string>,
  pathNodes: Set<string>,
  openEdges: Set<string>,
  closedEdges: Set<string>,
  pathEdges: Set<string>,
  activeNodeId: string | undefined,
  message: string,
  visitedCount: number,
  graph: RoadGraph
): AlgorithmSnapshot {
  return {
    openNodeIds: [...open],
    closedNodeIds: [...closed],
    pathNodeIds: [...pathNodes],
    openEdgeIds: [...openEdges],
    closedEdgeIds: [...closedEdges],
    pathEdgeIds: [...pathEdges],
    activeNodeId,
    message,
    visitedCount,
    pathLength: pathDistance(graph, [...pathNodes])
  };
}

function popLowest(frontier: FrontierEntry[]): FrontierEntry | undefined {
  let bestIndex = 0;
  for (let i = 1; i < frontier.length; i += 1) {
    if (frontier[i].priority < frontier[bestIndex].priority) bestIndex = i;
  }
  return frontier.splice(bestIndex, 1)[0];
}

function heuristic(graph: RoadGraph, fromId: string, toId: string): number {
  const from = graph.nodes.get(fromId) as RoadNode | undefined;
  const to = graph.nodes.get(toId) as RoadNode | undefined;
  return from && to ? haversineMeters(from, to) : 0;
}

function reconstructPath(cameFrom: Map<string, { parent: string; edgeId: string }>, startId: string, endId: string) {
  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  let current = endId;
  nodeIds.push(current);
  while (current !== startId) {
    const step = cameFrom.get(current);
    if (!step) break;
    edgeIds.push(step.edgeId);
    current = step.parent;
    nodeIds.push(current);
  }
  return { nodeIds: nodeIds.reverse(), edgeIds: edgeIds.reverse() };
}

function reconstructBidirectional(
  startId: string,
  endId: string,
  meeting: string,
  forwardParent: Map<string, { parent: string; edgeId: string }>,
  backwardParent: Map<string, { parent: string; edgeId: string }>
) {
  const forward = reconstructPath(forwardParent, startId, meeting);
  const backwardNodes: string[] = [];
  const backwardEdges: string[] = [];
  let current = meeting;
  while (current !== endId) {
    const step = backwardParent.get(current);
    if (!step) break;
    backwardEdges.push(step.edgeId);
    current = step.parent;
    backwardNodes.push(current);
  }
  return { nodeIds: [...forward.nodeIds, ...backwardNodes], edgeIds: [...forward.edgeIds, ...backwardEdges] };
}

function appendPathRevealSnapshots(
  graph: RoadGraph,
  snapshots: AlgorithmSnapshot[],
  open: Set<string>,
  closed: Set<string>,
  openEdges: Set<string>,
  closedEdges: Set<string>,
  activeNodeId: string | undefined,
  visitedCount: number,
  nodeIds: string[],
  edgeIds: string[]
) {
  const visibleNodes = new Set<string>();
  const visibleEdges = new Set<string>();
  nodeIds.forEach((nodeId, index) => {
    visibleNodes.add(nodeId);
    if (index > 0 && edgeIds[index - 1]) visibleEdges.add(edgeIds[index - 1]);
    snapshots.push(
      makeSnapshot(
        open,
        closed,
        visibleNodes,
        openEdges,
        closedEdges,
        visibleEdges,
        index === nodeIds.length - 1 ? activeNodeId : nodeId,
        index === nodeIds.length - 1 ? 'Path found' : 'Revealing final path',
        visitedCount,
        graph
      )
    );
  });
}

function intersection(a: Set<string>, b: Set<string>): string | null {
  for (const value of a) {
    if (b.has(value)) return value;
  }
  return null;
}
