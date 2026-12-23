import { getDb } from './index';

// Portable SQL DDL using TEXT UUID PKs, ISO timestamps, INTEGER flags (0/1), and REAL numbers
// Works identically on PostgreSQL 16 and SQLite 3.
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL, -- admin, customer, owner, driver
  company_name TEXT,
  gstin TEXT,
  pan TEXT,
  city TEXT,
  address TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  kyc_status TEXT NOT NULL DEFAULT 'pending', -- pending, verified, rejected
  kyc_notes TEXT,
  wallet_balance REAL NOT NULL DEFAULT 0,
  bank_account_name TEXT,
  bank_account_no TEXT,
  bank_ifsc TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_online INTEGER NOT NULL DEFAULT 0,
  current_lat REAL,
  current_lng REAL,
  owner_id TEXT,
  dl_number TEXT,
  dl_expiry TEXT,
  aadhaar_last4 TEXT,
  rating REAL NOT NULL DEFAULT 4.8,
  total_trips INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicle_types (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  category TEXT NOT NULL, -- mini, lcv, medium, heavy, container, trailer
  body_type TEXT NOT NULL, -- Open, Closed Container, Flatbed, Trailer
  capacity_kg REAL NOT NULL,
  dimensions_ft TEXT NOT NULL,
  description TEXT,
  base_fare REAL NOT NULL,
  base_km REAL NOT NULL DEFAULT 5,
  per_km_rate REAL NOT NULL,
  min_fare REAL NOT NULL,
  waiting_charge_per_hr REAL NOT NULL DEFAULT 250,
  free_loading_mins INTEGER NOT NULL DEFAULT 60,
  loading_helper_fee REAL NOT NULL DEFAULT 400,
  surge_multiplier REAL NOT NULL DEFAULT 1.0,
  commission_pct REAL NOT NULL DEFAULT 10,
  toll_per_km_est REAL NOT NULL DEFAULT 1.5,
  suitable_for TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  vehicle_type_id TEXT NOT NULL,
  reg_no TEXT NOT NULL UNIQUE,
  model_name TEXT,
  body_type TEXT NOT NULL,
  capacity_kg REAL NOT NULL,
  rc_number TEXT,
  insurance_number TEXT,
  insurance_expiry TEXT,
  permit_type TEXT NOT NULL DEFAULT 'All India National Permit',
  permit_expiry TEXT,
  fitness_expiry TEXT,
  puc_expiry TEXT,
  kyc_status TEXT NOT NULL DEFAULT 'pending', -- pending, verified, rejected
  kyc_notes TEXT,
  is_available INTEGER NOT NULL DEFAULT 1,
  assigned_driver_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  surge_multiplier REAL NOT NULL DEFAULT 1.0,
  is_popular INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS routes (
  id TEXT PRIMARY KEY,
  origin_city TEXT NOT NULL,
  destination_city TEXT NOT NULL,
  distance_km REAL NOT NULL,
  estimated_hours REAL NOT NULL,
  default_vehicle_type_id TEXT,
  suggested_fare REAL NOT NULL,
  is_popular INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  booking_code TEXT NOT NULL UNIQUE,
  lr_number TEXT UNIQUE,
  invoice_number TEXT UNIQUE,
  customer_id TEXT NOT NULL,
  owner_id TEXT,
  driver_id TEXT,
  vehicle_id TEXT,
  vehicle_type_id TEXT NOT NULL,
  pickup_city TEXT NOT NULL,
  pickup_address TEXT NOT NULL,
  pickup_lat REAL,
  pickup_lng REAL,
  drop_city TEXT NOT NULL,
  drop_address TEXT NOT NULL,
  drop_lat REAL,
  drop_lng REAL,
  distance_km REAL NOT NULL,
  cargo_type TEXT NOT NULL,
  cargo_weight_kg REAL NOT NULL,
  cargo_value REAL NOT NULL DEFAULT 0,
  eway_bill_no TEXT,
  gst_mode TEXT NOT NULL DEFAULT 'rcm_5', -- rcm_5, forward_18, exempt
  consignor_name TEXT,
  consignor_phone TEXT,
  consignor_gstin TEXT,
  consignee_name TEXT,
  consignee_phone TEXT,
  consignee_gstin TEXT,
  booking_mode TEXT NOT NULL DEFAULT 'instant', -- instant, bidding
  payment_method TEXT NOT NULL DEFAULT 'upi', -- upi, cod, advance_balance, wallet
  payment_status TEXT NOT NULL DEFAULT 'pending', -- pending, partial, paid, refunded
  scheduled_at TEXT,
  loading_helpers INTEGER NOT NULL DEFAULT 0,
  promo_code TEXT,
  base_fare REAL NOT NULL,
  distance_charge REAL NOT NULL,
  loading_charge REAL NOT NULL DEFAULT 0,
  toll_estimate REAL NOT NULL DEFAULT 0,
  waiting_charge REAL NOT NULL DEFAULT 0,
  surge_amount REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  subtotal REAL NOT NULL,
  gst_rate REAL NOT NULL DEFAULT 0,
  gst_amount REAL NOT NULL DEFAULT 0,
  total_fare REAL NOT NULL,
  commission_pct REAL NOT NULL DEFAULT 10,
  commission_amount REAL NOT NULL DEFAULT 0,
  tds_amount REAL NOT NULL DEFAULT 0,
  owner_payout REAL NOT NULL DEFAULT 0,
  advance_paid REAL NOT NULL DEFAULT 0,
  start_otp TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, bidding, accepted, assigned, heading_to_pickup, arrived_pickup, loading, in_transit, arrived_drop, delivered, cancelled
  notes TEXT,
  current_lat REAL,
  current_lng REAL,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  arrived_pickup_at TEXT,
  trip_started_at TEXT,
  arrived_drop_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  pod_receiver_name TEXT,
  pod_receiver_phone TEXT,
  pod_notes TEXT,
  pod_image_data TEXT,
  rating INTEGER,
  rating_comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bids (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  vehicle_id TEXT,
  bid_amount REAL NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, accepted, rejected
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  discount_type TEXT NOT NULL, -- percent, flat
  discount_value REAL NOT NULL,
  min_order_value REAL NOT NULL DEFAULT 0,
  max_discount REAL NOT NULL DEFAULT 0,
  usage_limit INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  cta_text TEXT NOT NULL,
  cta_link TEXT NOT NULL,
  badge TEXT,
  bg_theme TEXT NOT NULL DEFAULT 'saffron', -- saffron, navy, emerald
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  booking_id TEXT,
  type TEXT NOT NULL, -- credit, debit, commission, payout, refund, wallet_topup
  amount REAL NOT NULL,
  description TEXT NOT NULL,
  reference_no TEXT,
  status TEXT NOT NULL DEFAULT 'completed', -- pending, completed, rejected
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payout_requests (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  amount REAL NOT NULL,
  bank_account_name TEXT,
  bank_account_no TEXT,
  bank_ifsc TEXT,
  utr_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, approved, paid, rejected
  admin_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  booking_id TEXT,
  category TEXT NOT NULL, -- payment, delay, damage, kyc, general
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium', -- low, medium, high
  status TEXT NOT NULL DEFAULT 'open', -- open, in_progress, resolved, closed
  resolution_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL
);
`;

export async function initSchema(): Promise<void> {
  const db = await getDb();
  await db.execScript(SCHEMA_SQL);
  console.log('[DB] Schema verified / initialized');
}
