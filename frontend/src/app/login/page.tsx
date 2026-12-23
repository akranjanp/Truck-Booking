'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Truck, ShieldCheck, Smartphone, Building2, UserCheck, ArrowRight, KeyRound } from 'lucide-react';
import { apiFetch, setAuth } from '@/lib/api';
import type { User, UserRole } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'otp' | 'password' | 'register'>('otp');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('123456');
  const [otpSent, setOtpSent] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'customer' | 'owner' | 'driver'>('customer');
  const [companyName, setCompanyName] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [dlNumber, setDlNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const routeByRole = (r: UserRole) => {
    if (r === 'admin') router.push('/admin');
    else if (r === 'owner') router.push('/owner');
    else if (r === 'driver') router.push('/driver');
    else router.push('/customer');
  };

  const handleDemoLogin = async (demoRole: UserRole) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role: demoRole }),
      });
      setAuth(res.token, res.user);
      routeByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setError('');
    setLoading(true);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, otp, role, name: name || undefined }),
      });
      setAuth(res.token, res.user);
      routeByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setAuth(res.token, res.user);
      routeByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name, phone, password, role,
          company_name: companyName || undefined,
          city,
          dl_number: role === 'driver' ? dlNumber : undefined,
        }),
      });
      setAuth(res.token, res.user);
      routeByRole(res.user.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,#ea580c25,transparent_45%),radial-gradient(circle_at_bottom_left,#1e3a8a35,transparent_45%)]" />
      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: One-Click Demo Switcher */}
        <div className="lg:col-span-5 bg-navy-900 border border-white/10 rounded-3xl p-6 sm:p-8 text-white flex flex-col justify-between">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 mb-6">
              <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-extrabold tracking-tight">TruckBharat</div>
                <div className="text-[10px] uppercase tracking-widest text-brand-400 font-bold">Unified Marketplace Access</div>
              </div>
            </Link>
            <h1 className="text-2xl font-extrabold">One-Click Demo Access</h1>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Test all four marketplace portals immediately with pre-seeded Indian routes, GST invoices, live load board, and Hindi/English driver app.
            </p>

            <div className="mt-5 space-y-2.5">
              {[
                { role: 'admin' as UserRole, label: 'Admin Dashboard', desc: 'Rajesh Sharma • Full Dynamic Control', icon: ShieldCheck, cls: 'bg-indigo-600/20 border-indigo-400/30 hover:bg-indigo-600/35' },
                { role: 'customer' as UserRole, label: 'Customer Booking App', desc: 'Ankit Agarwal • Steel & Traders', icon: UserCheck, cls: 'bg-brand-600/20 border-brand-400/30 hover:bg-brand-600/35' },
                { role: 'owner' as UserRole, label: 'Truck Owner Portal', desc: 'Vikram Singh • Singh Highway Roadlines', icon: Building2, cls: 'bg-sky-600/20 border-sky-400/30 hover:bg-sky-600/35' },
                { role: 'driver' as UserRole, label: 'Driver App (हिं / EN)', desc: 'Ramesh Yadav • MH-12-TR-4582', icon: Smartphone, cls: 'bg-emerald-600/20 border-emerald-400/30 hover:bg-emerald-600/35' },
              ].map((d) => (
                <button
                  key={d.role}
                  disabled={loading}
                  onClick={() => handleDemoLogin(d.role)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition flex items-center justify-between ${d.cls}`}
                >
                  <div className="flex items-center gap-3">
                    <d.icon className="w-5 h-5 shrink-0" />
                    <div>
                      <div className="text-sm font-bold">{d.label}</div>
                      <div className="text-[11px] text-slate-300">{d.desc}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 opacity-80" />
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 text-[11px] text-slate-400 flex items-center gap-2">
            <KeyRound className="w-3.5 h-3.5 text-brand-400 shrink-0" />
            <span>Demo Password: <strong className="text-white">Demo@123</strong> • Demo OTP: <strong className="text-white">123456</strong></span>
          </div>
        </div>

        {/* Right: Real Auth Forms */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl mb-6">
            {([
              ['otp', 'Mobile OTP Login'],
              ['password', 'Password Login'],
              ['register', 'New Account'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                  mode === m ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {error && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {mode === 'otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Select Role (for new number)</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['customer', 'owner', 'driver'] as const).map((r) => (
                    <button
                      type="button"
                      key={r}
                      onClick={() => setRole(r)}
                      className={`py-2 rounded-xl border text-xs font-bold capitalize transition ${
                        role === r ? 'bg-brand-50 border-brand-500 text-brand-700' : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {r === 'owner' ? 'Truck Owner' : r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">10-Digit Indian Mobile Number</label>
                <div className="flex gap-2">
                  <span className="inline-flex items-center px-3 rounded-xl bg-slate-100 border border-slate-300 text-sm font-bold text-slate-600">+91</span>
                  <input
                    required
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="9811100002"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={phone.length !== 10 || loading}
                    className="px-4 rounded-xl bg-navy-900 text-white text-xs font-bold disabled:opacity-50"
                  >
                    Send OTP
                  </button>
                </div>
                {otpSent && <p className="text-[11px] text-emerald-700 mt-1 font-semibold">Demo OTP sent: use 123456</p>}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Enter OTP</label>
                <input
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold tracking-widest focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading || phone.length !== 10}
                className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm disabled:opacity-50"
              >
                {loading ? 'Verifying…' : 'Verify OTP & Login'}
              </button>
            </form>
          )}

          {mode === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number or Email</label>
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@truckbharat.in"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Demo@123"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm">
                {loading ? 'Signing in…' : 'Sign In'}
              </button>
              <div className="bg-slate-50 rounded-xl p-3 text-[11px] text-slate-600 space-y-1 border border-slate-200">
                <div><strong>Admin:</strong> admin@truckbharat.in / Demo@123</div>
                <div><strong>Customer:</strong> customer@truckbharat.in / Demo@123</div>
                <div><strong>Fleet Owner:</strong> owner@truckbharat.in / Demo@123</div>
                <div><strong>Driver:</strong> driver@truckbharat.in / Demo@123</div>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                {(['customer', 'owner', 'driver'] as const).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`py-2 rounded-xl border text-xs font-bold capitalize ${
                      role === r ? 'bg-brand-50 border-brand-500 text-brand-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {r === 'owner' ? 'Truck Owner' : r}
                  </button>
                ))}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
                <input required maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="10-Digit Mobile" className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 chars)" className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (e.g. Mumbai)" className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              </div>
              {role === 'driver' ? (
                <input required value={dlNumber} onChange={(e) => setDlNumber(e.target.value)} placeholder="Driving License No (e.g. MH14 20190012345)" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              ) : (
                <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company / Transport Name (Optional)" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" />
              )}
              <button type="submit" disabled={loading} className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm">
                {loading ? 'Creating account…' : 'Create Account & Continue'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
