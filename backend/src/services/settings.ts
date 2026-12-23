import crypto from 'crypto';
import { getDb, nowIso } from '../db';

export interface PlatformSettings {
  brand_name: string;
  brand_tagline: string;
  brand_tagline_hi: string;
  primary_color: string;
  support_phone: string;
  support_whatsapp: string;
  support_email: string;
  company_legal_name: string;
  company_gstin: string;
  company_pan: string;
  company_address: string;
  sac_code: string;
  default_gst_mode: 'rcm_5' | 'forward_18' | 'exempt';
  eway_bill_threshold: number;
  global_commission_pct: number;
  global_surge_multiplier: number;
  advance_pct: number;
  tds_pct: number;
  min_payout_amount: number;
  enable_bidding: boolean;
  enable_instant_booking: boolean;
  enable_cod: boolean;
  enable_self_registration: boolean;
  default_language: 'en' | 'hi';
  maintenance_mode: boolean;
  play_store_url: string;
  app_store_url: string;
  announcement_bar: string;
  razorpay_enabled: boolean;
  sms_provider: string;
}

export const DEFAULT_SETTINGS: PlatformSettings = {
  brand_name: 'TruckBharat',
  brand_tagline: "India's Fastest Truck Booking Marketplace",
  brand_tagline_hi: 'भारत का सबसे तेज़ और भरोसेमंद ट्रक बुकिंग प्लेटफॉर्म',
  primary_color: '#EA580C',
  support_phone: '+91 1800-120-8782',
  support_whatsapp: '+91 98200 12345',
  support_email: 'support@truckbharat.in',
  company_legal_name: 'TruckBharat Logistics Technologies Pvt. Ltd.',
  company_gstin: '27AABCT1234F1Z5',
  company_pan: 'AABCT1234F',
  company_address: 'Plot 14, Sector 18, Vashi Transport Nagar, Navi Mumbai, Maharashtra - 400703',
  sac_code: '996511',
  default_gst_mode: 'rcm_5',
  eway_bill_threshold: 50000,
  global_commission_pct: 10,
  global_surge_multiplier: 1.0,
  advance_pct: 30,
  tds_pct: 1,
  min_payout_amount: 1000,
  enable_bidding: true,
  enable_instant_booking: true,
  enable_cod: true,
  enable_self_registration: true,
  default_language: 'en',
  maintenance_mode: false,
  play_store_url: 'https://play.google.com/store',
  app_store_url: 'https://apps.apple.com',
  announcement_bar: 'GST Ready (SAC 996511) • Instant Digital LR/Bilty • Pan-India 16+ Major Hubs • Use code FIRST500 for ₹500 OFF!',
  razorpay_enabled: false,
  sms_provider: 'demo',
};

const BOOLEAN_KEYS = new Set([
  'enable_bidding',
  'enable_instant_booking',
  'enable_cod',
  'enable_self_registration',
  'maintenance_mode',
  'razorpay_enabled',
]);

const NUMBER_KEYS = new Set([
  'eway_bill_threshold',
  'global_commission_pct',
  'global_surge_multiplier',
  'advance_pct',
  'tds_pct',
  'min_payout_amount',
]);

export async function getAllSettings(): Promise<PlatformSettings> {
  const db = await getDb();
  const rows = await db.query<{ key: string; value: string }>('SELECT key, value FROM settings');
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const [k, raw] of map.entries()) {
    if (BOOLEAN_KEYS.has(k)) {
      merged[k] = raw === 'true' || raw === '1';
    } else if (NUMBER_KEYS.has(k)) {
      const n = Number(raw);
      if (!Number.isNaN(n)) merged[k] = n;
    } else {
      merged[k] = raw;
    }
  }
  return merged as unknown as PlatformSettings;
}

export async function updateSettings(updates: Partial<PlatformSettings>): Promise<PlatformSettings> {
  const db = await getDb();
  const ts = nowIso();
  for (const [key, val] of Object.entries(updates)) {
    if (!(key in DEFAULT_SETTINGS) || val === undefined) continue;
    const strVal = String(val);
    const existing = await db.get('SELECT key FROM settings WHERE key = $1', [key]);
    if (existing) {
      await db.execute('UPDATE settings SET value = $1, updated_at = $2 WHERE key = $3', [strVal, ts, key]);
    } else {
      await db.execute('INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, $3)', [key, strVal, ts]);
    }
  }
  return getAllSettings();
}

export async function logAudit(
  actorId: string | null,
  actorName: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: string
): Promise<void> {
  try {
    const db = await getDb();
    await db.execute(
      `INSERT INTO audit_logs (id, actor_id, actor_name, action, entity_type, entity_id, details, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [crypto.randomUUID(), actorId, actorName, action, entityType, entityId, details ?? null, nowIso()]
    );
  } catch (err) {
    console.error('[AUDIT] Failed to write audit log:', err);
  }
}
