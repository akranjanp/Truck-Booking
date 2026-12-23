'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { PhoneCall, Navigation, Truck, ArrowLeft, Search } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LiveMap } from '@/components/LiveMap';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatWeight, getSocket } from '@/lib/api';
import type { Booking } from '@/lib/types';

export default function TrackTripPage() {
  const params = useParams();
  const code = String(params.code || 'TB-2026-1001');
  const [searchCode, setSearchCode] = useState(code);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [brandName, setBrandName] = useState('TruckBharat');
  const [error, setError] = useState('');

  const loadTracking = async (lookup: string) => {
    setError('');
    try {
      const res = await apiFetch<{ booking: Booking; brand_name: string }>(`/public/track/${encodeURIComponent(lookup)}`);
      setBooking(res.booking);
      setBrandName(res.brand_name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tracking ID not found');
      setBooking(null);
    }
  };

  useEffect(() => {
    loadTracking(code);
    const socket = getSocket();
    socket.emit('join', { trackCode: code });
    const handler = (updated: Booking) => {
      if (updated.booking_code === code || updated.lr_number === code) {
        setBooking((prev) => ({ ...(prev || updated), ...updated }));
      }
    };
    socket.on('booking:updated', handler);
    socket.on('booking:location', handler);
    return () => {
      socket.off('booking:updated', handler);
      socket.off('booking:location', handler);
    };
  }, [code]);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar brandName={brandName} />
      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link href="/" className="text-xs font-bold text-brand-600 inline-flex items-center gap-1 mb-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </Link>
            <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2">
              <Navigation className="w-6 h-6 text-brand-600" /> Live Shipment Tracking
            </h1>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadTracking(searchCode.trim());
            }}
            className="flex gap-2"
          >
            <input
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="TB-2026-1001"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold"
            />
            <button className="px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-bold inline-flex items-center gap-1.5">
              <Search className="w-4 h-4" /> Track
            </button>
          </form>
        </div>

        {error && <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-700 font-semibold">{error}</div>}

        {booking && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-3xl p-4 border border-slate-200 shadow-sm">
              <LiveMap
                pickupLat={Number(booking.pickup_lat || 19.2968)}
                pickupLng={Number(booking.pickup_lng || 73.0631)}
                pickupLabel={`${booking.pickup_city} — ${booking.pickup_address}`}
                dropLat={Number(booking.drop_lat || 18.7606)}
                dropLng={Number(booking.drop_lng || 73.8636)}
                dropLabel={`${booking.drop_city} — ${booking.drop_address}`}
                currentLat={booking.current_lat ? Number(booking.current_lat) : undefined}
                currentLng={booking.current_lng ? Number(booking.current_lng) : undefined}
                progressPct={Number(booking.progress_pct || 0)}
                height="400px"
              />
              <div className="mt-4 px-2">
                <div className="flex justify-between text-xs font-bold text-slate-600 mb-1.5">
                  <span>{booking.pickup_city}</span>
                  <span className="text-brand-600">{booking.progress_pct}% Journey Completed</span>
                  <span>{booking.drop_city}</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-brand-600 rounded-full transition-all duration-500" style={{ width: `${booking.progress_pct}%` }} />
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">Booking ID</span>
                  <StatusBadge status={booking.status} />
                </div>
                <div className="text-xl font-extrabold text-navy-900">{booking.booking_code}</div>
                <div className="text-xs text-slate-500">LR: {booking.lr_number}</div>
                <hr className="border-slate-100" />
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between"><span className="text-slate-500">Truck</span><span className="font-bold">{booking.vehicle_type_name}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Reg No</span><span className="font-bold">{booking.vehicle_reg_no || 'Pending'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cargo</span><span className="font-semibold">{booking.cargo_type}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Weight</span><span className="font-semibold">{formatWeight(booking.cargo_weight_kg)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Distance</span><span className="font-semibold">{booking.distance_km} km</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Updated</span><span className="font-semibold">{formatDateTime(booking.updated_at)}</span></div>
                </div>
                {booking.driver_name && (
                  <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1"><Truck className="w-3 h-3" /> Assigned Driver</div>
                      <div className="text-sm font-bold text-navy-900">{booking.driver_name}</div>
                    </div>
                    <a href={`tel:${booking.driver_phone}`} className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                      <PhoneCall className="w-4 h-4" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
