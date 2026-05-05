import { useEffect, useState } from 'react';
import { Coordinate, OsrmResult } from '../types';
import { fetchOsrmRoute } from '../lib/osrm';

export function useOsrmComparison(start: Coordinate | null, end: Coordinate | null) {
  const [result, setResult] = useState<OsrmResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!start || !end) {
      setResult(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchOsrmRoute(start, end, controller.signal)
      .then(setResult)
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') setError((err as Error).message || 'OSRM route failed');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [start?.lat, start?.lng, end?.lat, end?.lng]);

  return { result, loading, error };
}
