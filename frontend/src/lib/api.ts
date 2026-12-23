import { io, Socket } from 'socket.io-client';
import type { User } from './types';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('tb_token');
}

export function getStoredUser(): User | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('tb_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function setAuth(token: string, user: User): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('tb_token', token);
  localStorage.setItem('tb_user', JSON.stringify(user));
}

export function clearAuth(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('tb_token');
  localStorage.removeItem('tb_user');
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

let socketSingleton: Socket | null = null;

export function getSocket(): Socket {
  if (socketSingleton) return socketSingleton;
  const url =
    process.env.NEXT_PUBLIC_SOCKET_URL ||
    (typeof window !== 'undefined' && window.location.hostname === 'localhost'
      ? 'http://localhost:5000'
      : undefined);

  socketSingleton = io(url, {
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnectionAttempts: 3,
    reconnectionDelay: 3000,
  });
  return socketSingleton;
}

export function formatINR(value: number | string | undefined | null): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatWeight(kg?: number): string {
  const n = Number(kg || 0);
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)} Ton`;
  return `${n} kg`;
}

export function statusMeta(status: string): { label: string; labelHi: string; color: string } {
  const map: Record<string, { label: string; labelHi: string; color: string }> = {
    pending: { label: 'Finding Truck', labelHi: 'ट्रक खोज रहे हैं', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    bidding: { label: 'Open for Bids', labelHi: 'बोली खुली है', color: 'bg-purple-100 text-purple-800 border-purple-200' },
    accepted: { label: 'Accepted', labelHi: 'स्वीकृत', color: 'bg-sky-100 text-sky-800 border-sky-200' },
    assigned: { label: 'Driver Assigned', labelHi: 'ड्राइवर नियुक्त', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
    heading_to_pickup: { label: 'Heading to Pickup', labelHi: 'पिकअप की ओर', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    arrived_pickup: { label: 'At Pickup', labelHi: 'पिकअप पर पहुँचे', color: 'bg-orange-100 text-orange-800 border-orange-200' },
    loading: { label: 'Loading', labelHi: 'लोडिंग जारी', color: 'bg-orange-100 text-orange-800 border-orange-200' },
    in_transit: { label: 'In Transit', labelHi: 'रास्ते में', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    arrived_drop: { label: 'At Drop', labelHi: 'ड्रॉप पर पहुँचे', color: 'bg-teal-100 text-teal-800 border-teal-200' },
    delivered: { label: 'Delivered', labelHi: 'डिलीवरी पूरी', color: 'bg-green-100 text-green-800 border-green-200' },
    cancelled: { label: 'Cancelled', labelHi: 'रद्द', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  };
  return map[status] || { label: status, labelHi: status, color: 'bg-slate-100 text-slate-700 border-slate-200' };
}
