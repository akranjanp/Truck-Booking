'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Power, Globe, PhoneCall, AlertTriangle, Navigation, CheckCircle2,
  MapPin, Truck, Camera, ArrowLeft, Clock, IndianRupee
} from 'lucide-react';
import { apiFetch, formatINR, formatWeight, getSocket, getStoredUser, setAuth } from '@/lib/api';
import { driverText, type Lang } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import type { Booking, User } from '@/lib/types';

export default function DriverApp() {
  const [user, setUser] = useState<User | null>(null);
  const [lang, setLang] = useState<Lang>('hi'); // Default Hindi-friendly for Indian drivers!
  const [isOnline, setIsOnline] = useState(true);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [otpInput, setOtpInput] = useState('');
  const [podName, setPodName] = useState('');
  const [podPhone, setPodPhone] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [podPhoto, setPodPhoto] = useState('');
  const [waitSecs, setWaitSecs] = useState(0);
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);

  const t = driverText[lang];

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadTrips = useCallback(async () => {
    const u = getStoredUser();
    if (!u || !['driver', 'admin'].includes(u.role)) return;
    const res = await apiFetch<{ bookings: Booking[] }>('/bookings?scope=all');
    setBookings(res.bookings);
  }, []);

  useEffect(() => {
    const existing = getStoredUser();
    if (existing) {
      setUser(existing);
      setIsOnline(Boolean(existing.is_online));
      if (existing.language === 'en' || existing.language === 'hi') setLang(existing.language);
    }
    loadTrips();
  }, [loadTrips]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socket.emit('join', { userId: user.id, role: user.role });
    socket.on('booking:new_load', () => { loadTrips(); flash(t.newLoad); });
    socket.on('booking:updated', loadTrips);
    return () => {
      socket.off('booking:new_load');
      socket.off('booking:updated', loadTrips);
    };
  }, [user, loadTrips, t.newLoad]);

  const activeTrip = bookings.find(
    (b) => b.driver_id === user?.id && !['delivered', 'cancelled'].includes(b.status)
  );
  const incomingLoad = isOnline
    ? bookings.find((b) => b.status === 'pending' && !skippedIds.includes(b.id))
    : undefined;
  const completedCount = bookings.filter((b) => b.driver_id === user?.id && b.status === 'delivered').length;
  const todayEarned = bookings
    .filter((b) => b.driver_id === user?.id && b.status === 'delivered')
    .reduce((acc, b) => acc + Number(b.owner_payout || 0), 0) + (activeTrip ? Math.round(Number(activeTrip.owner_payout || 0) * 0.2) : 0);

  // Live waiting/detention stopwatch when driver is at pickup
  useEffect(() => {
    if (!activeTrip?.arrived_pickup_at || !['arrived_pickup', 'loading'].includes(activeTrip.status)) {
      setWaitSecs(0);
      return;
    }
    const calc = () => {
      setWaitSecs(Math.max(0, Math.floor((Date.now() - new Date(activeTrip.arrived_pickup_at!).getTime()) / 1000)));
    };
    calc();
    const id = setInterval(calc, 1000);
    return () => clearInterval(id);
  }, [activeTrip?.arrived_pickup_at, activeTrip?.status]);

  const demoLoginDriver = async () => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role: 'driver' }),
    });
    setAuth(res.token, res.user);
    setUser(res.user);
    setIsOnline(true);
    loadTrips();
  };

  const toggleOnline = async () => {
    const next = !isOnline;
    setIsOnline(next);
    if (user) {
      await apiFetch('/auth/profile', { method: 'PATCH', body: JSON.stringify({ is_online: next ? 1 : 0 }) }).catch(() => {});
    }
    flash(next ? t.onlineHint : t.offlineHint);
  };

  const switchLang = async () => {
    const next: Lang = lang === 'hi' ? 'en' : 'hi';
    setLang(next);
    if (user) {
      await apiFetch('/auth/profile', { method: 'PATCH', body: JSON.stringify({ language: next }) }).catch(() => {});
    }
  };

  const acceptIncoming = async (bookingId: string) => {
    setBusy(true);
    try {
      await apiFetch(`/bookings/${bookingId}/accept`, { method: 'POST' });
      await loadTrips();
      flash(lang === 'hi' ? 'ट्रिप स्वीकार हो गई!' : 'Trip accepted!');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const advanceTrip = async (status: string) => {
    if (!activeTrip) return;
    setBusy(true);
    try {
      await apiFetch(`/bookings/${activeTrip.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          otp: status === 'in_transit' ? otpInput : undefined,
          podReceiverName: status === 'delivered' ? podName || activeTrip.consignee_name : undefined,
          podReceiverPhone: status === 'delivered' ? podPhone || activeTrip.consignee_phone : undefined,
          podNotes: status === 'delivered' ? podNotes : undefined,
          podImageData: status === 'delivered' ? podPhoto || undefined : undefined,
        }),
      });
      setOtpInput('');
      await loadTrips();
      if (status === 'delivered') flash(t.completedBanner);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const pingLiveLocation = async () => {
    if (!activeTrip) return;
    await apiFetch(`/bookings/${activeTrip.id}/location`, {
      method: 'POST',
      body: JSON.stringify({ progressPct: Math.min(90, Number(activeTrip.progress_pct || 35) + 15) }),
    });
    loadTrips();
    flash(lang === 'hi' ? 'लाइव लोकेशन अपडेट हो गई' : 'GPS location updated!');
  };

  const handlePodUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPodPhoto(String(reader.result));
    reader.readAsDataURL(file);
  };

  const fmtTimer = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-start py-0 sm:py-6 px-0 sm:px-4">
      {/* Cab-App Mobile Frame */}
      <div className="w-full max-w-[440px] min-h-screen sm:min-h-[820px] bg-slate-50 sm:rounded-[36px] sm:border-[6px] sm:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Driver App Bar */}
        <header className="bg-navy-900 text-white px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Link href="/" className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center hover:bg-white/20">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="font-extrabold text-base leading-tight flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-brand-500" /> TruckBharat
              </div>
              <div className="text-[11px] text-slate-300 font-semibold">{t.appTitle}</div>
            </div>
          </div>

          <button
            onClick={switchLang}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-xs font-extrabold shadow-md"
          >
            <Globe className="w-4 h-4" />
            {lang === 'hi' ? 'EN / हिं' : 'हिं / EN'}
          </button>
        </header>

        {toast && (
          <div className="mx-4 mt-3 bg-navy-900 text-white px-4 py-2.5 rounded-2xl text-xs font-bold text-center shadow-lg">
            {toast}
          </div>
        )}

        <main className="flex-1 p-4 space-y-4 overflow-y-auto">
          {!user || !['driver', 'admin'].includes(user.role) ? (
            <div className="bg-white rounded-3xl p-6 text-center shadow-md border border-slate-200 space-y-4 mt-8">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <Truck className="w-9 h-9" />
              </div>
              <h2 className="text-xl font-extrabold text-navy-900">
                {lang === 'hi' ? 'ड्राइवर पार्टनर ऐप' : 'Driver Partner App'}
              </h2>
              <p className="text-xs text-slate-600">
                {lang === 'hi'
                  ? 'आसान हिंदी व इंग्लिश में बुकिंग देखें, स्वीकार करें और ट्रिप पूरी करें।'
                  : 'Simple cab-style interface for Indian truck drivers.'}
              </p>
              <button
                onClick={demoLoginDriver}
                className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow-lg"
              >
                {lang === 'hi' ? 'डेमो ड्राइवर लॉगिन (रमेश यादव)' : 'One-Click Driver Demo Login'}
              </button>
            </div>
          ) : (
            <>
              {/* BIG DUTY ON / OFF SWITCH */}
              <button
                onClick={toggleOnline}
                className={`w-full rounded-3xl p-4 flex items-center justify-between text-white shadow-lg transition ${
                  isOnline ? 'bg-gradient-to-r from-emerald-600 to-teal-600' : 'bg-gradient-to-r from-rose-600 to-red-700'
                }`}
              >
                <div className="flex items-center gap-3 text-left">
                  <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
                    <Power className="w-7 h-7" strokeWidth={2.8} />
                  </div>
                  <div>
                    <div className="text-xl font-extrabold tracking-wide">{isOnline ? t.online : t.offline}</div>
                    <div className="text-xs text-white/90">{isOnline ? t.onlineHint : t.offlineHint}</div>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-full bg-white text-slate-900 text-xs font-extrabold">
                  {isOnline ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Earnings Strip */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm">
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <IndianRupee className="w-3.5 h-3.5 text-emerald-600" /> {t.todayEarnings}
                  </div>
                  <div className="text-2xl font-extrabold text-navy-900 mt-0.5 tabular-nums">{formatINR(todayEarned)}</div>
                </div>
                <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-sm">
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-600" /> {t.totalTrips}
                  </div>
                  <div className="text-2xl font-extrabold text-navy-900 mt-0.5">{Number(user.total_trips || 0) + completedCount}</div>
                </div>
              </div>

              {/* INCOMING BOOKING ALERT CARD (Ola/Uber/Porter Partner Style) */}
              {incomingLoad && !activeTrip && (
                <div className="bg-navy-900 text-white rounded-3xl p-5 shadow-2xl border-2 border-brand-500 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full bg-brand-600 text-[11px] font-extrabold uppercase tracking-wider animate-pulse">
                      {t.newLoad}
                    </span>
                    <span className="text-xs text-slate-300 font-bold">{incomingLoad.distance_km} km</span>
                  </div>

                  <div className="text-center py-1">
                    <div className="text-xs text-slate-300">{t.payout}</div>
                    <div className="text-4xl font-extrabold text-emerald-400 tabular-nums mt-0.5">
                      {formatINR(incomingLoad.owner_payout)}
                    </div>
                  </div>

                  <div className="bg-white/10 rounded-2xl p-3.5 space-y-2.5 text-sm">
                    <div className="flex items-start gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-emerald-400 mt-1 shrink-0" />
                      <div>
                        <div className="text-[10px] uppercase text-slate-300">{t.pickup}</div>
                        <div className="font-extrabold">{incomingLoad.pickup_city}</div>
                        <div className="text-xs text-slate-300">{incomingLoad.pickup_address}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="w-3 h-3 rounded-full bg-rose-400 mt-1 shrink-0" />
                      <div>
                        <div className="text-[10px] uppercase text-slate-300">{t.drop}</div>
                        <div className="font-extrabold">{incomingLoad.drop_city}</div>
                        <div className="text-xs text-slate-300">{incomingLoad.drop_address}</div>
                      </div>
                    </div>
                    <div className="text-xs text-brand-300 font-bold pt-1 border-t border-white/10">
                      {incomingLoad.vehicle_type_name} • {formatWeight(incomingLoad.cargo_weight_kg)} • {incomingLoad.cargo_type}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      onClick={() => setSkippedIds([...skippedIds, incomingLoad.id])}
                      className="py-4 rounded-2xl bg-rose-600/90 hover:bg-rose-600 font-extrabold text-sm"
                    >
                      {t.reject}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => acceptIncoming(incomingLoad.id)}
                      className="col-span-2 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-navy-950 font-extrabold text-base shadow-lg"
                    >
                      {t.accept}
                    </button>
                  </div>
                </div>
              )}

              {/* ACTIVE TRIP — BIG STEP-BY-STEP BUTTON */}
              {activeTrip ? (
                <div className="bg-white rounded-3xl p-5 border-2 border-brand-200 shadow-lg space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-navy-900">{activeTrip.booking_code}</span>
                    <StatusBadge status={activeTrip.status} lang={lang} />
                  </div>

                  <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-navy-900">
                      <MapPin className="w-4 h-4 text-emerald-600" /> {activeTrip.pickup_city} → {activeTrip.drop_city}
                    </div>
                    <div className="text-xs text-slate-600">
                      {activeTrip.pickup_address} → {activeTrip.drop_address}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200">
                      <span>{activeTrip.distance_km} km • {formatWeight(activeTrip.cargo_weight_kg)}</span>
                      <span className="text-base font-extrabold text-emerald-700">{formatINR(activeTrip.owner_payout)}</span>
                    </div>
                  </div>

                  {/* Quick Call / Navigate / SOS Bar */}
                  <div className="grid grid-cols-3 gap-2">
                    <a href={`tel:${activeTrip.customer_phone}`} className="py-2.5 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold flex flex-col items-center gap-1">
                      <PhoneCall className="w-4 h-4" /> {t.callCustomer}
                    </a>
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(activeTrip.pickup_city)}&destination=${encodeURIComponent(activeTrip.drop_city)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex flex-col items-center gap-1"
                    >
                      <Navigation className="w-4 h-4" /> {t.navigate}
                    </a>
                    <a href="tel:112" className="py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex flex-col items-center gap-1">
                      <AlertTriangle className="w-4 h-4" /> {t.sos}
                    </a>
                  </div>

                  {/* Live Waiting / Detention Timer */}
                  {['arrived_pickup', 'loading'].includes(activeTrip.status) && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-center">
                      <div className="text-xs font-bold text-amber-800 flex items-center justify-center gap-1">
                        <Clock className="w-4 h-4" /> {t.waitingTimer}
                      </div>
                      <div className="text-3xl font-extrabold text-amber-900 tabular-nums mt-0.5">{fmtTimer(waitSecs)}</div>
                      <div className="text-[11px] text-amber-700">{t.detentionNote}</div>
                    </div>
                  )}

                  {/* Step Action Controls */}
                  {['accepted', 'assigned'].includes(activeTrip.status) && (
                    <button disabled={busy} onClick={() => advanceTrip('heading_to_pickup')} className="w-full py-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-base shadow-lg">
                      {t.stepHeading}
                    </button>
                  )}

                  {activeTrip.status === 'heading_to_pickup' && (
                    <button disabled={busy} onClick={() => advanceTrip('arrived_pickup')} className="w-full py-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-base shadow-lg">
                      {t.stepArrivedPickup}
                    </button>
                  )}

                  {['arrived_pickup', 'loading'].includes(activeTrip.status) && (
                    <div className="space-y-2.5">
                      <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3">
                        <label className="block text-xs font-bold text-orange-900 mb-1.5">
                          {t.enterOtp} ({t.demoOtpHint}: <span className="underline">{activeTrip.start_otp}</span>)
                        </label>
                        <input
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="0000"
                          className="w-full text-center text-2xl font-extrabold tracking-[0.4em] rounded-xl border border-orange-300 bg-white py-2.5"
                        />
                      </div>
                      <button disabled={busy} onClick={() => advanceTrip('in_transit')} className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow-lg">
                        {t.stepStartTrip}
                      </button>
                    </div>
                  )}

                  {activeTrip.status === 'in_transit' && (
                    <div className="space-y-2.5">
                      <div className="bg-slate-100 rounded-2xl p-3">
                        <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                          <span>{activeTrip.pickup_city}</span>
                          <span className="text-brand-600">{activeTrip.progress_pct}%</span>
                          <span>{activeTrip.drop_city}</span>
                        </div>
                        <div className="w-full h-3 bg-white rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${activeTrip.progress_pct}%` }} />
                        </div>
                      </div>
                      <button onClick={pingLiveLocation} className="w-full py-3 rounded-2xl bg-navy-900 text-white font-bold text-sm">
                        📍 {lang === 'hi' ? 'लाइव लोकेशन आगे बढ़ाएं (GPS)' : 'Update Live GPS Position'}
                      </button>
                      <button disabled={busy} onClick={() => advanceTrip('arrived_drop')} className="w-full py-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-base shadow-lg">
                        {t.stepArrivedDrop}
                      </button>
                    </div>
                  )}

                  {activeTrip.status === 'arrived_drop' && (
                    <div className="space-y-2.5 bg-teal-50 border border-teal-200 rounded-2xl p-3.5">
                      <input value={podName} onChange={(e) => setPodName(e.target.value)} placeholder={t.receiverName} className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2.5 text-sm font-semibold" />
                      <input value={podPhone} onChange={(e) => setPodPhone(e.target.value)} placeholder={t.receiverPhone} className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2.5 text-sm" />
                      <input value={podNotes} onChange={(e) => setPodNotes(e.target.value)} placeholder={t.podNotes} className="w-full rounded-xl border border-teal-300 bg-white px-3 py-2.5 text-sm" />
                      <label className="w-full py-2.5 rounded-xl bg-white border border-dashed border-teal-500 text-teal-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer">
                        <Camera className="w-4 h-4" /> {podPhoto ? 'POD Photo Attached ✓' : t.podPhoto}
                        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePodUpload} />
                      </label>
                      <button disabled={busy} onClick={() => advanceTrip('delivered')} className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow-lg">
                        {t.stepComplete}
                      </button>
                    </div>
                  )}
                </div>
              ) : !incomingLoad ? (
                <div className="bg-white rounded-3xl p-8 text-center border border-slate-200">
                  <Truck className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <div className="font-extrabold text-navy-900">{t.noTrips}</div>
                  <p className="text-xs text-slate-500 mt-1">{t.noTripsSub}</p>
                </div>
              ) : null}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
