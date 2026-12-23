'use client';

import { useEffect, useRef } from 'react';

interface LiveMapProps {
  pickupLat: number;
  pickupLng: number;
  pickupLabel: string;
  dropLat: number;
  dropLng: number;
  dropLabel: string;
  currentLat?: number;
  currentLng?: number;
  progressPct?: number;
  height?: string;
}

export function LiveMap({
  pickupLat,
  pickupLng,
  pickupLabel,
  dropLat,
  dropLng,
  dropLabel,
  currentLat,
  currentLng,
  progressPct = 0,
  height = '320px',
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<unknown>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      if (!containerRef.current) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, { zoomControl: true, scrollWheelZoom: false });
      mapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
      }).addTo(map);

      const start: [number, number] = [pickupLat, pickupLng];
      const end: [number, number] = [dropLat, dropLng];
      const cur: [number, number] = [
        currentLat ?? pickupLat + (dropLat - pickupLat) * (progressPct / 100),
        currentLng ?? pickupLng + (dropLng - pickupLng) * (progressPct / 100),
      ];

      // Route polyline
      L.polyline([start, end], { color: '#94a3b8', weight: 4, dashArray: '8 8' }).addTo(map);
      L.polyline([start, cur], { color: '#ea580c', weight: 5 }).addTo(map);

      const pickupIcon = L.divIcon({
        html: `<div style="width:18px;height:18px;border-radius:999px;background:#16a34a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>`,
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const dropIcon = L.divIcon({
        html: `<div style="width:18px;height:18px;border-radius:999px;background:#dc2626;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>`,
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const truckIcon = L.divIcon({
        html: `<div style="width:36px;height:36px;border-radius:12px;background:#0b1528;border:2.5px solid #ea580c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 4px 12px rgba(0,0,0,.35)">🚚</div>`,
        className: '',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      L.marker(start, { icon: pickupIcon }).addTo(map).bindPopup(`<b>Pickup:</b> ${pickupLabel}`);
      L.marker(end, { icon: dropIcon }).addTo(map).bindPopup(`<b>Drop:</b> ${dropLabel}`);
      L.marker(cur, { icon: truckIcon }).addTo(map).bindPopup(`<b>Live Truck</b> (${progressPct}% complete)`);

      const bounds = L.latLngBounds([start, end, cur]);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 12 });
    }

    render();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }
    };
  }, [pickupLat, pickupLng, dropLat, dropLng, currentLat, currentLng, progressPct, pickupLabel, dropLabel]);

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100"
    />
  );
}
