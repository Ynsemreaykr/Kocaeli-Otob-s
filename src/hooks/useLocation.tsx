'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LatLng } from '@/lib/types';

type GeoStatus = 'idle' | 'prompt' | 'locating' | 'granted' | 'denied' | 'unavailable';
interface GeoCtx {
  position: (LatLng & { accuracy: number }) | null;
  status: GeoStatus;
  request: () => void;
}
const Ctx = createContext<GeoCtx>({ position: null, status: 'idle', request: () => {} });

/** Tek bir konum izleyicisi; izin yalnızca tarayıcı istemiyle alınır. */
export function LocationProvider({ children }: { children: ReactNode }) {
  const [position, setPosition] = useState<GeoCtx['position']>(null);
  const [status, setStatus] = useState<GeoStatus>('idle');
  const watchId = useRef<number | null>(null);

  const request = useCallback(() => {
    if (!('geolocation' in navigator)) return setStatus('unavailable');
    if (watchId.current != null) return;
    setStatus('locating');
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
        setStatus('granted');
      },
      (err) => {
        setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
        if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    );
  }, []);

  useEffect(() => {
    // İzin daha önce verildiyse otomatik başlat; aksi halde kullanıcı butona basınca sorulur.
    navigator.permissions?.query({ name: 'geolocation' as PermissionName }).then((p) => {
      if (p.state === 'granted') request();
      else setStatus(p.state === 'denied' ? 'denied' : 'prompt');
    }).catch(() => setStatus('prompt'));
    return () => { if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current); };
  }, [request]);

  return <Ctx.Provider value={{ position, status, request }}>{children}</Ctx.Provider>;
}

export const useLocation = () => useContext(Ctx);
