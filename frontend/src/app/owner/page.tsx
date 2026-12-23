'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Truck, Users, Wallet, CheckCircle2, MapPin, IndianRupee,
  Plus, ShieldCheck, RefreshCw, Gavel, Send
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch, clearAuth, formatINR, formatWeight, getSocket, getStoredUser, setAuth } from '@/lib/api';
import type { Booking, BootstrapData, FleetVehicle, User } from '@/lib/types';

export default function OwnerPortal() {
  const [user, setUser] = useState<User | null>(null);
  const [boot, setBoot] = useState<BootstrapData | null>(null);
  const [tab, setTab] = useState<'loadboard' | 'trips' | 'fleet' | 'drivers' | 'wallet'>('loadboard');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [drivers, setDrivers] = useState<User[]>([]);
  const [wallet, setWallet] = useState<{ wallet_balance: number; bank_account_no?: string; bank_ifsc?: string }>({ wallet_balance: 0 });
  const [payouts, setPayouts] = useState<{ id: string; amount: number; status: string; utr_number?: string; created_at: string }[]>([]);
  const [toast, setToast] = useState('');

  // Bid / Assign state
  const [bidMap, setBidMap] = useState<Record<string, { amount: string; note: string }>>({});
  const [assignMap, setAssignMap] = useState<Record<string, { vehicleId: string; driverId: string }>>({});

  // Add Vehicle form
  const [newRegNo, setNewRegNo] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newTypeId, setNewTypeId] = useState('vt-20ft');
  const [newCap, setNewCap] = useState(7000);
  const [newInsExp, setNewInsExp] = useState('2028-03-31');

  // Add Driver form
  const [drvName, setDrvName] = useState('');
  const [drvPhone, setDrvPhone] = useState('');
  const [drvDl, setDrvDl] = useState('');
  const [payoutAmt, setPayoutAmt] = useState(5000);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadData = useCallback(async () => {
    try {
      const b = await apiFetch<BootstrapData>('/public/bootstrap');
      setBoot(b);
      const u = getStoredUser();
      if (!u || !['owner', 'admin'].includes(u.role)) return;
      const [bkRes, vRes, dRes, wRes] = await Promise.all([
        apiFetch<{ bookings: Booking[] }>('/bookings?scope=all'),
        apiFetch<{ vehicles: FleetVehicle[] }>('/fleet/vehicles'),
        apiFetch<{ drivers: User[] }>('/fleet/drivers'),
        apiFetch<{ wallet: { wallet_balance: number; bank_account_no?: string; bank_ifsc?: string }; payouts: { id: string; amount: number; status: string; utr_number?: string; created_at: string }[] }>('/fleet/wallet'),
      ]);
      setBookings(bkRes.bookings);
      setVehicles(vRes.vehicles);
      setDrivers(dRes.drivers);
      setWallet(wRes.wallet || { wallet_balance: 0 });
      setPayouts(wRes.payouts || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    setUser(getStoredUser());
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socket.emit('join', { userId: user.id, role: user.role });
    const handler = () => loadData();
    socket.on('booking:new_load', () => { flash('New load posted on Load Board!'); loadData(); });
    socket.on('booking:updated', handler);
    return () => {
      socket.off('booking:new_load');
      socket.off('booking:updated', handler);
    };
  }, [user, loadData]);

  const demoLoginOwner = async () => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role: 'owner' }),
    });
    setAuth(res.token, res.user);
    setUser(res.user);
    loadData();
    flash('Logged in as Fleet Owner (Singh Highway Roadlines)');
  };

  const acceptLoad = async (bookingId: string) => {
    try {
      await apiFetch(`/bookings/${bookingId}/accept`, { method: 'POST', body: JSON.stringify({}) });
      await loadData();
      setTab('trips');
      flash('Booking accepted! Now assign a truck & driver if needed.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to accept');
    }
  };

  const submitBid = async (bookingId: string) => {
    const entry = bidMap[bookingId];
    const amt = Number(entry?.amount || 0);
    if (!amt) return flash('Enter a valid bid amount in ₹');
    try {
      await apiFetch(`/bookings/${bookingId}/bids`, {
        method: 'POST',
        body: JSON.stringify({ bidAmount: amt, vehicleId: vehicles[0]?.id, note: entry?.note || 'GPS-verified truck ready' }),
      });
      flash(`Bid of ${formatINR(amt)} submitted!`);
      loadData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to place bid');
    }
  };

  const assignTrip = async (bookingId: string) => {
    const sel = assignMap[bookingId] || { vehicleId: vehicles[0]?.id || '', driverId: drivers[0]?.id || '' };
    await apiFetch(`/bookings/${bookingId}/assign`, { method: 'POST', body: JSON.stringify(sel) });
    flash('Truck & Driver assigned! Driver app updated live.');
    loadData();
  };

  const addVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/fleet/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          reg_no: newRegNo, model_name: newModel, vehicle_type_id: newTypeId,
          body_type: 'Open', capacity_kg: Number(newCap), insurance_expiry: newInsExp,
        }),
      });
      setNewRegNo(''); setNewModel('');
      flash('Truck added! Submitted for Admin KYC verification.');
      loadData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to add truck');
    }
  };

  const addDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/fleet/drivers', {
        method: 'POST',
        body: JSON.stringify({ name: drvName, phone: drvPhone, dl_number: drvDl, language: 'hi' }),
      });
      setDrvName(''); setDrvPhone(''); setDrvDl('');
      flash('Driver added to your fleet!');
      loadData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to add driver');
    }
  };

  const requestPayout = async () => {
    try {
      await apiFetch('/fleet/payouts', { method: 'POST', body: JSON.stringify({ amount: payoutAmt }) });
      flash(`Payout request of ${formatINR(payoutAmt)} submitted!`);
      loadData();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Payout request failed');
    }
  };

  const loadBoard = bookings.filter((b) => ['pending', 'bidding'].includes(b.status));
  const myTrips = bookings.filter((b) => b.owner_id === user?.id);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar brandName={boot?.settings?.brand_name || 'TruckBharat'} user={user} onLogout={() => { clearAuth(); setUser(null); }} />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-navy-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-brand-500/40 text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {(!user || !['owner', 'admin'].includes(user.role)) && (
          <div className="bg-navy-900 text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div>
              <h2 className="text-xl font-extrabold">Truck / Fleet Owner Portal</h2>
              <p className="text-xs text-slate-300 mt-1">Accept live bookings, place competitive bids, assign drivers & track payouts.</p>
            </div>
            <button onClick={demoLoginOwner} className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 font-bold text-sm">
              One-Click Demo Fleet Owner Login
            </button>
          </div>
        )}

        {/* Header KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="text-xs text-slate-500 font-semibold">Live Load Board</div><div className="text-2xl font-extrabold text-brand-600 mt-1">{loadBoard.length} Loads</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="text-xs text-slate-500 font-semibold">My Assigned Trips</div><div className="text-2xl font-extrabold text-navy-900 mt-1">{myTrips.length}</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="text-xs text-slate-500 font-semibold">Fleet Trucks</div><div className="text-2xl font-extrabold text-navy-900 mt-1">{vehicles.length}</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="text-xs text-slate-500 font-semibold">Wallet Balance</div><div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">{formatINR(wallet.wallet_balance)}</div></div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {([
            ['loadboard', `Live Load Board (${loadBoard.length})`, Gavel],
            ['trips', `My Trips (${myTrips.length})`, MapPin],
            ['fleet', `My Trucks (${vehicles.length})`, Truck],
            ['drivers', `My Drivers (${drivers.length})`, Users],
            ['wallet', 'Earnings & Payouts', Wallet],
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
          <button onClick={loadData} className="ml-auto px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Sync Live
          </button>
        </div>

        {/* TAB 1: LIVE LOAD BOARD */}
        {tab === 'loadboard' && (
          <div className="grid md:grid-cols-2 gap-5">
            {loadBoard.length === 0 ? (
              <div className="md:col-span-2 bg-white rounded-3xl p-10 text-center border border-slate-200 text-sm text-slate-500">
                No open loads right now. Create a booking in the Customer Portal to see it pop up here in real time!
              </div>
            ) : (
              loadBoard.map((b) => (
                <div key={b.id} className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-500">{b.booking_code}</span>
                        <StatusBadge status={b.status} />
                      </div>
                      <h3 className="text-lg font-extrabold text-navy-900 mt-1">
                        {b.pickup_city} <span className="text-brand-600">→</span> {b.drop_city}
                      </h3>
                      <p className="text-xs text-slate-500">{b.vehicle_type_name} • {b.distance_km} km • {formatWeight(b.cargo_weight_kg)} {b.cargo_type}</p>
                    </div>
                    <div className="text-right bg-emerald-50 border border-emerald-200 rounded-2xl px-3 py-2">
                      <div className="text-[10px] font-bold uppercase text-emerald-700">Your Net Payout</div>
                      <div className="text-lg font-extrabold text-emerald-800 tabular-nums">{formatINR(b.owner_payout)}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div>Customer Fare: <strong>{formatINR(b.subtotal)}</strong></div>
                    <div>Fee ({b.commission_pct}%): <strong>{formatINR(b.commission_amount)}</strong></div>
                    <div>TDS: <strong>{formatINR(b.tds_amount)}</strong></div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => acceptLoad(b.id)}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                    >
                      ACCEPT LOAD ({formatINR(b.owner_payout)})
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex gap-2">
                    <input
                      type="number"
                      placeholder="Your Bid ₹"
                      value={bidMap[b.id]?.amount || ''}
                      onChange={(e) => setBidMap({ ...bidMap, [b.id]: { ...(bidMap[b.id] || { note: '' }), amount: e.target.value } })}
                      className="w-32 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                    />
                    <input
                      placeholder="Note (e.g. GPS truck ready)"
                      value={bidMap[b.id]?.note || ''}
                      onChange={(e) => setBidMap({ ...bidMap, [b.id]: { ...(bidMap[b.id] || { amount: '' }), note: e.target.value } })}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button onClick={() => submitBid(b.id)} className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold inline-flex items-center gap-1">
                      <Send className="w-3.5 h-3.5" /> Bid
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: MY TRIPS & ASSIGN DRIVER */}
        {tab === 'trips' && (
          <div className="space-y-4">
            {myTrips.map((b) => (
              <div key={b.id} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-navy-900">{b.booking_code}</span>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="text-sm font-bold">{b.pickup_city} → {b.drop_city} ({b.distance_km} km)</div>
                  <div className="text-xs text-slate-500">
                    Truck: <strong>{b.vehicle_reg_no || 'Unassigned'}</strong> • Driver: <strong>{b.driver_name || 'Unassigned'}</strong> • Payout: <strong className="text-emerald-700">{formatINR(b.owner_payout)}</strong>
                  </div>
                </div>
                {!['delivered', 'cancelled'].includes(b.status) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={assignMap[b.id]?.vehicleId || b.vehicle_id || vehicles[0]?.id || ''}
                      onChange={(e) => setAssignMap({ ...assignMap, [b.id]: { vehicleId: e.target.value, driverId: assignMap[b.id]?.driverId || b.driver_id || drivers[0]?.id || '' } })}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      {vehicles.map((v) => <option key={v.id} value={v.id}>{v.reg_no}</option>)}
                    </select>
                    <select
                      value={assignMap[b.id]?.driverId || b.driver_id || drivers[0]?.id || ''}
                      onChange={(e) => setAssignMap({ ...assignMap, [b.id]: { vehicleId: assignMap[b.id]?.vehicleId || b.vehicle_id || vehicles[0]?.id || '', driverId: e.target.value } })}
                      className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <button onClick={() => assignTrip(b.id)} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold">
                      Assign
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: MY TRUCKS */}
        {tab === 'fleet' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              {vehicles.map((v) => (
                <div key={v.id} className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-navy-900">{v.reg_no}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${v.kyc_status === 'verified' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        <ShieldCheck className="w-3 h-3 inline mr-0.5" />{v.kyc_status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">{v.model_name || v.vehicle_type_name} • {formatWeight(v.capacity_kg)}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">Insurance exp: {v.insurance_expiry || '—'} • Permit: {v.permit_type}</div>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    Driver: <strong>{v.driver_name || 'Unassigned'}</strong>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={addVehicle} className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 space-y-3 h-fit">
              <h3 className="font-extrabold text-navy-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-brand-600" /> Add Truck to Fleet</h3>
              <input required value={newRegNo} onChange={(e) => setNewRegNo(e.target.value.toUpperCase())} placeholder="Reg No (e.g. MH-12-AB-1234)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold" />
              <input required value={newModel} onChange={(e) => setNewModel(e.target.value)} placeholder="Model (e.g. Tata 1618 SXL)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <select value={newTypeId} onChange={(e) => setNewTypeId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                {(boot?.vehicleTypes || []).map((vt) => <option key={vt.id} value={vt.id}>{vt.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" value={newCap} onChange={(e) => setNewCap(Number(e.target.value))} placeholder="Capacity kg" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input type="date" value={newInsExp} onChange={(e) => setNewInsExp(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button className="w-full py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold">Submit Truck & RC for KYC</button>
            </form>
          </div>
        )}

        {/* TAB 4: MY DRIVERS */}
        {tab === 'drivers' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              {drivers.map((d) => (
                <div key={d.id} className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-extrabold text-navy-900 flex items-center gap-2">
                      {d.name}
                      <span className={`w-2.5 h-2.5 rounded-full ${d.is_online ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    </div>
                    <div className="text-xs text-slate-600">+91 {d.phone} • DL: {d.dl_number}</div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-bold text-amber-600">★ {d.rating}</div>
                    <div className="text-slate-500">{d.total_trips} trips</div>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={addDriver} className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 space-y-3 h-fit">
              <h3 className="font-extrabold text-navy-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-brand-600" /> Add Driver</h3>
              <input required value={drvName} onChange={(e) => setDrvName(e.target.value)} placeholder="Driver Full Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input required maxLength={10} value={drvPhone} onChange={(e) => setDrvPhone(e.target.value.replace(/\D/g, ''))} placeholder="10-Digit Mobile Number" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input required value={drvDl} onChange={(e) => setDrvDl(e.target.value.toUpperCase())} placeholder="DL Number (MH14 20200012345)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button className="w-full py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold">Add Driver to Fleet</button>
            </form>
          </div>
        )}

        {/* TAB 5: WALLET & PAYOUTS */}
        {tab === 'wallet' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-4">
              <div className="text-xs font-bold uppercase text-slate-500">Withdrawable Fleet Balance</div>
              <div className="text-4xl font-extrabold text-emerald-700 tabular-nums">{formatINR(wallet.wallet_balance)}</div>
              <div className="text-xs text-slate-600">Bank: {wallet.bank_account_no || 'HDFC'} • IFSC: {wallet.bank_ifsc || 'HDFC0001234'}</div>
              <div className="flex gap-2">
                <input type="number" value={payoutAmt} onChange={(e) => setPayoutAmt(Number(e.target.value))} className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold" />
                <button onClick={requestPayout} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5" /> Request Payout
                </button>
              </div>
            </div>
            <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-3">
              <h3 className="font-extrabold text-navy-900">Payout Requests</h3>
              {payouts.length === 0 ? (
                <p className="text-xs text-slate-500">No payouts yet.</p>
              ) : (
                payouts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
                    <div><strong>{formatINR(p.amount)}</strong><div className="text-slate-500">{p.utr_number || 'Awaiting bank transfer'}</div></div>
                    <span className={`px-2 py-0.5 rounded-full font-bold uppercase ${p.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{p.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
