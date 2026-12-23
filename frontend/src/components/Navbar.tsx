'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Truck, Menu, X, Globe, ShieldCheck, UserCircle2, Navigation } from 'lucide-react';
import type { Lang } from '@/lib/i18n';
import type { User } from '@/lib/types';

interface NavbarProps {
  brandName?: string;
  lang?: Lang;
  onLangChange?: (lang: Lang) => void;
  user?: User | null;
  onLogout?: () => void;
  announcement?: string;
}

export function Navbar({ brandName = 'TruckBharat', lang = 'en', onLangChange, user, onLogout, announcement }: NavbarProps) {
  const [open, setOpen] = useState(false);

  const dashboardHref =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'owner'
      ? '/owner'
      : user?.role === 'driver'
      ? '/driver'
      : '/customer';

  return (
    <header className="sticky top-0 z-40 w-full no-print">
      {announcement && (
        <div className="bg-navy-900 text-white text-xs py-1.5 px-4 text-center font-medium tracking-wide">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-500 shrink-0" />
            <span className="truncate">{announcement}</span>
          </span>
        </div>
      )}
      <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Brand */}
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md shadow-brand-600/25 group-hover:scale-105 transition">
                <Truck className="w-5 h-5" strokeWidth={2.4} />
              </div>
              <div className="leading-tight">
                <div className="text-lg font-extrabold text-navy-900 tracking-tight">{brandName}</div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-brand-600">
                  India Logistics Hub
                </div>
              </div>
            </Link>

            {/* Desktop Nav */}
            <div className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-700">
              <Link href="/#estimator" className="hover:text-brand-600 transition">Fare Quote</Link>
              <Link href="/#fleet" className="hover:text-brand-600 transition">Truck Fleet</Link>
              <Link href="/#routes" className="hover:text-brand-600 transition">Routes</Link>
              <Link href="/track/TB-2026-1001" className="hover:text-brand-600 transition inline-flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5 text-brand-600" /> Track Trip
              </Link>
              <div className="h-5 w-px bg-slate-200" />
              <Link href="/owner" className="hover:text-brand-600 transition">Fleet Owner</Link>
              <Link href="/driver" className="hover:text-brand-600 transition">Driver App</Link>
              <Link href="/admin" className="hover:text-brand-600 transition">Admin</Link>
            </div>

            {/* Right Controls */}
            <div className="hidden md:flex items-center gap-3">
              {onLangChange && (
                <button
                  onClick={() => onLangChange(lang === 'en' ? 'hi' : 'en')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition"
                  title="Switch English / Hindi"
                >
                  <Globe className="w-3.5 h-3.5 text-brand-600" />
                  {lang === 'en' ? 'हिं' : 'EN'}
                </button>
              )}

              {user ? (
                <div className="flex items-center gap-2">
                  <Link
                    href={dashboardHref}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 transition"
                  >
                    <UserCircle2 className="w-4 h-4 text-brand-500" />
                    <span className="max-w-[120px] truncate">{user.name}</span>
                  </Link>
                  {onLogout && (
                    <button
                      onClick={onLogout}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition"
                    >
                      Logout
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    href="/login"
                    className="px-4 py-2 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
                  >
                    Login
                  </Link>
                  <Link
                    href="/customer"
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-md shadow-brand-600/20 transition"
                  >
                    Book Truck
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Menu Button */}
            <div className="flex md:hidden items-center gap-2">
              {onLangChange && (
                <button
                  onClick={() => onLangChange(lang === 'en' ? 'hi' : 'en')}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700"
                >
                  {lang === 'en' ? 'हिं' : 'EN'}
                </button>
              )}
              <button
                onClick={() => setOpen(!open)}
                className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
                aria-label="Toggle Menu"
              >
                {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {open && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 shadow-lg">
            <Link href="/#estimator" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-slate-800">Fare Quote</Link>
            <Link href="/#fleet" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-slate-800">Truck Fleet</Link>
            <Link href="/customer" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-brand-600">Customer Portal</Link>
            <Link href="/owner" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-slate-800">Fleet Owner Portal</Link>
            <Link href="/driver" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-emerald-700">Driver App (हिं / EN)</Link>
            <Link href="/admin" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-navy-900">Admin Dashboard</Link>
            <Link href="/track/TB-2026-1001" onClick={() => setOpen(false)} className="block py-2 text-sm font-semibold text-slate-700">Track Live Trip</Link>
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <Link href="/login" onClick={() => setOpen(false)} className="flex-1 text-center py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold">
                {user ? 'Open Dashboard' : 'Login / Demo'}
              </Link>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
