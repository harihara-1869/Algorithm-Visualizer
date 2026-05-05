import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlgorithmName, AlgorithmSnapshot, EdgeDisplayState, NodeDisplayState, PathResultStats, RoadGraph } from '../types';
import { runAlgorithm } from '../lib/algorithms';

export function usePathfinding(
  graph: RoadGraph | null,
  startId: string | null,
  endId: string | null,
  algorithm: AlgorithmName,
  speed: number
) {
  const [snapshots, setSnapshots] = useState<AlgorithmSnapshot[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [stats, setStats] = useState<PathResultStats>({ visited: 0, steps: 0, pathLength: 0, elapsedMs: 0 });
  const timerRef = useRef<number | null>(null);

  const pause = useCallback(() => setIsRunning(false), []);
  const reset = useCallback(() => {
    setIsRunning(false);
    setCurrentIndex(0);
    setSnapshots([]);
    setStats({ visited: 0, steps: 0, pathLength: 0, elapsedMs: 0 });
  }, []);

  useEffect(() => reset(), [graph, startId, endId, algorithm, reset]);

  const run = useCallback(() => {
    if (!graph || !startId || !endId) return;
    if (!snapshots.length) {
      const result = runAlgorithm(graph, startId, endId, algorithm);
      setSnapshots(result.snapshots);
      setCurrentIndex(0);
      const last = result.snapshots[result.snapshots.length - 1];
      setStats({
        visited: last?.visitedCount ?? 0,
        steps: result.snapshots.length,
        pathLength: last?.pathLength ?? 0,
        elapsedMs: result.elapsedMs
      });
    }
    setIsRunning(true);
  }, [algorithm, endId, graph, snapshots.length, startId]);

  const jumpTo = useCallback((index: number) => {
    setIsRunning(false);
    setCurrentIndex(index);
  }, []);

  const resume = useCallback(() => {
    if (snapshots.length) setIsRunning(true);
  }, [snapshots.length]);

  useEffect(() => {
    if (!isRunning || !snapshots.length) return;
    const intervalMs = Math.round(800 / speed ** 1.5);
    timerRef.current = window.setInterval(() => {
      setCurrentIndex((index) => {
        if (index >= snapshots.length - 1) {
          setIsRunning(false);
          return index;
        }
        return index + 1;
      });
    }, intervalMs);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [isRunning, snapshots.length, speed]);

  const { derivedNodeStates, derivedEdgeStates } = useMemo(() => {
    const nodeStates = new Map<string, NodeDisplayState>();
    const edgeStates = new Map<string, EdgeDisplayState>();
    const snapshot = snapshots[currentIndex];
    if (!snapshot) return { derivedNodeStates: nodeStates, derivedEdgeStates: edgeStates };

    snapshot.closedNodeIds.forEach((id) => nodeStates.set(id, 'closed'));
    snapshot.openNodeIds.forEach((id) => nodeStates.set(id, 'open'));
    snapshot.pathNodeIds.forEach((id) => nodeStates.set(id, 'path'));
    if (snapshot.activeNodeId) nodeStates.set(snapshot.activeNodeId, 'active');
    if (startId) nodeStates.set(startId, 'start');
    if (endId) nodeStates.set(endId, 'end');

    snapshot.closedEdgeIds.forEach((id) => edgeStates.set(id, 'closed'));
    snapshot.openEdgeIds.forEach((id) => edgeStates.set(id, 'open'));
    snapshot.pathEdgeIds.forEach((id) => edgeStates.set(id, 'path'));
    return { derivedNodeStates: nodeStates, derivedEdgeStates: edgeStates };
  }, [currentIndex, endId, snapshots, startId]);

  return {
    run,
    pause,
    resume,
    reset,
    jumpTo,
    snapshots,
    currentIndex,
    isRunning,
    derivedNodeStates,
    derivedEdgeStates,
    stats
  };
}
