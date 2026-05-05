import { useCallback, useEffect, useRef, useState } from 'react';
import type { Map, MapMouseEvent } from 'maplibre-gl';
import { Coordinate, RoadGraph } from '../types';
import { haversineMeters, nearestRoadNode, ROAD_RADIUS_METERS } from '../lib/geo';

export type PlacementState = 'awaiting_first' | 'loading_roads' | 'awaiting_second' | 'ready';

type PlacementOptions = {
  map: Map | null;
  graph: RoadGraph | null;
  firstMarker: Coordinate | null;
  secondMarker: Coordinate | null;
  roadsLoading: boolean;
  setFirstMarker: (coordinate: Coordinate | null) => void;
  setSecondMarker: (coordinate: Coordinate | null) => void;
  setStartId: (id: string | null) => void;
  setEndId: (id: string | null) => void;
  onInvalidSecond: () => void;
};

export function useMarkerPlacement({
  map,
  graph,
  firstMarker,
  secondMarker,
  roadsLoading,
  setFirstMarker,
  setSecondMarker,
  setStartId,
  setEndId,
  onInvalidSecond
}: PlacementOptions) {
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const [pulseNodeId, setPulseNodeId] = useState<string | null>(null);
  const downPointRef = useRef<{ x: number; y: number } | null>(null);

  const placementState: PlacementState = !firstMarker
    ? 'awaiting_first'
    : roadsLoading
      ? 'loading_roads'
      : !secondMarker
        ? 'awaiting_second'
        : 'ready';

  const resetSecond = useCallback(() => {
    setSecondMarker(null);
    setEndId(null);
  }, [setEndId, setSecondMarker]);

  const resetAll = useCallback(() => {
    setFirstMarker(null);
    setSecondMarker(null);
    setStartId(null);
    setEndId(null);
    setHoverNodeId(null);
    setPulseNodeId(null);
  }, [setEndId, setFirstMarker, setSecondMarker, setStartId]);

  useEffect(() => {
    if (!map) return;
    const canvas = map.getCanvas();
    canvas.style.cursor = placementState === 'awaiting_first' || placementState === 'awaiting_second' ? 'crosshair' : '';
  }, [map, placementState]);

  useEffect(() => {
    if (!map) return;

    const onMouseDown = (event: MapMouseEvent) => {
      downPointRef.current = { x: event.point.x, y: event.point.y };
    };

    const onMouseMove = (event: MapMouseEvent) => {
      if (!graph || placementState !== 'awaiting_second') {
        setHoverNodeId(null);
        return;
      }
      let bestId: string | null = null;
      let bestScreenDistance = Number.POSITIVE_INFINITY;
      graph.nodes.forEach((node) => {
        const projected = map.project([node.lng, node.lat]);
        const dx = projected.x - event.point.x;
        const dy = projected.y - event.point.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < bestScreenDistance) {
          bestScreenDistance = distance;
          bestId = node.id;
        }
      });
      setHoverNodeId(bestScreenDistance <= 15 ? bestId : null);
    };

    const onClick = (event: MapMouseEvent) => {
      const down = downPointRef.current;
      if (down) {
        const dx = down.x - event.point.x;
        const dy = down.y - event.point.y;
        if (Math.sqrt(dx * dx + dy * dy) >= 5) return;
      }
      const lngLat = map.unproject(event.point);
      const coordinate = { lat: lngLat.lat, lng: lngLat.lng };

      if (!firstMarker || secondMarker) {
        setFirstMarker(coordinate);
        setSecondMarker(null);
        setStartId(null);
        setEndId(null);
        return;
      }

      if (!graph || roadsLoading) return;
      if (haversineMeters(firstMarker, coordinate) > ROAD_RADIUS_METERS) {
        onInvalidSecond();
        return;
      }
      const node = nearestRoadNode(graph, coordinate);
      if (!node) return;
      setSecondMarker(node);
      setEndId(node.id);
      setPulseNodeId(node.id);
      window.setTimeout(() => setPulseNodeId(null), 900);
    };

    const onContextMenu = (event: MapMouseEvent) => {
      event.preventDefault();
      resetSecond();
    };

    map.on('mousedown', onMouseDown);
    map.on('mousemove', onMouseMove);
    map.on('click', onClick);
    map.on('contextmenu', onContextMenu);
    return () => {
      map.off('mousedown', onMouseDown);
      map.off('mousemove', onMouseMove);
      map.off('click', onClick);
      map.off('contextmenu', onContextMenu);
    };
  }, [
    firstMarker,
    graph,
    map,
    onInvalidSecond,
    placementState,
    resetSecond,
    roadsLoading,
    secondMarker,
    setEndId,
    setFirstMarker,
    setSecondMarker,
    setStartId
  ]);

  useEffect(() => {
    if (!graph || !firstMarker) return;
    const node = nearestRoadNode(graph, firstMarker);
    if (!node) return;
    setStartId(node.id);
    setPulseNodeId(node.id);
    window.setTimeout(() => setPulseNodeId(null), 900);
  }, [graph, firstMarker?.lat, firstMarker?.lng, setStartId]);

  return { placementState, hoverNodeId, pulseNodeId, resetAll, resetSecond };
}
