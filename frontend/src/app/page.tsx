'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Truck, MapPin, ArrowRight, ShieldCheck, FileText, Navigation,
  IndianRupee, Smartphone, CheckCircle2, PhoneCall, Clock, Star,
  ChevronDown, Tag, Users, Building2, Gauge, Award, Sparkles
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { apiFetch, clearAuth, formatINR, formatWeight, getStoredUser } from '@/lib/api';
import { homeText, type Lang } from '@/lib/i18n';
import type { BootstrapData, QuoteResult, User, VehicleType } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const [lang, setLang] = useState<Lang>('en');
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);

  // Instant Fare Estimator State
  const [pickupCity, setPickupCity] = useState('Mumbai');
  const [dropCity, setDropCity] = useState('Pune');
  const [vehicleTypeId, setVehicleTypeId] = useState('vt-20ft');
  const [helpers, setHelpers] = useState(0);
  const [promoCode, setPromoCode] = useState('');
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  // Fleet filter
  const [fleetCat, setFleetCat] = useState<string>('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const t = homeText[lang];

  useEffect(() => {
    setUser(getStoredUser());
    apiFetch<BootstrapData>('/public/bootstrap')
      .then((res) => {
        setData(res);
        if (res.settings?.default_language) setLang(res.settings.default_language);
        if (res.vehicleTypes?.length) {
          const defaultVt = res.vehicleTypes.find((v) => v.id === 'vt-20ft') || res.vehicleTypes[0];
          setVehicleTypeId(defaultVt.id);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  // Auto calculate quote whenever estimator inputs change
  useEffect(() => {
    if (!data || !pickupCity || !dropCity || !vehicleTypeId) return;
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      setQuoteError('');
      apiFetch<{ quote: QuoteResult }>('/public/quote', {
        method: 'POST',
        body: JSON.stringify({
          pickupCity,
          dropCity,
          vehicleTypeId,
          loadingHelpers: helpers,
          promoCode: promoCode || undefined,
        }),
      })
        .then((res) => setQuote(res.quote))
        .catch((err: Error) => setQuoteError(err.message))
        .finally(() => setQuoteLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [data, pickupCity, dropCity, vehicleTypeId, helpers, promoCode]);

  const filteredFleet = useMemo(() => {
    const list = data?.vehicleTypes || [];
    if (fleetCat === 'all') return list;
    return list.filter((v) => v.category === fleetCat);
  }, [data, fleetCat]);

  const handleBookFromQuote = () => {
    const qs = new URLSearchParams({
      pickup: pickupCity,
      drop: dropCity,
      vehicle: vehicleTypeId,
      helpers: String(helpers),
      promo: promoCode,
    });
    router.push(`/customer?${qs.toString()}`);
  };

  const applyRoute = (origin: string, dest: string, vtId?: string) => {
    setPickupCity(origin);
    setDropCity(dest);
    if (vtId) setVehicleTypeId(vtId);
    document.getElementById('estimator')?.scrollIntoView({ behavior: 'smooth' });
  };

  const brandName = data?.settings?.brand_name || 'TruckBharat';

  const faqs = [
    {
      q: 'Can I book both mini trucks (Tata Ace) and heavy highway trucks (32ft MXL)?',
      a: 'Yes! From intra-city 3-wheelers & Tata Ace (Chota Hathi) to Bolero Pickup, Tata 407, 14ft trucks, 20ft/32ft containers, and 25-ton trailers — everything is bookable instantly or via competitive bidding.',
    },
    {
      q: 'Is GST invoice, Digital LR (Bilty) & E-Way Bill supported?',
      a: 'Yes. Every booking generates a printable Digital LR (Lorry Receipt) and GST Tax Invoice under SAC 996511. Admin can configure 5% RCM or 18% Forward Charge GST, and the system automatically flags E-Way Bill requirements above ₹50,000.',
    },
    {
      q: 'How easy is it for Indian truck drivers to use the Driver App?',
      a: 'Very simple! Built like Ola/Uber cab apps with a 1-tap Hindi/English (हिं/EN) toggle, huge Duty ON/OFF button, clear Accept/Reject trip card with bold ₹ payout, OTP trip start, free waiting/detention timer, POD upload, and SOS button.',
    },
    {
      q: 'Can the business owner change pricing, commission & banners without a developer?',
      a: 'Yes! The Admin Dashboard gives full dynamic control over vehicle rate cards, per-km rates, waiting charges, surge multipliers, commission %, TDS %, GST mode, promo codes, homepage banners, cities, routes, and feature toggles.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        brandName={brandName}
        lang={lang}
        onLangChange={setLang}
        user={user}
        onLogout={() => {
          clearAuth();
          setUser(null);
        }}
        announcement={data?.settings?.announcement_bar}
      />

      {/* HERO SECTION WITH LIVE FARE ESTIMATOR */}
      <section id="estimator" className="relative bg-navy-950 text-white overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="/images/hero-truck.jpg"
            alt="Modern commercial logistics container truck on Indian expressway"
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-navy-950 via-navy-950/88 to-navy-900/45" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-600/20 border border-brand-500/40 text-brand-200 text-xs font-bold tracking-wider uppercase">
                <Sparkles className="w-3.5 h-3.5 text-brand-500" />
                {t.heroTag}
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-white">
                {t.heroTitle}
              </h1>

              <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                {t.heroSubtitle}
              </p>

              {/* CTA Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/customer"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-lg shadow-brand-600/30 transition"
                >
                  <Truck className="w-5 h-5" /> {t.bookNow}
                </Link>
                <Link
                  href="/owner"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold backdrop-blur-sm transition"
                >
                  <Building2 className="w-4 h-4 text-brand-400" /> {t.partnerCta}
                </Link>
                <Link
                  href="/driver"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-600 text-white font-bold transition"
                >
                  <Smartphone className="w-4 h-4" /> {t.driverCta} (हिं/EN)
                </Link>
              </div>

              {/* Trust KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-white/15">
                <div>
                  <div className="text-2xl font-extrabold text-white tabular-nums">
                    {(data?.stats?.total_trips ?? 12450).toLocaleString('en-IN')}+
                  </div>
                  <div className="text-xs text-slate-300 font-medium">Trips Completed</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-brand-400 tabular-nums">
                    {(data?.stats?.verified_trucks ?? 1840).toLocaleString('en-IN')}+
                  </div>
                  <div className="text-xs text-slate-300 font-medium">RC-Verified Trucks</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-white tabular-nums">
                    {data?.stats?.cities_covered ?? 16}+ Hubs
                  </div>
                  <div className="text-xs text-slate-300 font-medium">Pan-India Network</div>
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-emerald-400">SAC {data?.settings?.sac_code || '996511'}</div>
                  <div className="text-xs text-slate-300 font-medium">GST & Digital LR Ready</div>
                </div>
              </div>
            </div>

            {/* Right: Instant Fare Estimator Card */}
            <div className="lg:col-span-5">
              <div className="bg-white text-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200/60">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-navy-900">Instant Truck Fare Quote</h2>
                    <p className="text-xs text-slate-500">Live rate card • GST & toll included</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                    Live Rate
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1 mb-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Pickup City
                      </label>
                      <select
                        value={pickupCity}
                        onChange={(e) => setPickupCity(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {(data?.cities || [{ id: '1', name: 'Mumbai', state: 'MH' }]).map((c) => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1 mb-1">
                        <MapPin className="w-3.5 h-3.5 text-rose-600" /> Drop City
                      </label>
                      <select
                        value={dropCity}
                        onChange={(e) => setDropCity(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {(data?.cities || [{ id: '2', name: 'Pune', state: 'MH' }]).map((c) => (
                          <option key={c.id} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide flex items-center gap-1 mb-1">
                      <Truck className="w-3.5 h-3.5 text-brand-600" /> Select Truck Type
                    </label>
                    <select
                      value={vehicleTypeId}
                      onChange={(e) => setVehicleTypeId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      {(data?.vehicleTypes || []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {lang === 'hi' ? v.name_hi : v.name} — {formatWeight(v.capacity_kg)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1 block">
                        Loading Helpers
                      </label>
                      <select
                        value={helpers}
                        onChange={(e) => setHelpers(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                      >
                        {[0, 1, 2, 3, 4].map((n) => (
                          <option key={n} value={n}>{n === 0 ? 'Self / None' : `${n} Helper${n > 1 ? 's' : ''}`}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wide mb-1 block">
                        Promo Code
                      </label>
                      <input
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                        placeholder="FIRST500"
                        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold uppercase placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>
                  </div>

                  {/* Quote Output Box */}
                  <div className="rounded-2xl bg-slate-900 text-white p-4 mt-2 space-y-2">
                    {quoteLoading || loading ? (
                      <div className="text-sm text-slate-300 py-3 text-center">Calculating live freight rate…</div>
                    ) : quoteError ? (
                      <div className="text-xs text-rose-300 py-2">{quoteError}</div>
                    ) : quote ? (
                      <>
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span>Est. Distance: <strong className="text-white">{quote.distanceKm} km</strong></span>
                          <span>Transit: <strong className="text-white">~{quote.estimatedHours} hrs</strong></span>
                        </div>
                        <div className="flex items-baseline justify-between border-t border-white/10 pt-2">
                          <div>
                            <div className="text-[11px] text-slate-300">Estimated Freight Fare</div>
                            <div className="text-3xl font-extrabold text-brand-400 tabular-nums">
                              {formatINR(quote.totalFare)}
                            </div>
                          </div>
                          <div className="text-right text-[11px] text-slate-300">
                            <div>Toll est: {formatINR(quote.tollEstimate)}</div>
                            <div>
                              {quote.gstMode === 'rcm_5'
                                ? `GST 5% RCM (${formatINR(quote.gstAmount)})`
                                : quote.gstMode === 'forward_18'
                                ? `Incl. 18% GST`
                                : 'GST Exempt'}
                            </div>
                          </div>
                        </div>
                        {quote.promoApplied && (
                          <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                            <Tag className="w-3 h-3" /> {quote.promoApplied} applied — saved {formatINR(quote.discountAmount)}!
                          </div>
                        )}
                        {quote.promoError && (
                          <div className="text-[11px] text-amber-300">{quote.promoError}</div>
                        )}
                      </>
                    ) : null}
                  </div>

                  <button
                    onClick={handleBookFromQuote}
                    className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm shadow-lg shadow-brand-600/25 flex items-center justify-center gap-2 transition"
                  >
                    Proceed to Book This Truck <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-[11px] text-center text-slate-500">
                    Instant Booking or Competitive Bidding • Digital LR / Bilty Included
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4 PORTAL ROLE CARDS — Crystal clear marketplace ecosystem */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10 w-full">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              href: '/customer',
              title: 'Customer Booking App',
              sub: 'Book trucks, track live GPS, download LR & GST Invoice.',
              badge: 'Shipper / Business',
              icon: PackageIcon,
              color: 'from-brand-600 to-orange-500',
            },
            {
              href: '/owner',
              title: 'Truck Owner Portal',
              sub: 'Live load board, accept or bid, manage fleet RC & payouts.',
              badge: 'Fleet Partner',
              icon: Truck,
              color: 'from-navy-900 to-slate-800',
            },
            {
              href: '/driver',
              title: 'Driver Partner App',
              sub: 'Cab-style easy UI, Hindi/EN toggle, Duty ON/OFF, OTP & POD.',
              badge: 'Mobile-First PWA',
              icon: Smartphone,
              color: 'from-emerald-600 to-teal-600',
            },
            {
              href: '/admin',
              title: 'Admin Control Center',
              sub: 'Dynamic rate cards, GST, commission %, CMS, KYC & analytics.',
              badge: 'Business Owner',
              icon: Gauge,
              color: 'from-indigo-700 to-blue-600',
            },
          ].map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group bg-white rounded-2xl p-5 shadow-lg shadow-slate-900/5 border border-slate-200/80 hover:border-brand-300 hover:-translate-y-1 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${card.color} text-white flex items-center justify-center shadow-md`}>
                    <card.icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    {card.badge}
                  </span>
                </div>
                <h3 className="font-extrabold text-navy-900 text-base group-hover:text-brand-600 transition">
                  {card.title}
                </h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.sub}</p>
              </div>
              <div className="mt-4 text-xs font-bold text-brand-600 inline-flex items-center gap-1">
                Launch Portal <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* DYNAMIC CMS BANNERS (editable from Admin) */}
      {data?.banners && data.banners.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 w-full">
          <div className="grid md:grid-cols-2 gap-5">
            {data.banners.map((b) => (
              <div
                key={b.id}
                className={`rounded-2xl p-6 text-white flex flex-col justify-between shadow-md ${
                  b.bg_theme === 'navy'
                    ? 'bg-gradient-to-br from-navy-900 to-slate-800'
                    : b.bg_theme === 'emerald'
                    ? 'bg-gradient-to-br from-emerald-700 to-teal-600'
                    : 'bg-gradient-to-br from-brand-600 to-amber-600'
                }`}
              >
                <div>
                  {b.badge && (
                    <span className="inline-block px-2.5 py-1 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider mb-3">
                      {b.badge}
                    </span>
                  )}
                  <h3 className="text-xl font-extrabold">{b.title}</h3>
                  <p className="text-sm text-white/85 mt-1.5">{b.subtitle}</p>
                </div>
                <Link
                  href={b.cta_link}
                  className="mt-5 inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-xl bg-white text-navy-900 text-xs font-extrabold hover:bg-slate-100 transition"
                >
                  {b.cta_text} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TRUCK FLEET SHOWCASE (Dynamic from Admin DB) */}
      <section id="fleet" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Pan-India Fleet</span>
            <h2 className="text-3xl font-extrabold text-navy-900 mt-1">{t.fleetTitle}</h2>
            <p className="text-slate-600 text-sm mt-1 max-w-2xl">{t.fleetSub}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'All Trucks' },
              { id: 'mini', label: 'Mini (≤750kg)' },
              { id: 'lcv', label: 'LCV / Pickup' },
              { id: 'medium', label: '14ft Medium' },
              { id: 'container', label: 'Containers' },
              { id: 'trailer', label: 'Heavy Trailer' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFleetCat(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  fleetCat === tab.id
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredFleet.map((vt: VehicleType) => (
            <div
              key={vt.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-brand-400 hover:shadow-lg transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
                    <Truck className="w-6 h-6" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                    {vt.body_type}
                  </span>
                </div>
                <h3 className="font-extrabold text-navy-900 text-base">
                  {lang === 'hi' ? vt.name_hi : vt.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{vt.description}</p>
                <div className="mt-4 space-y-1.5 text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Capacity</span>
                    <span className="font-bold">{formatWeight(vt.capacity_kg)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Dimensions</span>
                    <span className="font-semibold">{vt.dimensions_ft}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Base Fare</span>
                    <span className="font-bold text-brand-600">{formatINR(vt.base_fare)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Rate / km</span>
                    <span className="font-bold">₹{vt.per_km_rate}/km</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  setVehicleTypeId(vt.id);
                  document.getElementById('estimator')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="mt-4 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-brand-600 text-white text-xs font-bold transition"
              >
                Select & Estimate Fare
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* MOBILE APP / DRIVER EXPERIENCE SHOWCASE */}
      <section className="bg-navy-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/10">
              <img
                src="/images/driver-app.jpg"
                alt="Indian commercial truck driver using TruckBharat smartphone app inside cabin"
                className="w-full h-[360px] object-cover"
              />
              <div className="absolute bottom-4 left-4 right-4 bg-navy-950/90 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-emerald-400 font-bold uppercase tracking-wider">● Duty ON — ड्यूटी चालू</div>
                  <div className="text-sm font-bold text-white mt-0.5">Mumbai → Pune • ₹10,022 Payout</div>
                </div>
                <Link href="/driver" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold whitespace-nowrap">
                  Try Driver App
                </Link>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-400">
              <Smartphone className="w-4 h-4" /> Web + Installable Android PWA + Mobile API
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight">
              So Simple Any Indian Driver Can Use It in 10 Seconds
            </h2>
            <p className="text-slate-300 leading-relaxed">
              Just like familiar cab apps (Ola/Uber/Porter), our Driver Partner interface uses big thumb-friendly buttons,
              instant Hindi/English switching, clear ₹ earnings, OTP loading start, auto waiting/detention timer, and 1-tap SOS support.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              {[
                'One-tap Hindi / English (हिं / EN)',
                'Big Green ACCEPT / Red SKIP alerts',
                'Auto Waiting & Detention Timer',
                'Digital POD photo & receiver sign',
                'Fleet Owner Load Board & Bidding',
                'API-ready for Android & iOS Apps',
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2 text-slate-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/driver" className="px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 font-bold text-sm transition">
                Open Driver App Demo
              </Link>
              <a
                href={data?.settings?.play_store_url || '#'}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 font-bold text-sm transition"
              >
                Google Play (Coming Soon / PWA Ready)
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* POPULAR INDIA CORRIDORS */}
      <section id="routes" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full">
        <div className="mb-8">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Inter-City FTL Network</span>
          <h2 className="text-3xl font-extrabold text-navy-900 mt-1">{t.routesTitle}</h2>
          <p className="text-slate-600 text-sm mt-1">{t.routesSub}</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="text-left px-5 py-3.5 font-bold">Route Corridor</th>
                  <th className="text-left px-5 py-3.5 font-bold">Distance</th>
                  <th className="text-left px-5 py-3.5 font-bold">Est. Transit</th>
                  <th className="text-left px-5 py-3.5 font-bold">Suggested Truck</th>
                  <th className="text-right px-5 py-3.5 font-bold">Indicative Fare</th>
                  <th className="text-right px-5 py-3.5 font-bold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.routes || []).map((r) => (
                  <tr key={r.id} className="hover:bg-orange-50/40 transition">
                    <td className="px-5 py-3.5 font-bold text-navy-900">
                      {r.origin_city} <span className="text-brand-600 mx-1">→</span> {r.destination_city}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">{r.distance_km} km</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.estimated_hours} hrs</td>
                    <td className="px-5 py-3.5 text-slate-700">{r.vehicle_type_name || '20 ft Container'}</td>
                    <td className="px-5 py-3.5 text-right font-extrabold text-navy-900 tabular-nums">
                      {formatINR(r.suggested_fare)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        onClick={() => applyRoute(r.origin_city, r.destination_city, r.default_vehicle_type_id)}
                        className="px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white text-xs font-bold transition"
                      >
                        Get Quote
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* INDIA COMPLIANCE & TRUST */}
      <section className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900">Built for Indian Transport Compliance</h2>
            <p className="text-sm text-slate-600 mt-2">Everything businesses, transporters, and GST accountants expect out of the box.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { icon: FileText, title: 'Digital LR / Bilty', desc: 'Auto-generated electronic Lorry Receipt with consignor, consignee & goods details.' },
              { icon: IndianRupee, title: 'GST RCM & Forward', desc: 'Switch 5% RCM or 18% Forward Charge under SAC 996511 with instant PDF invoice.' },
              { icon: ShieldCheck, title: 'E-Way Bill & KYC', desc: 'Auto-flag E-Way Bill > ₹50,000 plus RC, Insurance, Permit & DL verification center.' },
              { icon: Navigation, title: 'Live GPS Tracking', desc: 'Shareable public trip tracking links for customers, factories, and warehouses.' },
            ].map((item) => (
              <div key={item.title} className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="w-10 h-10 rounded-xl bg-brand-600/10 text-brand-600 flex items-center justify-center mb-3">
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-navy-900">{item.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PROMO CODES & FAQ */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">Active Offers</span>
          <h2 className="text-2xl font-extrabold text-navy-900">Save More on Every Dispatch</h2>
          {(data?.promos || []).map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-dashed border-brand-300 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-700">
                  <Tag className="w-4 h-4" /> {p.code}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">{p.description}</div>
              </div>
              <button
                onClick={() => {
                  setPromoCode(p.code);
                  document.getElementById('estimator')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold shrink-0 hover:bg-brand-700"
              >
                Apply
              </button>
            </div>
          ))}
        </div>

        <div className="lg:col-span-7 space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-brand-600">FAQ</span>
          <h2 className="text-2xl font-extrabold text-navy-900 mb-3">Frequently Asked Questions</h2>
          {faqs.map((f, i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full px-5 py-4 flex items-center justify-between text-left font-bold text-sm text-navy-900"
              >
                {f.q}
                <ChevronDown className={`w-4 h-4 text-slate-500 transition ${openFaq === i ? 'rotate-180' : ''}`} />
              </button>
              {openFaq === i && <div className="px-5 pb-4 text-xs text-slate-600 leading-relaxed">{f.a}</div>}
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-navy-950 text-slate-300 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center gap-2 text-white font-extrabold text-lg">
              <Truck className="w-5 h-5 text-brand-500" /> {brandName}
            </div>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {data?.settings?.company_legal_name || `${brandName} Logistics Technologies Pvt. Ltd.`}
              <br />
              {data?.settings?.company_address}
            </p>
            <div className="text-[11px] text-slate-400 mt-2">
              GSTIN: <span className="text-white font-semibold">{data?.settings?.company_gstin}</span>
            </div>
          </div>

          <div>
            <div className="text-white font-bold text-sm mb-3">Marketplaces & Portals</div>
            <ul className="space-y-2 text-xs">
              <li><Link href="/customer" className="hover:text-brand-400">Customer Truck Booking</Link></li>
              <li><Link href="/owner" className="hover:text-brand-400">Truck Owner / Fleet Portal</Link></li>
              <li><Link href="/driver" className="hover:text-brand-400">Driver Partner App (हिं/EN)</Link></li>
              <li><Link href="/admin" className="hover:text-brand-400">Business Owner Admin Dashboard</Link></li>
              <li><Link href="/track/TB-2026-1001" className="hover:text-brand-400">Track Live Shipment</Link></li>
            </ul>
          </div>

          <div>
            <div className="text-white font-bold text-sm mb-3">Platform Capabilities</div>
            <ul className="space-y-2 text-xs text-slate-400">
              <li className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-brand-500" /> Instant Quote & Open Bidding</li>
              <li className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-brand-500" /> Fleet & Driver Dispatch</li>
              <li className="flex items-center gap-1.5"><Award className="w-3.5 h-3.5 text-brand-500" /> Digital LR & GST Invoice</li>
              <li className="flex items-center gap-1.5"><Star className="w-3.5 h-3.5 text-brand-500" /> Docker & VPS Ready</li>
            </ul>
          </div>

          <div>
            <div className="text-white font-bold text-sm mb-3">24×7 Transport Helpline</div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-white font-bold">
                <PhoneCall className="w-4 h-4 text-brand-500" /> {data?.settings?.support_phone || '+91 1800-120-8782'}
              </div>
              <div>WhatsApp: {data?.settings?.support_whatsapp || '+91 98200 12345'}</div>
              <div>Email: {data?.settings?.support_email || 'support@truckbharat.in'}</div>
              <Link href="/login" className="inline-block mt-3 px-4 py-2 rounded-xl bg-brand-600 text-white font-bold hover:bg-brand-700 transition">
                Login / Try All Demo Roles
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-[11px] text-slate-500">
          © {new Date().getFullYear()} {brandName}. Built for Indian Logistics — API-first for Web & Mobile Apps.
        </div>
      </footer>
    </div>
  );
}

function PackageIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.5 9.4 7.55 4.24" />
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.29 7 12 12 20.71 7" />
      <line x1="12" x2="12" y1="22" y2="12" />
    </svg>
  );
}
