import { useEffect, useRef, useState } from 'react';
import { Coordinate } from '../types';
import { RVCE_CENTER } from '../lib/geo';

export type GeolocationStatus = 'loading' | 'granted' | 'denied' | 'unsupported' | 'insecure';

export function useGeolocation() {
  const [center, setCenter] = useState<Coordinate | null>(null);
  const [status, setStatus] = useState<GeolocationStatus>('loading');
  const resolvedCenterRef = useRef<Coordinate | null>(null);

  useEffect(() => {
    let completed = false;
    const finish = (nextCenter: Coordinate, nextStatus: GeolocationStatus) => {
      if (completed) return;
      completed = true;
      resolvedCenterRef.current = nextCenter;
      setCenter(nextCenter);
      setStatus(nextStatus);
    };

    const timeout = window.setTimeout(() => finish(RVCE_CENTER, 'denied'), 5000);

    if (!window.isSecureContext) {
      window.clearTimeout(timeout);
      finish(RVCE_CENTER, 'insecure');
      return;
    }

    if (!navigator.geolocation) {
      window.clearTimeout(timeout);
      finish(RVCE_CENTER, 'unsupported');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        window.clearTimeout(timeout);
        finish({ lat: position.coords.latitude, lng: position.coords.longitude }, 'granted');
      },
      () => {
        window.clearTimeout(timeout);
        finish(RVCE_CENTER, 'denied');
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 }
    );

    return () => window.clearTimeout(timeout);
  }, []);

  return { center, status, resolvedCenterRef };
}
