import { useEffect, useState } from 'react';
import { Coordinate, RoadGraph } from '../types';
import { fetchRoadGraph } from '../lib/overpass';

export function useRoadGraph(firstMarker: Coordinate | null) {
  const [graph, setGraph] = useState<RoadGraph | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firstMarker) {
      setGraph(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setGraph(null);

    fetchRoadGraph(firstMarker, controller.signal)
      .then((nextGraph) => setGraph(nextGraph))
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setError((err as Error).message || 'Could not fetch OSM roads');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [firstMarker?.lat, firstMarker?.lng]);

  return { graph, loading, error };
}
