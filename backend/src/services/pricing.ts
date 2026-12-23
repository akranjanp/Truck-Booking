import { getDb } from '../db';
import { getAllSettings } from './settings';

export interface VehicleTypeRow {
  id: string;
  code: string;
  name: string;
  name_hi: string;
  category: string;
  body_type: string;
  capacity_kg: number;
  dimensions_ft: string;
  description: string | null;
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
  suitable_for: string | null;
  is_active: number;
  sort_order: number;
}

export interface CityRow {
  id: string;
  name: string;
  state: string;
  lat: number;
  lng: number;
  surge_multiplier: number;
  is_popular: number;
  is_active: number;
}

export interface QuoteInput {
  vehicleTypeId: string;
  pickupCity: string;
  dropCity: string;
  distanceKm?: number;
  loadingHelpers?: number;
  promoCode?: string;
  gstMode?: 'rcm_5' | 'forward_18' | 'exempt';
  cargoValue?: number;
}

export interface QuoteResult {
  vehicleType: VehicleTypeRow;
  pickupCity: string;
  dropCity: string;
  pickupCoords: { lat: number; lng: number } | null;
  dropCoords: { lat: number; lng: number } | null;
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

export function haversineRoadKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straight = R * c;
  // Indian highway road factor ~1.22x straight-line distance
  return Math.max(8, Math.round(straight * 1.22));
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function calculateQuote(input: QuoteInput): Promise<QuoteResult> {
  const db = await getDb();
  const settings = await getAllSettings();

  const vehicleType = await db.get<VehicleTypeRow>(
    'SELECT * FROM vehicle_types WHERE id = $1 OR code = $1',
    [input.vehicleTypeId]
  );
  if (!vehicleType) {
    throw new Error('Selected vehicle type not found.');
  }

  const pickupRow = await db.get<CityRow>(
    'SELECT * FROM cities WHERE LOWER(name) = LOWER($1)',
    [input.pickupCity.trim()]
  );
  const dropRow = await db.get<CityRow>(
    'SELECT * FROM cities WHERE LOWER(name) = LOWER($1)',
    [input.dropCity.trim()]
  );

  // Check if curated corridor distance exists
  const routeRow = await db.get<{ distance_km: number; estimated_hours: number }>(
    `SELECT distance_km, estimated_hours FROM routes
     WHERE (LOWER(origin_city) = LOWER($1) AND LOWER(destination_city) = LOWER($2))
        OR (LOWER(origin_city) = LOWER($2) AND LOWER(destination_city) = LOWER($1))`,
    [input.pickupCity.trim(), input.dropCity.trim()]
  );

  let distanceKm = Number(input.distanceKm || 0);
  if (!distanceKm || distanceKm <= 0) {
    if (routeRow) {
      distanceKm = Number(routeRow.distance_km);
    } else if (pickupRow && dropRow && pickupRow.name !== dropRow.name) {
      distanceKm = haversineRoadKm(pickupRow.lat, pickupRow.lng, dropRow.lat, dropRow.lng);
    } else if (pickupRow && dropRow && pickupRow.name === dropRow.name) {
      distanceKm = 18; // Intra-city default
    } else {
      distanceKm = 120;
    }
  }

  const estimatedHours = routeRow
    ? Number(routeRow.estimated_hours)
    : distanceKm <= 50
    ? roundMoney(Math.max(1, distanceKm / 22))
    : roundMoney(Math.max(2, distanceKm / 42));

  const billableExtraKm = Math.max(0, distanceKm - Number(vehicleType.base_km));
  const baseFare = roundMoney(Number(vehicleType.base_fare));
  const distanceCharge = roundMoney(billableExtraKm * Number(vehicleType.per_km_rate));
  const loadingHelpers = Math.max(0, Math.min(6, Number(input.loadingHelpers || 0)));
  const loadingCharge = roundMoney(loadingHelpers * Number(vehicleType.loading_helper_fee));
  const tollEstimate = distanceKm > 40 ? roundMoney(distanceKm * Number(vehicleType.toll_per_km_est)) : 0;

  const citySurge = Math.max(Number(pickupRow?.surge_multiplier || 1), 1);
  const effectiveSurge = roundMoney(
    Number(settings.global_surge_multiplier || 1) * Number(vehicleType.surge_multiplier || 1) * citySurge
  );

  const preSurgeCore = Math.max(Number(vehicleType.min_fare), baseFare + distanceCharge);
  const surgeAmount = effectiveSurge > 1 ? roundMoney(preSurgeCore * (effectiveSurge - 1)) : 0;
  const grossBeforeDiscount = roundMoney(preSurgeCore + surgeAmount + loadingCharge + tollEstimate);

  // Promo code validation
  let discountAmount = 0;
  let promoApplied: string | null = null;
  let promoError: string | null = null;

  if (input.promoCode && input.promoCode.trim()) {
    const code = input.promoCode.trim().toUpperCase();
    const promo = await db.get<{
      code: string;
      discount_type: string;
      discount_value: number;
      min_order_value: number;
      max_discount: number;
      usage_limit: number;
      used_count: number;
      expires_at: string | null;
      is_active: number;
    }>('SELECT * FROM promo_codes WHERE UPPER(code) = $1', [code]);

    if (!promo || !promo.is_active) {
      promoError = `Promo code "${code}" is invalid or inactive.`;
    } else if (promo.used_count >= promo.usage_limit) {
      promoError = `Promo code "${code}" usage limit reached.`;
    } else if (promo.expires_at && new Date(promo.expires_at).getTime() < Date.now()) {
      promoError = `Promo code "${code}" has expired.`;
    } else if (grossBeforeDiscount < Number(promo.min_order_value)) {
      promoError = `Minimum order ₹${promo.min_order_value} required for ${code}.`;
    } else {
      if (promo.discount_type === 'percent') {
        discountAmount = roundMoney((grossBeforeDiscount * Number(promo.discount_value)) / 100);
        if (Number(promo.max_discount) > 0) {
          discountAmount = Math.min(discountAmount, Number(promo.max_discount));
        }
      } else {
        discountAmount = Math.min(grossBeforeDiscount, Number(promo.discount_value));
      }
      promoApplied = promo.code;
    }
  }

  const subtotal = roundMoney(Math.max(0, grossBeforeDiscount - discountAmount));
  const gstMode = input.gstMode || settings.default_gst_mode || 'rcm_5';

  let gstRate = 0;
  let gstAmount = 0;
  let gstPayableBy = 'Exempt (under ₹1,500 threshold)';
  let totalFare = subtotal;

  if (subtotal > 1500 && gstMode === 'forward_18') {
    gstRate = 18;
    gstAmount = roundMoney(subtotal * 0.18);
    gstPayableBy = 'Platform / GTA (Forward Charge 18% with ITC)';
    totalFare = roundMoney(subtotal + gstAmount);
  } else if (subtotal > 1500 && gstMode === 'rcm_5') {
    gstRate = 5;
    gstAmount = roundMoney(subtotal * 0.05);
    gstPayableBy = 'Recipient under RCM (5% payable directly to Govt.)';
    // Under RCM, shipper pays subtotal to platform and 5% GST directly to Govt
    totalFare = subtotal;
  }

  const commissionPct = Number(vehicleType.commission_pct ?? settings.global_commission_pct ?? 10);
  const commissionAmount = roundMoney((subtotal * commissionPct) / 100);
  const tdsPct = Number(settings.tds_pct ?? 1);
  const tdsAmount = roundMoney(((subtotal - commissionAmount) * tdsPct) / 100);
  const ownerPayout = roundMoney(Math.max(0, subtotal - commissionAmount - tdsAmount));
  const advanceAmount = roundMoney((totalFare * Number(settings.advance_pct ?? 30)) / 100);

  const cargoVal = Number(input.cargoValue || 0);
  const ewayBillThreshold = Number(settings.eway_bill_threshold || 50000);

  return {
    vehicleType,
    pickupCity: input.pickupCity.trim(),
    dropCity: input.dropCity.trim(),
    pickupCoords: pickupRow ? { lat: pickupRow.lat, lng: pickupRow.lng } : null,
    dropCoords: dropRow ? { lat: dropRow.lat, lng: dropRow.lng } : null,
    distanceKm,
    estimatedHours,
    baseFare,
    distanceCharge,
    loadingCharge,
    tollEstimate,
    surgeMultiplier: effectiveSurge,
    surgeAmount,
    discountAmount,
    promoApplied,
    promoError,
    subtotal,
    gstMode,
    gstRate,
    gstAmount,
    gstPayableBy,
    totalFare,
    commissionPct,
    commissionAmount,
    tdsAmount,
    ownerPayout,
    advanceAmount,
    ewayBillRequired: cargoVal > ewayBillThreshold,
    ewayBillThreshold,
    sacCode: settings.sac_code || '996511',
  };
}
