import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { Map, Popup, StyleSpecification } from 'maplibre-gl';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { PathLayer, PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import { Alert, Button, Snackbar, SwipeableDrawer, useMediaQuery } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { AlgorithmScrubber } from './components/AlgorithmScrubber';
import { Sidebar } from './components/Sidebar';
import { useGeolocation } from './hooks/useGeolocation';
import { useMarkerPlacement } from './hooks/useMarkerPlacement';
import { useOsrmComparison } from './hooks/useOsrmComparison';
import { usePathfinding } from './hooks/usePathfinding';
import { useRoadGraph } from './hooks/useRoadGraph';
import { AlgorithmName, Coordinate, EdgeDisplayState, NodeDisplayState, RoadEdge, RoadNode } from './types';

const mapStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO'
    }
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
};

type SnackbarState = {
  open: boolean;
  message: string;
  severity: 'success' | 'info' | 'warning' | 'error';
};

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [map, setMap] = useState<Map | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const { center, status } = useGeolocation();
  const [firstMarker, setFirstMarker] = useState<Coordinate | null>(null);
  const [secondMarker, setSecondMarker] = useState<Coordinate | null>(null);
  const [startId, setStartId] = useState<string | null>(null);
  const [endId, setEndId] = useState<string | null>(null);
  const [algorithm, setAlgorithm] = useState<AlgorithmName>('astar');
  const [speed, setSpeed] = useState(8);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, message: '', severity: 'info' });
  const isMobile = useMediaQuery('(max-width: 767px)');

  const { graph, loading: graphLoading, error: graphError } = useRoadGraph(firstMarker);
  const { result: osrm, loading: osrmLoading, error: osrmError } = useOsrmComparison(firstMarker, secondMarker);
  const pathfinding = usePathfinding(graph, startId, endId, algorithm, speed);

  const showSnackbar = useCallback((message: string, severity: SnackbarState['severity']) => {
    setSnackbar({ open: true, message, severity });
  }, []);

  useEffect(() => {
    if (status === 'granted') showSnackbar('Map centered to your location', 'success');
    if (status === 'denied') showSnackbar('Using default location: RVCE, Bengaluru', 'info');
    if (status === 'unsupported') showSnackbar('Geolocation is not available. Using RVCE, Bengaluru', 'info');
    if (status === 'insecure') showSnackbar('Use localhost for location permission. Using RVCE, Bengaluru', 'info');
  }, [showSnackbar, status]);

  useEffect(() => {
    if (!center || !mapContainerRef.current || mapRef.current) return;
    const nextMap = new maplibregl.Map({
      container: mapContainerRef.current,
      style: mapStyle,
      center: [center.lng, center.lat],
      zoom: 14,
      attributionControl: {}
    });
    mapRef.current = nextMap;
    setMap(nextMap);
    setMapLoaded(false);
    requestAnimationFrame(() => nextMap.resize());
    nextMap.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    nextMap.on('load', () => {
      nextMap.resize();
      const overlay = new MapboxOverlay({ layers: [] });
      nextMap.addControl(overlay);
      overlayRef.current = overlay;
      setMapError(null);
      setMapLoaded(true);
    });
    nextMap.on('idle', () => nextMap.resize());
    nextMap.on('error', (event) => {
      setMapError(event.error?.message ?? 'Map tiles failed to load');
    });
    return () => {
      overlayRef.current = null;
      mapRef.current = null;
      nextMap.remove();
    };
  }, [center]);

  useEffect(() => {
    if (center && map) map.easeTo({ center: [center.lng, center.lat], zoom: 14, duration: 700 });
  }, [center, map]);

  const placement = useMarkerPlacement({
    map,
    graph,
    firstMarker,
    secondMarker,
    roadsLoading: graphLoading,
    setFirstMarker,
    setSecondMarker,
    setStartId,
    setEndId,
    onInvalidSecond: () => showSnackbar('Invalid location: choose a point within 5 km', 'warning')
  });

  useEffect(() => {
    if (graphError) showSnackbar(graphError, 'error');
  }, [graphError, showSnackbar]);

  const clearFirst = useCallback(() => {
    placement.resetAll();
    pathfinding.reset();
  }, [pathfinding, placement]);

  const clearSecond = useCallback(() => {
    placement.resetSecond();
    pathfinding.reset();
  }, [pathfinding, placement]);

  const layers = useMemo(() => {
    const builtLayers = [];

    if (graph) {
      builtLayers.push(
        new PathLayer<RoadEdge>({
          id: 'road-edges',
          data: [...graph.edges.values()],
          pickable: false,
          getPath: (edge) => edge.path,
          getColor: (edge) => edgeColor(pathfinding.derivedEdgeStates.get(edge.id)),
          getWidth: (edge) => {
            const state = pathfinding.derivedEdgeStates.get(edge.id);
            if (state === 'path') return 5;
            if (state === 'open' || state === 'closed') return 3;
            return 0;
          },
          widthUnits: 'pixels',
          updateTriggers: {
            getColor: [pathfinding.derivedEdgeStates],
            getWidth: [pathfinding.derivedEdgeStates, pathfinding.currentIndex]
          }
        })
      );
    }

    if (firstMarker) {
      builtLayers.push(
        new PolygonLayer({
          id: 'valid-radius',
          data: [{ polygon: makeCircle(firstMarker, 5000) }],
          getPolygon: (item: { polygon: [number, number][] }) => item.polygon,
          getFillColor: [56, 189, 248, 18],
          getLineColor: [56, 189, 248, 190],
          getLineWidth: 2,
          lineWidthUnits: 'pixels',
          stroked: true,
          filled: true
        })
      );
    }

    const markerData = [
      firstMarker ? { id: 'first', ...firstMarker } : null,
      secondMarker ? { id: 'second', ...secondMarker } : null
    ].filter(Boolean) as Array<Coordinate & { id: 'first' | 'second' }>;

    if (markerData.length) {
      builtLayers.push(
        new ScatterplotLayer<Coordinate & { id: 'first' | 'second' }>({
          id: 'placed-markers',
          data: markerData,
          pickable: false,
          radiusUnits: 'pixels',
          getPosition: (marker) => [marker.lng, marker.lat],
          getRadius: 11,
          getFillColor: (marker) => (marker.id === 'first' ? [37, 99, 235, 245] : [220, 38, 38, 245]),
          getLineColor: [255, 255, 255, 235],
          getLineWidth: 2,
          lineWidthUnits: 'pixels'
        })
      );
    }

    if (graph) {
      builtLayers.push(
        new ScatterplotLayer<RoadNode>({
          id: 'road-nodes',
          data: [...graph.nodes.values()].filter((node) => nodeState(node.id) !== 'default'),
          pickable: true,
          radiusUnits: 'pixels',
          getPosition: (node) => [node.lng, node.lat],
          getRadius: (node) => {
            const state = nodeState(node.id);
            if (state === 'path') return 6 + (pathfinding.currentIndex % 2);
            if (state === 'start' || state === 'end') return 8;
            if (state === 'preview' || state === 'active') return 7;
            return 2.5;
          },
          getFillColor: (node) => nodeColor(nodeState(node.id)),
          getLineColor: [255, 255, 255, 210],
          getLineWidth: (node) => (placement.pulseNodeId === node.id ? 4 : 0),
          lineWidthUnits: 'pixels',
          onHover: (info) => {
            if (!map || !info.object) {
              popupRef.current?.remove();
              return;
            }
            const node = info.object as RoadNode;
            const state = nodeState(node.id);
            const html = `<strong>Node #${node.osmId}</strong><br/>Lat: ${node.lat.toFixed(4)} &nbsp; Lng: ${node.lng.toFixed(4)}<br/>g: n/a &nbsp; h: n/a &nbsp; f: n/a<br/>State: ${state}`;
            if (!popupRef.current) popupRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
            popupRef.current.setLngLat([node.lng, node.lat]).setHTML(html).addTo(map);
          },
          updateTriggers: {
            getFillColor: [pathfinding.derivedNodeStates, placement.hoverNodeId, placement.pulseNodeId],
            getRadius: [pathfinding.derivedNodeStates, pathfinding.currentIndex, placement.hoverNodeId],
            getLineWidth: [placement.pulseNodeId]
          }
        })
      );
    }

    if (osrm?.coordinates.length) {
      builtLayers.push(
        new PathLayer({
          id: 'osrm-route',
          data: [{ path: osrm.coordinates }],
          getPath: (item: { path: [number, number][] }) => item.path,
          getColor: [148, 163, 184, pathfinding.snapshots.length ? 70 : 120],
          getWidth: 2,
          widthUnits: 'pixels'
        })
      );
    }

    return builtLayers;

    function nodeState(id: string): NodeDisplayState {
      if (id === startId) return 'start';
      if (id === endId) return 'end';
      if (id === placement.hoverNodeId) return 'preview';
      return pathfinding.derivedNodeStates.get(id) ?? 'default';
    }
  }, [
    endId,
    firstMarker,
    graph,
    map,
    osrm?.coordinates,
    pathfinding.currentIndex,
    pathfinding.derivedEdgeStates,
    pathfinding.derivedNodeStates,
    pathfinding.snapshots.length,
    placement.hoverNodeId,
    placement.pulseNodeId,
    secondMarker,
    startId
  ]);

  useEffect(() => {
    overlayRef.current?.setProps({ layers });
  }, [layers]);

  const placementText =
    placement.placementState === 'awaiting_first'
      ? 'Left-click map to place FIRST marker'
      : placement.placementState === 'loading_roads'
        ? 'Fetching roads within 5 km...'
        : placement.placementState === 'awaiting_second'
          ? 'Left-click inside radius to place SECOND marker'
          : '';

  const sidebar = (
    <Sidebar
      center={center}
      firstMarker={firstMarker}
      secondMarker={secondMarker}
      graph={graph}
      graphLoading={graphLoading}
      graphError={graphError}
      algorithm={algorithm}
      setAlgorithm={setAlgorithm}
      canRun={Boolean(graph && startId && endId && !graphLoading)}
      isRunning={pathfinding.isRunning}
      run={pathfinding.run}
      pause={pathfinding.pause}
      resume={pathfinding.resume}
      reset={pathfinding.reset}
      jumpStart={() => pathfinding.jumpTo(0)}
      jumpEnd={() => pathfinding.jumpTo(Math.max(0, pathfinding.snapshots.length - 1))}
      clearFirst={clearFirst}
      clearSecond={clearSecond}
      speed={speed}
      setSpeed={setSpeed}
      stats={pathfinding.stats}
      osrm={osrm}
      osrmLoading={osrmLoading}
      osrmError={osrmError}
      startId={startId}
      endId={endId}
    />
  );

  return (
    <div className="app-container">
      {isMobile ? (
        <>
          <Button className="drawer-button" variant="contained" startIcon={<MenuIcon />} onClick={() => setDrawerOpen(true)}>
            Controls
          </Button>
          <SwipeableDrawer
            anchor="bottom"
            open={drawerOpen}
            onOpen={() => setDrawerOpen(true)}
            onClose={() => setDrawerOpen(false)}
            PaperProps={{ className: 'mobile-drawer' }}
          >
            {sidebar}
          </SwipeableDrawer>
        </>
      ) : (
        sidebar
      )}

      <main className="map-container">
        <div ref={mapContainerRef} className="map-canvas" />
        {!center && <div className="loading-overlay">Locating you...</div>}
        {center && !mapLoaded && !mapError && <div className="map-loading-chip">Loading map tiles...</div>}
        {mapError && <div className="map-error">Map error: {mapError}</div>}
        {placementText && <div className={`placement-chip ${placement.placementState}`}>{placementText}</div>}
        <div className="scrubber-overlay">
          <AlgorithmScrubber
            snapshots={pathfinding.snapshots}
            currentIndex={pathfinding.currentIndex}
            isRunning={pathfinding.isRunning}
            onChange={pathfinding.jumpTo}
            onToggle={() => (pathfinding.isRunning ? pathfinding.pause() : pathfinding.snapshots.length ? pathfinding.resume() : pathfinding.run())}
          />
        </div>
      </main>

      <Snackbar open={snackbar.open} autoHideDuration={3000} onClose={() => setSnackbar((value) => ({ ...value, open: false }))}>
        <Alert severity={snackbar.severity} variant="filled">{snackbar.message}</Alert>
      </Snackbar>
    </div>
  );
}

function edgeColor(state?: EdgeDisplayState): [number, number, number, number] {
  if (state === 'path') return [251, 146, 60, 255];
  if (state === 'open') return [56, 189, 248, 210];
  if (state === 'closed') return [37, 99, 235, 185];
  return [0, 0, 0, 0];
}

function nodeColor(state: NodeDisplayState): [number, number, number, number] {
  if (state === 'start') return [59, 130, 246, 250];
  if (state === 'end') return [239, 68, 68, 250];
  if (state === 'path') return [251, 146, 60, 245];
  if (state === 'active') return [250, 204, 21, 245];
  if (state === 'preview') return [255, 255, 255, 245];
  if (state === 'open') return [56, 189, 248, 210];
  if (state === 'closed') return [148, 163, 184, 185];
  return [203, 213, 225, 120];
}

function makeCircle(center: Coordinate, radiusMeters: number): [number, number][] {
  const points: [number, number][] = [];
  const latRad = (center.lat * Math.PI) / 180;
  for (let i = 0; i <= 96; i += 1) {
    const angle = (i / 96) * Math.PI * 2;
    const lat = center.lat + (radiusMeters / 111320) * Math.sin(angle);
    const lng = center.lng + (radiusMeters / (111320 * Math.cos(latRad))) * Math.cos(angle);
    points.push([lng, lat]);
  }
  return points;
}
