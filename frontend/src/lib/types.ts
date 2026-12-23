export type UserRole = 'admin' | 'customer' | 'owner' | 'driver';

export interface User {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  role: UserRole;
  company_name?: string | null;
  gstin?: string | null;
  pan?: string | null;
  city?: string | null;
  address?: string | null;
  language?: 'en' | 'hi';
  kyc_status: 'pending' | 'verified' | 'rejected';
  kyc_notes?: string | null;
  wallet_balance: number;
  bank_account_name?: string | null;
  bank_account_no?: string | null;
  bank_ifsc?: string | null;
  is_active: number | boolean;
  is_online: number | boolean;
  dl_number?: string | null;
  dl_expiry?: string | null;
  aadhaar_last4?: string | null;
  rating: number;
  total_trips: number;
  created_at?: string;
}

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

export interface VehicleType {
  id: string;
  code: string;
  name: string;
  name_hi: string;
  category: string;
  body_type: string;
  capacity_kg: number;
  dimensions_ft: string;
  description?: string;
  base_fare: number;
  base_km: number;
  per_km_rate: number;
  min_fare: number;
  waiting_charge_per_hr: number;
  free_loading_mins: number;
  loading_helper_fee: number;
  surge_multiplier: number;
  commission_pct: number;
  toll_per_km_est: number;
  suitable_for?: string;
  is_active: number | boolean;
  sort_order: number;
}

export interface City {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  surge_multiplier: number;
  is_popular: number | boolean;
  is_active: number | boolean;
}

export interface RouteCorridor {
  id: string;
  origin_city: string;
  destination_city: string;
  distance_km: number;
  estimated_hours: number;
  default_vehicle_type_id?: string;
  vehicle_type_name?: string;
  capacity_kg?: number;
  suggested_fare: number;
  is_active: number | boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  badge?: string;
  bg_theme: 'saffron' | 'navy' | 'emerald';
  is_active: number | boolean;
  sort_order: number;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  min_order_value: number;
  max_discount: number;
  usage_limit?: number;
  used_count?: number;
  is_active?: number | boolean;
}

export interface Bid {
  id: string;
  booking_id: string;
  owner_id: string;
  owner_name?: string;
  owner_company?: string;
  owner_rating?: number;
  vehicle_id?: string | null;
  vehicle_reg_no?: string | null;
  bid_amount: number;
  note?: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
}

export interface Booking {
  id: string;
  booking_code: string;
  lr_number?: string | null;
  invoice_number?: string | null;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  customer_company?: string;
  owner_id?: string | null;
  owner_name?: string;
  owner_phone?: string;
  owner_company?: string;
  driver_id?: string | null;
  driver_name?: string;
  driver_phone?: string;
  driver_rating?: number;
  driver_dl_number?: string;
  vehicle_id?: string | null;
  vehicle_reg_no?: string;
  vehicle_model_name?: string;
  vehicle_type_id: string;
  vehicle_type_name?: string;
  vehicle_type_name_hi?: string;
  body_type?: string;
  capacity_kg?: number;
  waiting_charge_per_hr?: number;
  free_loading_mins?: number;
  pickup_city: string;
  pickup_address: string;
  pickup_lat?: number;
  pickup_lng?: number;
  drop_city: string;
  drop_address: string;
  drop_lat?: number;
  drop_lng?: number;
  distance_km: number;
  cargo_type: string;
  cargo_weight_kg: number;
  cargo_value: number;
  eway_bill_no?: string | null;
  gst_mode: 'rcm_5' | 'forward_18' | 'exempt';
  consignor_name?: string | null;
  consignor_phone?: string | null;
  consignor_gstin?: string | null;
  consignee_name?: string | null;
  consignee_phone?: string | null;
  consignee_gstin?: string | null;
  booking_mode: 'instant' | 'bidding';
  payment_method: 'upi' | 'cod' | 'advance_balance' | 'wallet';
  payment_status: 'pending' | 'partial' | 'paid' | 'refunded';
  scheduled_at?: string | null;
  loading_helpers: number;
  promo_code?: string | null;
  base_fare: number;
  distance_charge: number;
  loading_charge: number;
  toll_estimate: number;
  waiting_charge: number;
  surge_amount: number;
  discount_amount: number;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total_fare: number;
  commission_pct: number;
  commission_amount: number;
  tds_amount: number;
  owner_payout: number;
  advance_paid: number;
  start_otp: string;
  status: string;
  notes?: string | null;
  current_lat?: number;
  current_lng?: number;
  progress_pct: number;
  arrived_pickup_at?: string | null;
  trip_started_at?: string | null;
  arrived_drop_at?: string | null;
  delivered_at?: string | null;
  pod_receiver_name?: string | null;
  pod_receiver_phone?: string | null;
  pod_notes?: string | null;
  pod_image_data?: string | null;
  rating?: number | null;
  rating_comment?: string | null;
  bids?: Bid[];
  created_at: string;
  updated_at: string;
}

export interface FleetVehicle {
  id: string;
  owner_id: string;
  owner_name?: string;
  owner_company?: string;
  vehicle_type_id: string;
  vehicle_type_name?: string;
  reg_no: string;
  model_name?: string;
  body_type: string;
  capacity_kg: number;
  rc_number?: string;
  insurance_number?: string;
  insurance_expiry?: string;
  permit_type: string;
  permit_expiry?: string;
  fitness_expiry?: string;
  puc_expiry?: string;
  kyc_status: 'pending' | 'verified' | 'rejected';
  kyc_notes?: string;
  is_available: number | boolean;
  assigned_driver_id?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
}

export interface QuoteResult {
  vehicleType: VehicleType;
  pickupCity: string;
  dropCity: string;
  distanceKm: number;
  estimatedHours: number;
  baseFare: number;
  distanceCharge: number;
  loadingCharge: number;
  tollEstimate: number;
  surgeMultiplier: number;
  surgeAmount: number;
  discountAmount: number;
  promoApplied: string | null;
  promoError: string | null;
  subtotal: number;
  gstMode: 'rcm_5' | 'forward_18' | 'exempt';
  gstRate: number;
  gstAmount: number;
  gstPayableBy: string;
  totalFare: number;
  commissionPct: number;
  commissionAmount: number;
  tdsAmount: number;
  ownerPayout: number;
  advanceAmount: number;
  ewayBillRequired: boolean;
  ewayBillThreshold: number;
  sacCode: string;
}

export interface BootstrapData {
  settings: PlatformSettings;
  vehicleTypes: VehicleType[];
  cities: City[];
  routes: RouteCorridor[];
  banners: Banner[];
  promos: PromoCode[];
  stats: {
    total_trips: number;
    verified_trucks: number;
    active_drivers: number;
    cities_covered: number;
  };
}
