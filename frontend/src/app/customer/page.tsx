'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Truck, Plus, MapPin, FileText, Receipt, Wallet, Navigation,
  CheckCircle2, AlertTriangle, Tag, Star, LifeBuoy, ExternalLink, RefreshCw
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LiveMap } from '@/components/LiveMap';
import { LRInvoiceModal } from '@/components/LRInvoiceModal';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch, clearAuth, formatDateTime, formatINR, formatWeight, getSocket, getStoredUser, setAuth } from '@/lib/api';
import type { Booking, BootstrapData, QuoteResult, User } from '@/lib/types';

export default function CustomerPortal() {
  const [user, setUser] = useState<User | null>(null);
  const [boot, setBoot] = useState<BootstrapData | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [walletBal, setWalletBal] = useState(0);
  const [tab, setTab] = useState<'book' | 'trips' | 'wallet' | 'support'>('trips');
  const [selected, setSelected] = useState<Booking | null>(null);
  const [docModal, setDocModal] = useState<{ booking: Booking; mode: 'lr' | 'invoice' } | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  // Booking form state
  const [pickupCity, setPickupCity] = useState('Mumbai');
  const [pickupAddress, setPickupAddress] = useState('Bhiwandi Logistics Park, Gate 2');
  const [dropCity, setDropCity] = useState('Pune');
  const [dropAddress, setDropAddress] = useState('Chakan MIDC Phase 2');
  const [vehicleTypeId, setVehicleTypeId] = useState('vt-20ft');
  const [cargoType, setCargoType] = useState('FMCG & Packaged Goods');
  const [cargoWeightKg, setCargoWeightKg] = useState(4500);
  const [cargoValue, setCargoValue] = useState(125000);
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [gstMode, setGstMode] = useState<'rcm_5' | 'forward_18' | 'exempt'>('rcm_5');
  const [bookingMode, setBookingMode] = useState<'instant' | 'bidding'>('instant');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'advance_balance' | 'cod' | 'wallet'>('upi');
  const [loadingHelpers, setLoadingHelpers] = useState(1);
  const [promoCode, setPromoCode] = useState('FIRST500');
  const [consigneeName, setConsigneeName] = useState('Deccan Retail Depot');
  const [consigneePhone, setConsigneePhone] = useState('9822211144');
  const [notes, setNotes] = useState('');
  const [quote, setQuote] = useState<QuoteResult | null>(null);

  // Wallet & ticket forms
  const [topupAmt, setTopupAmt] = useState(5000);
  const [ticketSub, setTicketSub] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadData = useCallback(async () => {
    try {
      const b = await apiFetch<BootstrapData>('/public/bootstrap');
      setBoot(b);
      if (b.settings?.default_gst_mode) setGstMode(b.settings.default_gst_mode);

      const u = getStoredUser();
      if (!u) return;
      const [bkRes, wRes] = await Promise.all([
        apiFetch<{ bookings: Booking[] }>('/bookings'),
        apiFetch<{ wallet: { wallet_balance: number } }>('/fleet/wallet'),
      ]);
      setBookings(bkRes.bookings);
      setWalletBal(Number(wRes.wallet?.wallet_balance || 0));
      setSelected((prev) => {
        if (!prev) return bkRes.bookings[0] || null;
        return bkRes.bookings.find((x) => x.id === prev.id) || bkRes.bookings[0] || null;
      });
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    // Pre-fill from home estimator query string if present
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('pickup')) {
      setPickupCity(sp.get('pickup')!);
      setTab('book');
    }
    if (sp.get('drop')) setDropCity(sp.get('drop')!);
    if (sp.get('vehicle')) setVehicleTypeId(sp.get('vehicle')!);
    if (sp.get('helpers')) setLoadingHelpers(Number(sp.get('helpers')));
    if (sp.get('promo')) setPromoCode(sp.get('promo')!);

    const existing = getStoredUser();
    setUser(existing);
    loadData();
  }, [loadData]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socket.emit('join', { userId: user.id, role: user.role });
    const onUpdate = () => loadData();
    socket.on('booking:updated', onUpdate);
    socket.on('booking:location', onUpdate);
    socket.on('booking:bid_placed', onUpdate);
    return () => {
      socket.off('booking:updated', onUpdate);
      socket.off('booking:location', onUpdate);
      socket.off('booking:bid_placed', onUpdate);
    };
  }, [user, loadData]);

  // Live quote preview
  useEffect(() => {
    if (!boot) return;
    const t = setTimeout(() => {
      apiFetch<{ quote: QuoteResult }>('/public/quote', {
        method: 'POST',
        body: JSON.stringify({
          pickupCity, dropCity, vehicleTypeId, loadingHelpers,
          promoCode: promoCode || undefined, gstMode, cargoValue,
        }),
      })
        .then((r) => setQuote(r.quote))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [boot, pickupCity, dropCity, vehicleTypeId, loadingHelpers, promoCode, gstMode, cargoValue]);

  const demoLoginCustomer = async () => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role: 'customer' }),
    });
    setAuth(res.token, res.user);
    setUser(res.user);
    loadData();
    flash('Logged in as demo Customer (Ankit Agarwal)');
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await demoLoginCustomer();
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ booking: Booking }>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          vehicleTypeId, pickupCity, pickupAddress, dropCity, dropAddress,
          cargoType, cargoWeightKg: Number(cargoWeightKg), cargoValue: Number(cargoValue),
          ewayBillNo: ewayBillNo || undefined, gstMode, bookingMode, paymentMethod,
          loadingHelpers, promoCode: promoCode || undefined,
          consigneeName, consigneePhone, notes,
        }),
      });
      await loadData();
      setSelected(res.booking);
      setTab('trips');
      flash(`Booking ${res.booking.booking_code} created! OTP: ${res.booking.start_otp}`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setLoading(false);
    }
  };

  const acceptBid = async (bookingId: string, bidId: string) => {
    try {
      await apiFetch(`/bookings/${bookingId}/bids/${bidId}/accept`, { method: 'POST' });
      await loadData();
      flash('Bid accepted! Truck owner notified immediately.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not accept bid');
    }
  };

  const handleTopup = async () => {
    const res = await apiFetch<{ wallet_balance: number }>('/fleet/wallet/topup', {
      method: 'POST',
      body: JSON.stringify({ amount: topupAmt }),
    });
    setWalletBal(res.wallet_balance);
    flash(`Added ${formatINR(topupAmt)} to wallet!`);
  };

  const handleTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/fleet/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject: ticketSub, description: ticketDesc, booking_id: selected?.id }),
    });
    setTicketSub('');
    setTicketDesc('');
    flash('Support ticket raised! Our team will respond shortly.');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar
        brandName={boot?.settings?.brand_name || 'TruckBharat'}
        user={user}
        onLogout={() => { clearAuth(); setUser(null); setBookings([]); }}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-navy-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-brand-500/40 text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {!user && (
          <div className="bg-navy-900 text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div>
              <h2 className="text-xl font-extrabold">Customer Truck Booking Portal</h2>
              <p className="text-xs text-slate-300 mt-1">
                Book instant or bidding loads, track trucks live, and download Digital LR & GST Invoices.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={demoLoginCustomer} className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 font-bold text-sm">
                One-Click Demo Customer Login
              </button>
              <Link href="/login" className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm">
                Login
              </Link>
            </div>
          </div>
        )}

        {/* Portal Header & Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-navy-900">
              {user ? `Welcome, ${user.name}` : 'Shipper Dashboard'}
            </h1>
            <p className="text-xs text-slate-500">
              {user?.company_name || 'Agarwal Steel & Traders'} • Wallet: <strong className="text-emerald-700">{formatINR(walletBal)}</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              ['book', 'New Booking', Plus],
              ['trips', `My Trips (${bookings.length})`, Truck],
              ['wallet', 'Wallet', Wallet],
              ['support', 'Support', LifeBuoy],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                  tab === id ? 'bg-navy-900 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: NEW BOOKING WIZARD */}
        {tab === 'book' && (
          <form onSubmit={handleCreateBooking} className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
              <h2 className="text-lg font-extrabold text-navy-900">Book a Truck in India</h2>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Pickup City</label>
                  <select value={pickupCity} onChange={(e) => setPickupCity(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    {(boot?.cities || []).map((c) => <option key={c.id} value={c.name}>{c.name} ({c.state})</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Drop City</label>
                  <select value={dropCity} onChange={(e) => setDropCity(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    {(boot?.cities || []).map((c) => <option key={c.id} value={c.name}>{c.name} ({c.state})</option>)}
                  </select>
                </div>
                <input required value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Pickup Warehouse / Full Address" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                <input required value={dropAddress} onChange={(e) => setDropAddress(e.target.value)} placeholder="Drop Warehouse / Full Address" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-600 block mb-1">Select Truck Type</label>
                  <select value={vehicleTypeId} onChange={(e) => setVehicleTypeId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    {(boot?.vehicleTypes || []).map((vt) => (
                      <option key={vt.id} value={vt.id}>{vt.name} — {formatWeight(vt.capacity_kg)} ({vt.dimensions_ft})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Loading Helpers</label>
                  <select value={loadingHelpers} onChange={(e) => setLoadingHelpers(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} Helper{n === 1 ? '' : 's'}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Cargo / Material</label>
                  <input required value={cargoType} onChange={(e) => setCargoType(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Weight (kg)</label>
                  <input type="number" required min={50} value={cargoWeightKg} onChange={(e) => setCargoWeightKg(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold" />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Declared Value (₹)</label>
                  <input type="number" min={0} value={cargoValue} onChange={(e) => setCargoValue(Number(e.target.value))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold" />
                </div>
              </div>

              {cargoValue > (boot?.settings?.eway_bill_threshold || 50000) && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2 text-amber-800 text-xs font-bold flex-1">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    E-Way Bill recommended (Cargo value &gt; {formatINR(boot?.settings?.eway_bill_threshold || 50000)})
                  </div>
                  <input
                    value={ewayBillNo}
                    onChange={(e) => setEwayBillNo(e.target.value)}
                    placeholder="12-digit E-Way Bill No"
                    className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold w-full sm:w-52"
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <input value={consigneeName} onChange={(e) => setConsigneeName(e.target.value)} placeholder="Consignee (Receiver) Name" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
                <input value={consigneePhone} onChange={(e) => setConsigneePhone(e.target.value)} placeholder="Receiver Phone" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Booking Mode</label>
                  <select value={bookingMode} onChange={(e) => setBookingMode(e.target.value as 'instant' | 'bidding')} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    <option value="instant">Instant Fixed Rate</option>
                    <option value="bidding">Open for Fleet Bids</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">GST Mode (SAC 996511)</label>
                  <select value={gstMode} onChange={(e) => setGstMode(e.target.value as 'rcm_5' | 'forward_18' | 'exempt')} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    <option value="rcm_5">5% RCM (Default GTA)</option>
                    <option value="forward_18">18% Forward (ITC)</option>
                    <option value="exempt">Exempt</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Payment Mode</label>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'upi' | 'advance_balance' | 'cod' | 'wallet')} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-semibold">
                    <option value="upi">UPI / Online (Instant)</option>
                    <option value="advance_balance">Advance (30%) + Balance</option>
                    <option value="cod">Cash / To-Pay on Delivery</option>
                    <option value="wallet">Wallet ({formatINR(walletBal)})</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="Promo Code (e.g. FIRST500)" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold uppercase" />
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Special instructions (tarpaulin, gate pass...)" className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
              </div>
            </div>

            {/* Fare Summary Column */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-navy-900 text-white rounded-3xl p-6 shadow-xl sticky top-24 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-base">Transparent Fare Summary</h3>
                  <Tag className="w-4 h-4 text-brand-400" />
                </div>
                {quote ? (
                  <div className="space-y-2.5 text-xs tabular-nums">
                    <div className="flex justify-between text-slate-300"><span>Route Distance</span><strong className="text-white">{quote.distanceKm} km (~{quote.estimatedHours}h)</strong></div>
                    <div className="flex justify-between text-slate-300"><span>Base Fare</span><span className="text-white">{formatINR(quote.baseFare)}</span></div>
                    <div className="flex justify-between text-slate-300"><span>Distance Charge</span><span className="text-white">{formatINR(quote.distanceCharge)}</span></div>
                    <div className="flex justify-between text-slate-300"><span>Loading Helpers ({loadingHelpers})</span><span className="text-white">{formatINR(quote.loadingCharge)}</span></div>
                    <div className="flex justify-between text-slate-300"><span>Est. Highway Tolls</span><span className="text-white">{formatINR(quote.tollEstimate)}</span></div>
                    {quote.surgeAmount > 0 && <div className="flex justify-between text-amber-300"><span>Surge ({quote.surgeMultiplier}x)</span><span>+{formatINR(quote.surgeAmount)}</span></div>}
                    {quote.discountAmount > 0 && <div className="flex justify-between text-emerald-400 font-bold"><span>Promo ({quote.promoApplied})</span><span>-{formatINR(quote.discountAmount)}</span></div>}
                    <div className="border-t border-white/10 pt-2 flex justify-between text-slate-200 font-semibold"><span>Taxable Subtotal</span><span>{formatINR(quote.subtotal)}</span></div>
                    <div className="flex justify-between text-slate-400"><span>GST ({quote.gstRate}% {quote.gstMode})</span><span>{quote.gstMode === 'rcm_5' ? `(${formatINR(quote.gstAmount)} RCM)` : formatINR(quote.gstAmount)}</span></div>
                    <div className="border-t border-white/20 pt-3 flex items-baseline justify-between">
                      <span className="font-bold text-sm">Total Payable</span>
                      <span className="text-2xl font-extrabold text-brand-400">{formatINR(quote.totalFare)}</span>
                    </div>
                    {paymentMethod === 'advance_balance' && (
                      <div className="bg-white/10 rounded-xl p-2.5 text-[11px]">
                        Pay <strong>{formatINR(quote.advanceAmount)}</strong> advance now, remaining at delivery.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 py-6 text-center">Calculating fare…</div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm shadow-lg transition"
                >
                  {loading ? 'Confirming…' : bookingMode === 'bidding' ? 'Post Load for Bids' : 'Confirm Truck Booking'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* TAB 2: MY TRIPS & LIVE TRACKING */}
        {tab === 'trips' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">Your Bookings</h2>
                <button onClick={loadData} className="text-xs font-bold text-brand-600 inline-flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>
              {bookings.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
                  <Truck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700">No bookings loaded yet</p>
                  <button onClick={() => setTab('book')} className="mt-3 px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold">
                    Book Your First Truck
                  </button>
                </div>
              ) : (
                bookings.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setSelected(b)}
                    className={`w-full text-left bg-white rounded-2xl p-4 border transition shadow-sm ${
                      selected?.id === b.id ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-extrabold text-navy-900">{b.booking_code}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-brand-600" /> {b.pickup_city} → {b.drop_city}
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                      <span>{b.vehicle_type_name} • {b.distance_km} km</span>
                      <span className="font-extrabold text-navy-900">{formatINR(b.total_fare)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="lg:col-span-7">
              {selected ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-extrabold text-navy-900">{selected.booking_code}</h3>
                        <StatusBadge status={selected.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        LR: <strong>{selected.lr_number}</strong> • Booked {formatDateTime(selected.created_at)}
                      </p>
                    </div>
                    <div className="bg-orange-50 border border-orange-200 rounded-2xl px-4 py-2 text-center">
                      <div className="text-[10px] font-bold uppercase text-orange-700">Loading Start OTP</div>
                      <div className="text-xl font-extrabold tracking-widest text-brand-700">{selected.start_otp}</div>
                    </div>
                  </div>

                  {/* Interactive Leaflet Map */}
                  <LiveMap
                    pickupLat={Number(selected.pickup_lat || 19.2968)}
                    pickupLng={Number(selected.pickup_lng || 73.0631)}
                    pickupLabel={selected.pickup_city}
                    dropLat={Number(selected.drop_lat || 18.7606)}
                    dropLng={Number(selected.drop_lng || 73.8636)}
                    dropLabel={selected.drop_city}
                    currentLat={selected.current_lat ? Number(selected.current_lat) : undefined}
                    currentLng={selected.current_lng ? Number(selected.current_lng) : undefined}
                    progressPct={Number(selected.progress_pct || 0)}
                    height="270px"
                  />

                  <div className="grid sm:grid-cols-3 gap-3 text-xs bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <div><span className="text-slate-500 block">Driver</span><strong className="text-navy-900">{selected.driver_name || 'Awaiting assignment'}</strong></div>
                    <div><span className="text-slate-500 block">Truck Reg No</span><strong className="text-navy-900">{selected.vehicle_reg_no || '—'}</strong></div>
                    <div><span className="text-slate-500 block">Total Fare</span><strong className="text-brand-600 text-sm">{formatINR(selected.total_fare)}</strong></div>
                    <div><span className="text-slate-500 block">Cargo</span><strong>{selected.cargo_type} ({formatWeight(selected.cargo_weight_kg)})</strong></div>
                    <div><span className="text-slate-500 block">E-Way Bill</span><strong>{selected.eway_bill_no || 'N/A'}</strong></div>
                    <div><span className="text-slate-500 block">Payment</span><strong className="uppercase">{selected.payment_method} ({selected.payment_status})</strong></div>
                  </div>

                  {/* Action Buttons: Digital LR / GST Invoice / Share Tracking */}
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={() => setDocModal({ booking: selected, mode: 'lr' })}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800"
                    >
                      <FileText className="w-4 h-4 text-brand-400" /> Digital LR / Bilty
                    </button>
                    <button
                      onClick={() => setDocModal({ booking: selected, mode: 'invoice' })}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                    >
                      <Receipt className="w-4 h-4" /> GST Tax Invoice
                    </button>
                    <Link
                      href={`/track/${selected.booking_code}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold hover:bg-slate-200"
                    >
                      <Navigation className="w-4 h-4 text-emerald-600" /> Share Tracking <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>

                  {/* Incoming Fleet Owner Bids */}
                  {selected.bids && selected.bids.length > 0 && (
                    <div className="border-t border-slate-200 pt-4 space-y-2.5">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
                        Fleet Owner Bids ({selected.bids.length})
                      </h4>
                      {selected.bids.map((bid) => (
                        <div key={bid.id} className="bg-purple-50 border border-purple-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="font-bold text-sm text-navy-900">{bid.owner_company || bid.owner_name}</div>
                            <div className="text-xs text-slate-600">{bid.note || 'Ready for dispatch'} • {bid.vehicle_reg_no || 'Verified Fleet'}</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-lg font-extrabold text-purple-900">{formatINR(bid.bid_amount)}</div>
                            {bid.status === 'pending' && ['pending', 'bidding'].includes(selected.status) ? (
                              <button onClick={() => acceptBid(selected.id, bid.id)} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                                Accept Bid
                              </button>
                            ) : (
                              <span className="text-xs font-bold uppercase text-purple-700">{bid.status}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selected.status === 'delivered' && selected.rating && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-xs text-emerald-800 flex items-center gap-2">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      Rated <strong>{selected.rating}/5</strong> — “{selected.rating_comment}”
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                  Select a booking to view live GPS tracking, LR/Bilty, and GST Invoice.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: WALLET */}
        {tab === 'wallet' && (
          <div className="max-w-xl bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
            <div>
              <div className="text-xs font-bold uppercase text-slate-500">Available Freight Wallet</div>
              <div className="text-4xl font-extrabold text-navy-900 mt-1 tabular-nums">{formatINR(walletBal)}</div>
            </div>
            <div className="flex gap-3">
              <input type="number" value={topupAmt} onChange={(e) => setTopupAmt(Number(e.target.value))} className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold" />
              <button onClick={handleTopup} className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-sm">
                Add Money (UPI Demo)
              </button>
            </div>
            <p className="text-xs text-slate-500">Use wallet funds for instant 1-click truck bookings and automated GST invoicing.</p>
          </div>
        )}

        {/* TAB 4: SUPPORT */}
        {tab === 'support' && (
          <form onSubmit={handleTicket} className="max-w-xl bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-lg font-extrabold text-navy-900">Raise Support Ticket</h2>
            <input required value={ticketSub} onChange={(e) => setTicketSub(e.target.value)} placeholder="Subject (e.g. Need consignee phone update on LR)" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
            <textarea required rows={4} value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} placeholder="Describe your issue…" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
            <button type="submit" className="px-6 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold">Submit Ticket</button>
          </form>
        )}
      </main>

      {docModal && (
        <LRInvoiceModal
          booking={docModal.booking}
          company={boot?.settings}
          mode={docModal.mode}
          onClose={() => setDocModal(null)}
        />
      )}
    </div>
  );
}
