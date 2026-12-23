'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard, Truck, Settings, Tag, ShieldCheck, Users,
  Wallet, LifeBuoy, MapPin, FileText, History, CheckCircle2,
  XCircle, Save, Plus, Trash2, IndianRupee, RefreshCw
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar
} from 'recharts';
import { Navbar } from '@/components/Navbar';
import { StatusBadge } from '@/components/StatusBadge';
import { LRInvoiceModal } from '@/components/LRInvoiceModal';
import { apiFetch, clearAuth, formatDateTime, formatINR, getStoredUser, setAuth } from '@/lib/api';
import type { Banner, Booking, City, FleetVehicle, PlatformSettings, PromoCode, RouteCorridor, User, VehicleType } from '@/lib/types';

type AdminTab =
  | 'overview'
  | 'bookings'
  | 'pricing'
  | 'settings'
  | 'routes'
  | 'promos'
  | 'kyc'
  | 'users'
  | 'payouts'
  | 'audit';

interface OverviewData {
  kpis: Record<string, number>;
  pendingKycUsers: User[];
  pendingKycVehicles: FleetVehicle[];
  revenueTrend: { day: string; bookings: number; gmv: number; commission: number }[];
  vehicleMix: { name: string; count: number; revenue: number }[];
  topRoutes: { route: string; trips: number; revenue: number }[];
  auditLogs: { id: string; actor_name: string; action: string; entity_type: string; details: string; created_at: string }[];
}

export default function AdminDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [vehicleTypes, setVehicleTypes] = useState<VehicleType[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [routes, setRoutes] = useState<RouteCorridor[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [payouts, setPayouts] = useState<{ id: string; owner_name: string; owner_company?: string; amount: number; status: string; bank_account_no?: string; bank_ifsc?: string; utr_number?: string }[]>([]);
  const [tickets, setTickets] = useState<{ id: string; ticket_code: string; user_name: string; subject: string; description: string; status: string; resolution_note?: string }[]>([]);
  const [docModal, setDocModal] = useState<{ booking: Booking; mode: 'lr' | 'invoice' } | null>(null);
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick-add forms
  const [newPromo, setNewPromo] = useState({ code: '', description: '', discount_type: 'flat', discount_value: 300, min_order_value: 1500 });
  const [newBanner, setNewBanner] = useState({ title: '', subtitle: '', badge: '', cta_text: 'Book Now', cta_link: '#estimator', bg_theme: 'saffron' });
  const [newRoute, setNewRoute] = useState({ origin_city: 'Pune', destination_city: 'Hyderabad', distance_km: 560, estimated_hours: 12, suggested_fare: 28000 });
  const [newCity, setNewCity] = useState({ name: '', state: '', lat: 22.97, lng: 78.65, surge_multiplier: 1.0 });
  const [newVt, setNewVt] = useState({ name: '', name_hi: '', code: '', category: 'medium', body_type: 'Open', capacity_kg: 3500, dimensions_ft: '12 × 6 × 6 ft', base_fare: 1500, per_km_rate: 34 });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadAll = useCallback(async () => {
    const u = getStoredUser();
    if (!u || u.role !== 'admin') return;
    try {
      const [ov, bk, vt, st, bn, ct, rt, pr, us, py, tk] = await Promise.all([
        apiFetch<OverviewData>('/admin/overview'),
        apiFetch<{ bookings: Booking[] }>('/bookings'),
        apiFetch<{ vehicleTypes: VehicleType[] }>('/admin/vehicle-types'),
        apiFetch<{ settings: PlatformSettings }>('/admin/settings'),
        apiFetch<{ banners: Banner[] }>('/admin/banners'),
        apiFetch<{ cities: City[] }>('/admin/cities'),
        apiFetch<{ routes: RouteCorridor[] }>('/admin/routes'),
        apiFetch<{ promos: PromoCode[] }>('/admin/promos'),
        apiFetch<{ users: User[] }>('/admin/users'),
        apiFetch<{ payouts: typeof payouts }>('/admin/payouts'),
        apiFetch<{ tickets: typeof tickets }>('/fleet/tickets'),
      ]);
      setOverview(ov);
      setBookings(bk.bookings);
      setVehicleTypes(vt.vehicleTypes);
      setSettings(st.settings);
      setBanners(bn.banners);
      setCities(ct.cities);
      setRoutes(rt.routes);
      setPromos(pr.promos);
      setUsers(us.users);
      setPayouts(py.payouts);
      setTickets(tk.tickets);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    setUser(getStoredUser());
    loadAll();
  }, [loadAll]);

  const demoLoginAdmin = async () => {
    const res = await apiFetch<{ token: string; user: User }>('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role: 'admin' }),
    });
    setAuth(res.token, res.user);
    setUser(res.user);
    loadAll();
    flash('Logged in as Business Owner Admin');
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: PlatformSettings }>('/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setSettings(res.settings);
      flash('Platform settings saved! Changes are live immediately.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const updateRateCard = async (vt: VehicleType) => {
    await apiFetch(`/admin/vehicle-types/${vt.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        base_fare: Number(vt.base_fare),
        per_km_rate: Number(vt.per_km_rate),
        min_fare: Number(vt.min_fare),
        waiting_charge_per_hr: Number(vt.waiting_charge_per_hr),
        surge_multiplier: Number(vt.surge_multiplier),
        commission_pct: Number(vt.commission_pct),
        is_active: Boolean(vt.is_active),
      }),
    });
    flash(`Updated rate card for ${vt.name}!`);
    loadAll();
  };

  const handleKycUser = async (id: string, kyc_status: 'verified' | 'rejected') => {
    await apiFetch(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ kyc_status, kyc_notes: `Reviewed by ${user?.name}` }) });
    flash(`User KYC marked ${kyc_status}`);
    loadAll();
  };

  const handleKycVehicle = async (id: string, kyc_status: 'verified' | 'rejected') => {
    await apiFetch(`/admin/vehicles/${id}/kyc`, { method: 'PATCH', body: JSON.stringify({ kyc_status }) });
    flash(`Vehicle KYC marked ${kyc_status}`);
    loadAll();
  };

  const handlePayout = async (id: string, status: 'paid' | 'rejected') => {
    const utr = status === 'paid' ? `UTR${Date.now().toString().slice(-8)}` : undefined;
    await apiFetch(`/admin/payouts/${id}`, { method: 'PATCH', body: JSON.stringify({ status, utr_number: utr }) });
    flash(`Payout marked ${status}${utr ? ` (${utr})` : ''}`);
    loadAll();
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'bookings', label: `Bookings (${bookings.length})`, icon: FileText },
    { id: 'pricing', label: 'Pricing & Trucks', icon: Truck },
    { id: 'settings', label: 'Settings & CMS', icon: Settings },
    { id: 'routes', label: 'Cities & Routes', icon: MapPin },
    { id: 'promos', label: 'Promo Codes', icon: Tag },
    { id: 'kyc', label: `KYC Queue (${overview?.kpis?.pending_kyc_count || 0})`, icon: ShieldCheck },
    { id: 'users', label: `Users (${users.length})`, icon: Users },
    { id: 'payouts', label: 'Payouts & Tickets', icon: Wallet },
    { id: 'audit', label: 'Audit Logs', icon: History },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Navbar brandName={settings?.brand_name || 'TruckBharat'} user={user} onLogout={() => { clearAuth(); setUser(null); }} />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-navy-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-brand-500/40 text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 py-6 flex-1 space-y-5">
        {(!user || user.role !== 'admin') ? (
          <div className="bg-navy-900 text-white rounded-3xl p-8 max-w-2xl mx-auto mt-12 text-center space-y-4 shadow-2xl">
            <ShieldCheck className="w-12 h-12 text-brand-500 mx-auto" />
            <h1 className="text-2xl font-extrabold">Business Owner Admin Control Center</h1>
            <p className="text-sm text-slate-300">
              Full dynamic control over brand, GST/RCM rules, pricing rate cards, commission %, surge multipliers, promo codes, homepage banners, KYC approvals, payouts & live dispatch.
            </p>
            <button onClick={demoLoginAdmin} className="px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 font-extrabold text-sm shadow-lg">
              One-Click Demo Admin Login
            </button>
          </div>
        ) : (
          <>
            {/* Top Navigation Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-sm flex flex-wrap items-center gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    tab === item.id ? 'bg-navy-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" /> {item.label}
                </button>
              ))}
              <button onClick={loadAll} className="ml-auto px-3 py-2 rounded-xl text-xs font-bold text-brand-600 hover:bg-orange-50 inline-flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {/* 1. OVERVIEW */}
            {tab === 'overview' && overview && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                  {[
                    { label: 'Total GMV', value: formatINR(overview.kpis.gmv), color: 'text-navy-900' },
                    { label: 'Commission Earned', value: formatINR(overview.kpis.commission_revenue), color: 'text-emerald-700' },
                    { label: 'Active Trips', value: String(overview.kpis.active_trips), color: 'text-brand-600' },
                    { label: 'Online Drivers', value: `${overview.kpis.online_drivers}/${overview.kpis.drivers}`, color: 'text-sky-700' },
                    { label: 'Pending KYC', value: String(overview.kpis.pending_kyc_count), color: 'text-amber-700' },
                    { label: 'Open Tickets', value: String(overview.kpis.open_tickets), color: 'text-rose-700' },
                  ].map((k) => (
                    <div key={k.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
                      <div className="text-[11px] font-bold uppercase text-slate-500">{k.label}</div>
                      <div className={`text-2xl font-extrabold mt-1 tabular-nums ${k.color}`}>{k.value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                    <h3 className="font-extrabold text-navy-900 text-sm mb-4">Weekly GMV & Commission Trend (₹)</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={overview.revenueTrend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="day" fontSize={12} />
                          <YAxis fontSize={11} />
                          <Tooltip />
                          <Area type="monotone" dataKey="gmv" stroke="#ea580c" fill="#ffedd5" strokeWidth={2.5} name="GMV (₹)" />
                          <Area type="monotone" dataKey="commission" stroke="#0f172a" fill="#cbd5e1" strokeWidth={2} name="Commission (₹)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  <div className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 shadow-sm">
                    <h3 className="font-extrabold text-navy-900 text-sm mb-4">Revenue by Truck Category</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={overview.vehicleMix}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" fontSize={10} hide />
                          <YAxis fontSize={11} />
                          <Tooltip />
                          <Bar dataKey="revenue" fill="#0b1528" radius={[8, 8, 0, 0]} name="Revenue (₹)" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. BOOKINGS & DISPATCH */}
            {tab === 'bookings' && (
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-600">
                      <tr>
                        <th className="text-left px-4 py-3">Booking / LR</th>
                        <th className="text-left px-4 py-3">Customer</th>
                        <th className="text-left px-4 py-3">Route & Truck</th>
                        <th className="text-left px-4 py-3">Driver</th>
                        <th className="text-right px-4 py-3">Fare / Comm</th>
                        <th className="text-center px-4 py-3">Status</th>
                        <th className="text-right px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3"><div className="font-extrabold text-navy-900">{b.booking_code}</div><div className="text-slate-500">{b.lr_number}</div></td>
                          <td className="px-4 py-3"><div className="font-bold">{b.customer_name}</div><div className="text-slate-500">{b.customer_phone}</div></td>
                          <td className="px-4 py-3"><div className="font-bold">{b.pickup_city} → {b.drop_city}</div><div className="text-slate-500">{b.vehicle_type_name} ({b.distance_km} km)</div></td>
                          <td className="px-4 py-3">{b.driver_name || <span className="text-amber-600 font-semibold">Unassigned</span>}</td>
                          <td className="px-4 py-3 text-right tabular-nums"><div className="font-extrabold">{formatINR(b.total_fare)}</div><div className="text-emerald-700">Fee: {formatINR(b.commission_amount)}</div></td>
                          <td className="px-4 py-3 text-center"><StatusBadge status={b.status} /></td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            <button onClick={() => setDocModal({ booking: b, mode: 'lr' })} className="px-2.5 py-1 rounded-lg bg-slate-100 font-bold hover:bg-slate-200">LR</button>
                            <button onClick={() => setDocModal({ booking: b, mode: 'invoice' })} className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 font-bold hover:bg-brand-100">GST</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. DYNAMIC PRICING & RATE CARDS */}
            {tab === 'pricing' && (
              <div className="space-y-6">
                <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="p-5 border-b border-slate-200">
                    <h2 className="font-extrabold text-navy-900">Dynamic Truck Rate Card Engine</h2>
                    <p className="text-xs text-slate-500">Edit Base Fare, Per-KM, Waiting/hr, Surge Multiplier, or Commission % — updates Homepage & Customer Quotes instantly.</p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                        <tr>
                          <th className="text-left px-4 py-3">Vehicle Type</th>
                          <th className="px-2 py-3">Base ₹</th>
                          <th className="px-2 py-3">Per KM ₹</th>
                          <th className="px-2 py-3">Min ₹</th>
                          <th className="px-2 py-3">Wait/hr ₹</th>
                          <th className="px-2 py-3">Surge ×</th>
                          <th className="px-2 py-3">Comm %</th>
                          <th className="px-2 py-3">Active</th>
                          <th className="px-4 py-3 text-right">Save</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {vehicleTypes.map((vt, idx) => (
                          <tr key={vt.id}>
                            <td className="px-4 py-2.5"><div className="font-bold text-navy-900">{vt.name}</div><div className="text-slate-400">{vt.dimensions_ft} • {vt.capacity_kg} kg</div></td>
                            {(['base_fare', 'per_km_rate', 'min_fare', 'waiting_charge_per_hr', 'surge_multiplier', 'commission_pct'] as const).map((field) => (
                              <td key={field} className="px-2 py-2.5">
                                <input
                                  type="number"
                                  step={field === 'surge_multiplier' ? '0.1' : '1'}
                                  value={vt[field]}
                                  onChange={(e) => {
                                    const copy = [...vehicleTypes];
                                    copy[idx] = { ...vt, [field]: Number(e.target.value) };
                                    setVehicleTypes(copy);
                                  }}
                                  className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-center font-bold"
                                />
                              </td>
                            ))}
                            <td className="px-2 py-2.5 text-center">
                              <input
                                type="checkbox"
                                checked={Boolean(vt.is_active)}
                                onChange={(e) => {
                                  const copy = [...vehicleTypes];
                                  copy[idx] = { ...vt, is_active: e.target.checked ? 1 : 0 };
                                  setVehicleTypes(copy);
                                }}
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button onClick={() => updateRateCard(vt)} className="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-bold hover:bg-brand-700 inline-flex items-center gap-1">
                                <Save className="w-3 h-3" /> Save
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Add New Vehicle Type */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/admin/vehicle-types', { method: 'POST', body: JSON.stringify(newVt) });
                    flash('New truck category added!');
                    setNewVt({ ...newVt, name: '', name_hi: '', code: '' });
                    loadAll();
                  }}
                  className="bg-white rounded-3xl p-5 border border-slate-200 grid sm:grid-cols-6 gap-3 items-end"
                >
                  <div className="sm:col-span-2"><label className="text-[11px] font-bold text-slate-600 block mb-1">New Truck Name</label><input required value={newVt.name} onChange={(e) => setNewVt({ ...newVt, name: e.target.value, name_hi: e.target.value })} placeholder="e.g. 17 ft Closed Container" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Code</label><input required value={newVt.code} onChange={(e) => setNewVt({ ...newVt, code: e.target.value.toUpperCase() })} placeholder="CONT_17FT" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Base ₹</label><input type="number" value={newVt.base_fare} onChange={(e) => setNewVt({ ...newVt, base_fare: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" /></div>
                  <div><label className="text-[11px] font-bold text-slate-600 block mb-1">Per KM ₹</label><input type="number" value={newVt.per_km_rate} onChange={(e) => setNewVt({ ...newVt, per_km_rate: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" /></div>
                  <button className="py-2.5 rounded-xl bg-navy-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1"><Plus className="w-4 h-4" /> Add Type</button>
                </form>
              </div>
            )}

            {/* 4. DYNAMIC PLATFORM SETTINGS & CMS */}
            {tab === 'settings' && settings && (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200 space-y-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-extrabold text-navy-900 text-lg">Dynamic Brand, GST & Business Controls</h2>
                      <p className="text-xs text-slate-500">Zero code deploys needed — save and homepage/apps update live.</p>
                    </div>
                    <button onClick={saveSettings} disabled={saving} className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md">
                      <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save All Settings'}
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    {([
                      ['brand_name', 'Brand Name'],
                      ['support_phone', 'Support Helpline'],
                      ['support_whatsapp', 'WhatsApp Number'],
                      ['support_email', 'Support Email'],
                      ['company_legal_name', 'Legal Company Name'],
                      ['company_gstin', 'Company GSTIN'],
                      ['company_pan', 'Company PAN'],
                      ['sac_code', 'SAC Code (GTA)'],
                    ] as const).map(([key, label]) => (
                      <div key={key}>
                        <label className="font-bold text-slate-600 block mb-1">{label}</label>
                        <input
                          value={String(settings[key] || '')}
                          onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
                        />
                      </div>
                    ))}
                    <div className="sm:col-span-2">
                      <label className="font-bold text-slate-600 block mb-1">Homepage Top Announcement Bar</label>
                      <input
                        value={settings.announcement_bar}
                        onChange={(e) => setSettings({ ...settings, announcement_bar: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Default GST Mode</label>
                      <select value={settings.default_gst_mode} onChange={(e) => setSettings({ ...settings, default_gst_mode: e.target.value as PlatformSettings['default_gst_mode'] })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold">
                        <option value="rcm_5">5% RCM (Default GTA)</option>
                        <option value="forward_18">18% Forward Charge (ITC)</option>
                        <option value="exempt">Exempt</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">E-Way Bill Threshold (₹)</label>
                      <input type="number" value={settings.eway_bill_threshold} onChange={(e) => setSettings({ ...settings, eway_bill_threshold: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Global Commission (%)</label>
                      <input type="number" value={settings.global_commission_pct} onChange={(e) => setSettings({ ...settings, global_commission_pct: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Global Surge Multiplier (×)</label>
                      <input type="number" step="0.1" value={settings.global_surge_multiplier} onChange={(e) => setSettings({ ...settings, global_surge_multiplier: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">Advance % (Part Pay)</label>
                      <input type="number" value={settings.advance_pct} onChange={(e) => setSettings({ ...settings, advance_pct: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-600 block mb-1">TDS 194C %</label>
                      <input type="number" step="0.5" value={settings.tds_pct} onChange={(e) => setSettings({ ...settings, tds_pct: Number(e.target.value) })} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold" />
                    </div>
                  </div>

                  {/* Feature Toggles */}
                  <div className="border-t border-slate-200 pt-4">
                    <div className="text-xs font-extrabold uppercase text-slate-500 mb-3">Live Feature Toggles</div>
                    <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                      {([
                        ['enable_bidding', 'Fleet Owner Bidding Mode'],
                        ['enable_instant_booking', 'Instant Fixed-Rate Booking'],
                        ['enable_cod', 'Cash / To-Pay on Delivery'],
                        ['enable_self_registration', 'Public Self-Registration'],
                        ['razorpay_enabled', 'Razorpay Live Gateway Mode'],
                        ['maintenance_mode', 'Maintenance Mode'],
                      ] as const).map(([key, label]) => (
                        <label key={key} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer font-semibold">
                          <span>{label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(settings[key])}
                            onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                            className="w-4 h-4 accent-brand-600"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Homepage Banners CMS */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3 shadow-sm">
                    <h3 className="font-extrabold text-navy-900">Homepage Banners CMS</h3>
                    {banners.map((b) => (
                      <div key={b.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-2">
                        <div className="text-xs"><div className="font-bold text-navy-900">{b.title}</div><div className="text-slate-500">{b.subtitle}</div></div>
                        <button
                          onClick={async () => { await apiFetch(`/admin/banners/${b.id}`, { method: 'DELETE' }); loadAll(); }}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await apiFetch('/admin/banners', { method: 'POST', body: JSON.stringify(newBanner) });
                        setNewBanner({ ...newBanner, title: '', subtitle: '', badge: '' });
                        flash('Banner added to homepage!');
                        loadAll();
                      }}
                      className="space-y-2.5 pt-2 border-t border-slate-100"
                    >
                      <input required value={newBanner.title} onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })} placeholder="Banner Headline" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                      <input required value={newBanner.subtitle} onChange={(e) => setNewBanner({ ...newBanner, subtitle: e.target.value })} placeholder="Banner Subtitle" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                      <div className="grid grid-cols-2 gap-2">
                        <input value={newBanner.badge} onChange={(e) => setNewBanner({ ...newBanner, badge: e.target.value })} placeholder="Badge (e.g. Offer)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                        <select value={newBanner.bg_theme} onChange={(e) => setNewBanner({ ...newBanner, bg_theme: e.target.value })} className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
                          <option value="saffron">Saffron Theme</option>
                          <option value="navy">Navy Theme</option>
                          <option value="emerald">Emerald Theme</option>
                        </select>
                      </div>
                      <button className="w-full py-2.5 rounded-xl bg-navy-900 text-white text-xs font-bold">Publish Banner</button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* 5. CITIES & ROUTES */}
            {tab === 'routes' && (
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900">Operating Indian Cities ({cities.length})</h3>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {cities.map((c) => (
                      <div key={c.id} className="py-2 flex items-center justify-between">
                        <div><strong>{c.name}</strong> <span className="text-slate-500">({c.state})</span></div>
                        <span className="px-2 py-0.5 rounded bg-slate-100 font-bold">Surge {c.surge_multiplier}×</span>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/admin/cities', { method: 'POST', body: JSON.stringify(newCity) });
                      setNewCity({ name: '', state: '', lat: 22.97, lng: 78.65, surge_multiplier: 1.0 });
                      flash('City added!');
                      loadAll();
                    }}
                    className="grid grid-cols-3 gap-2 pt-2 border-t"
                  >
                    <input required value={newCity.name} onChange={(e) => setNewCity({ ...newCity, name: e.target.value })} placeholder="City" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                    <input required value={newCity.state} onChange={(e) => setNewCity({ ...newCity, state: e.target.value })} placeholder="State" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                    <button className="rounded-xl bg-navy-900 text-white text-xs font-bold">Add City</button>
                  </form>
                </div>

                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900">Popular Corridors ({routes.length})</h3>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {routes.map((r) => (
                      <div key={r.id} className="py-2 flex items-center justify-between">
                        <div><strong>{r.origin_city} → {r.destination_city}</strong> <span className="text-slate-500">({r.distance_km} km)</span></div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-brand-700">{formatINR(r.suggested_fare)}</span>
                          <button onClick={async () => { await apiFetch(`/admin/routes/${r.id}`, { method: 'DELETE' }); loadAll(); }} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await apiFetch('/admin/routes', { method: 'POST', body: JSON.stringify(newRoute) });
                      flash('Corridor added!');
                      loadAll();
                    }}
                    className="grid grid-cols-4 gap-2 pt-2 border-t"
                  >
                    <input required value={newRoute.origin_city} onChange={(e) => setNewRoute({ ...newRoute, origin_city: e.target.value })} placeholder="From" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
                    <input required value={newRoute.destination_city} onChange={(e) => setNewRoute({ ...newRoute, destination_city: e.target.value })} placeholder="To" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
                    <input type="number" value={newRoute.suggested_fare} onChange={(e) => setNewRoute({ ...newRoute, suggested_fare: Number(e.target.value) })} placeholder="Fare ₹" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
                    <button className="rounded-xl bg-brand-600 text-white text-xs font-bold">Add</button>
                  </form>
                </div>
              </div>
            )}

            {/* 6. PROMO CODES */}
            {tab === 'promos' && (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-3">
                  {promos.map((p) => (
                    <div key={p.id} className="bg-white rounded-2xl p-4 border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="font-extrabold text-brand-700">{p.code}</div>
                        <div className="text-xs text-slate-600">{p.description} • Used {p.used_count}/{p.usage_limit}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={async () => { await apiFetch(`/admin/promos/${p.id}`, { method: 'PATCH', body: JSON.stringify({ is_active: !p.is_active }) }); loadAll(); }} className={`px-3 py-1 rounded-full text-[11px] font-bold ${p.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                          {p.is_active ? 'ACTIVE' : 'PAUSED'}
                        </button>
                        <button onClick={async () => { await apiFetch(`/admin/promos/${p.id}`, { method: 'DELETE' }); loadAll(); }} className="p-1.5 text-rose-500"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/admin/promos', { method: 'POST', body: JSON.stringify(newPromo) });
                    setNewPromo({ code: '', description: '', discount_type: 'flat', discount_value: 300, min_order_value: 1500 });
                    flash('Promo code created!');
                    loadAll();
                  }}
                  className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 space-y-3 h-fit"
                >
                  <h3 className="font-extrabold text-navy-900">Create Promo Code</h3>
                  <input required value={newPromo.code} onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value.toUpperCase() })} placeholder="Code (e.g. SAVE300)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold uppercase" />
                  <input required value={newPromo.description} onChange={(e) => setNewPromo({ ...newPromo, description: e.target.value })} placeholder="Description" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <div className="grid grid-cols-3 gap-2">
                    <select value={newPromo.discount_type} onChange={(e) => setNewPromo({ ...newPromo, discount_type: e.target.value })} className="rounded-xl border border-slate-300 px-2 py-2 text-xs">
                      <option value="flat">Flat ₹</option>
                      <option value="percent">Percent %</option>
                    </select>
                    <input type="number" value={newPromo.discount_value} onChange={(e) => setNewPromo({ ...newPromo, discount_value: Number(e.target.value) })} className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
                    <input type="number" value={newPromo.min_order_value} onChange={(e) => setNewPromo({ ...newPromo, min_order_value: Number(e.target.value) })} placeholder="Min ₹" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
                  </div>
                  <button className="w-full py-2.5 rounded-xl bg-brand-600 text-white text-sm font-bold">Launch Promo</button>
                </form>
              </div>
            )}

            {/* 7. KYC QUEUE */}
            {tab === 'kyc' && overview && (
              <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900">Pending User / Owner / Driver KYC ({overview.pendingKycUsers.length})</h3>
                  {overview.pendingKycUsers.length === 0 ? <p className="text-xs text-slate-500">All user KYC cleared!</p> : overview.pendingKycUsers.map((u) => (
                    <div key={u.id} className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                      <div><strong>{u.name}</strong> ({u.role})<div>GST: {u.gstin || '—'} • DL: {u.dl_number || '—'}</div></div>
                      <div className="flex gap-1.5">
                        <button onClick={() => handleKycUser(u.id, 'verified')} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Approve</button>
                        <button onClick={() => handleKycUser(u.id, 'rejected')} className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold"><XCircle className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900">Pending Truck RC / Insurance KYC ({overview.pendingKycVehicles.length})</h3>
                  {overview.pendingKycVehicles.length === 0 ? <p className="text-xs text-slate-500">All truck documents verified!</p> : overview.pendingKycVehicles.map((v) => (
                    <div key={v.id} className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                      <div><strong>{v.reg_no}</strong> ({v.model_name})<div>RC: {v.rc_number || '—'} • Owner: {v.owner_name}</div></div>
                      <div className="flex gap-1.5">
                        <button onClick={() => handleKycVehicle(v.id, 'verified')} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Verify</button>
                        <button onClick={() => handleKycVehicle(v.id, 'rejected')} className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold">Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 8. USERS */}
            {tab === 'users' && (
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b text-slate-600 uppercase">
                      <tr><th className="text-left px-4 py-3">Name</th><th className="text-left px-4 py-3">Role</th><th className="text-left px-4 py-3">Phone</th><th className="text-right px-4 py-3">Wallet</th><th className="text-center px-4 py-3">KYC</th><th className="text-right px-4 py-3">Quick Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-bold">{u.name}</td>
                          <td className="px-4 py-3 uppercase font-semibold text-slate-600">{u.role}</td>
                          <td className="px-4 py-3">{u.phone}</td>
                          <td className="px-4 py-3 text-right font-bold">{formatINR(u.wallet_balance)}</td>
                          <td className="px-4 py-3 text-center"><span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${u.kyc_status === 'verified' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{u.kyc_status}</span></td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={async () => { await apiFetch(`/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ wallet_adjust: 1000, wallet_reason: 'Admin bonus credit' }) }); flash(`Credited ₹1,000 to ${u.name}`); loadAll(); }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold hover:bg-emerald-100"
                            >
                              +₹1,000
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 9. PAYOUTS & TICKETS */}
            {tab === 'payouts' && (
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900 flex items-center gap-1.5"><IndianRupee className="w-4 h-4 text-emerald-600" /> Fleet Owner Payout Queue</h3>
                  {payouts.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs gap-2">
                      <div>
                        <div className="font-extrabold text-navy-900">{formatINR(p.amount)} — {p.owner_company || p.owner_name}</div>
                        <div className="text-slate-500">A/C: {p.bank_account_no} • IFSC: {p.bank_ifsc} {p.utr_number ? `• UTR: ${p.utr_number}` : ''}</div>
                      </div>
                      {p.status === 'pending' ? (
                        <div className="flex gap-1.5">
                          <button onClick={() => handlePayout(p.id, 'paid')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Mark Paid</button>
                          <button onClick={() => handlePayout(p.id, 'rejected')} className="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-700 font-bold">Reject</button>
                        </div>
                      ) : <span className="font-bold uppercase text-emerald-700">{p.status}</span>}
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
                  <h3 className="font-extrabold text-navy-900 flex items-center gap-1.5"><LifeBuoy className="w-4 h-4 text-brand-600" /> Support Tickets</h3>
                  {tickets.map((tk) => (
                    <div key={tk.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                      <div className="flex justify-between"><strong className="text-navy-900">{tk.ticket_code}: {tk.subject}</strong><span className="uppercase font-bold text-amber-700">{tk.status}</span></div>
                      <p className="text-slate-600">{tk.description}</p>
                      {tk.status !== 'resolved' && (
                        <button onClick={async () => { await apiFetch(`/admin/tickets/${tk.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved', resolution_note: 'Resolved by Admin' }) }); flash('Ticket marked resolved'); loadAll(); }} className="px-3 py-1 rounded-lg bg-navy-900 text-white font-bold">
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 10. AUDIT LOGS */}
            {tab === 'audit' && overview && (
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b text-slate-600 uppercase">
                    <tr><th className="text-left px-4 py-3">Time</th><th className="text-left px-4 py-3">Actor</th><th className="text-left px-4 py-3">Action</th><th className="text-left px-4 py-3">Details</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                        <td className="px-4 py-2.5 font-bold">{l.actor_name || 'System'}</td>
                        <td className="px-4 py-2.5 font-mono text-brand-700 font-bold">{l.action}</td>
                        <td className="px-4 py-2.5 text-slate-600">{l.details || l.entity_type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {docModal && (
        <LRInvoiceModal booking={docModal.booking} company={settings || undefined} mode={docModal.mode} onClose={() => setDocModal(null)} />
      )}
    </div>
  );
}
