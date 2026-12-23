import bcrypt from 'bcryptjs';
import { getDb, nowIso } from './index';
import { initSchema } from './schema';
import { DEFAULT_SETTINGS } from '../services/settings';

export async function runSeed(): Promise<void> {
  await initSchema();
  const db = await getDb();

  const existingUsers = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM users');
  if (Number(existingUsers?.cnt || 0) > 0) {
    console.log('[SEED] Database already populated — skipping duplicate seed.');
    return;
  }

  const ts = nowIso();
  const pwdHash = await bcrypt.hash('Demo@123', 10);

  // 1. Seed Platform Settings
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db.execute(
      'INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, $3)',
      [key, String(value), ts]
    );
  }

  // 2. Seed Users (Admin, Customers, Fleet Owners, Drivers)
  const users = [
    {
      id: 'usr-admin-1',
      name: 'Rajesh Sharma (Admin)',
      phone: '9999900001',
      email: 'admin@truckbharat.in',
      role: 'admin',
      company_name: 'TruckBharat Logistics Pvt Ltd',
      gstin: '27AABCT1234F1Z5',
      pan: 'AABCT1234F',
      city: 'Mumbai',
      address: 'Sector 18, Vashi, Navi Mumbai',
      kyc_status: 'verified',
      wallet_balance: 250000,
      is_online: 1,
    },
    {
      id: 'usr-cust-1',
      name: 'Ankit Agarwal',
      phone: '9811100002',
      email: 'customer@truckbharat.in',
      role: 'customer',
      company_name: 'Agarwal Steel & Traders',
      gstin: '07AAACA8821B1Z2',
      pan: 'AAACA8821B',
      city: 'Delhi',
      address: 'Okhla Industrial Area Phase 2, New Delhi',
      kyc_status: 'verified',
      wallet_balance: 45000,
      is_online: 1,
    },
    {
      id: 'usr-cust-2',
      name: 'Priya Menon',
      phone: '9845000003',
      email: 'priya@deccanfmcg.in',
      role: 'customer',
      company_name: 'Deccan FMCG Distributors',
      gstin: '29AABCD4410K1Z9',
      pan: 'AABCD4410K',
      city: 'Bengaluru',
      address: 'Peenya Industrial Estate, Bengaluru',
      kyc_status: 'verified',
      wallet_balance: 28000,
      is_online: 0,
    },
    {
      id: 'usr-owner-1',
      name: 'Vikram Singh (Fleet Owner)',
      phone: '9820000004',
      email: 'owner@truckbharat.in',
      role: 'owner',
      company_name: 'Singh Highway Roadlines',
      gstin: '27ABKFS9012M1Z8',
      pan: 'ABKFS9012M',
      city: 'Mumbai',
      address: 'Kalamboli Transport Hub, Navi Mumbai',
      kyc_status: 'verified',
      wallet_balance: 64200,
      bank_account_name: 'Singh Highway Roadlines',
      bank_account_no: '50200045678912',
      bank_ifsc: 'HDFC0001234',
      is_online: 1,
    },
    {
      id: 'usr-owner-2',
      name: 'Suresh Patel',
      phone: '9825000005',
      email: 'patel@gujaratfreight.in',
      role: 'owner',
      company_name: 'Gujarat Express Freight',
      gstin: '24AADFG2341P1Z4',
      pan: 'AADFG2341P',
      city: 'Ahmedabad',
      address: 'Aslali Transport Nagar, Ahmedabad',
      kyc_status: 'pending',
      wallet_balance: 18500,
      bank_account_name: 'Gujarat Express Freight',
      bank_account_no: '004210110055432',
      bank_ifsc: 'SBIN0004512',
      is_online: 1,
    },
    {
      id: 'usr-driver-1',
      name: 'Ramesh Yadav',
      phone: '9711000006',
      email: 'driver@truckbharat.in',
      role: 'driver',
      city: 'Mumbai',
      address: 'Panvel, Navi Mumbai',
      language: 'hi',
      kyc_status: 'verified',
      wallet_balance: 6800,
      is_online: 1,
      current_lat: 19.076,
      current_lng: 72.8777,
      owner_id: 'usr-owner-1',
      dl_number: 'MH14 20180045123',
      dl_expiry: '2029-08-15',
      aadhaar_last4: '4821',
      rating: 4.9,
      total_trips: 142,
    },
    {
      id: 'usr-driver-2',
      name: 'Harpreet Singh',
      phone: '9814000007',
      email: 'harpreet@truckbharat.in',
      role: 'driver',
      city: 'Delhi',
      address: 'Sanjay Gandhi Transport Nagar, Delhi',
      language: 'hi',
      kyc_status: 'verified',
      wallet_balance: 4200,
      is_online: 1,
      current_lat: 28.7041,
      current_lng: 77.1025,
      owner_id: 'usr-owner-1',
      dl_number: 'DL04 20170098411',
      dl_expiry: '2028-11-30',
      aadhaar_last4: '7719',
      rating: 4.7,
      total_trips: 96,
    },
  ];

  for (const u of users) {
    await db.execute(
      `INSERT INTO users (
        id, name, phone, email, password_hash, role, company_name, gstin, pan, city, address,
        language, kyc_status, wallet_balance, bank_account_name, bank_account_no, bank_ifsc,
        is_active, is_online, current_lat, current_lng, owner_id, dl_number, dl_expiry,
        aadhaar_last4, rating, total_trips, created_at, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,1,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
      )`,
      [
        u.id, u.name, u.phone, u.email, pwdHash, u.role, u.company_name ?? null,
        u.gstin ?? null, u.pan ?? null, u.city ?? null, u.address ?? null,
        u.language ?? 'en', u.kyc_status, u.wallet_balance,
        u.bank_account_name ?? null, u.bank_account_no ?? null, u.bank_ifsc ?? null,
        u.is_online ?? 0, u.current_lat ?? null, u.current_lng ?? null,
        u.owner_id ?? null, u.dl_number ?? null, u.dl_expiry ?? null,
        u.aadhaar_last4 ?? null, u.rating ?? 4.8, u.total_trips ?? 0, ts, ts,
      ]
    );
  }

  // 3. Seed Indian Truck / Vehicle Types
  const vehicleTypes = [
    {
      id: 'vt-3w', code: 'THREE_WHEELER', name: '3-Wheeler Cargo (Ape)', name_hi: '3-व्हीलर लोडिंग ऑटो',
      category: 'mini', body_type: 'Open', capacity_kg: 500, dimensions_ft: '5.5 × 4.5 × 5 ft',
      description: 'Quick intra-city deliveries for narrow lanes, shops & local shifting.',
      base_fare: 299, base_km: 3, per_km_rate: 16, min_fare: 299,
      waiting_charge_per_hr: 120, free_loading_mins: 30, loading_helper_fee: 250,
      surge_multiplier: 1.0, commission_pct: 12, toll_per_km_est: 0,
      suitable_for: 'Local groceries, hardware, small parcels', sort_order: 1,
    },
    {
      id: 'vt-ace', code: 'TATA_ACE', name: 'Tata Ace (Chota Hathi)', name_hi: 'टाटा ऐस (छोटा हाथी)',
      category: 'mini', body_type: 'Open', capacity_kg: 750, dimensions_ft: '7 × 4.8 × 4.8 ft',
      description: "India's most popular mini truck for house shifting, retail & wholesale delivery.",
      base_fare: 450, base_km: 4, per_km_rate: 20, min_fare: 450,
      waiting_charge_per_hr: 150, free_loading_mins: 45, loading_helper_fee: 350,
      surge_multiplier: 1.0, commission_pct: 12, toll_per_km_est: 0.5,
      suitable_for: '1BHK shifting, FMCG, furniture, electronics', sort_order: 2,
    },
    {
      id: 'vt-pickup', code: 'BOLERO_PICKUP', name: 'Mahindra Bolero Pickup (8ft)', name_hi: 'बोलेरो पिकअप (8 फीट)',
      category: 'lcv', body_type: 'Open', capacity_kg: 1700, dimensions_ft: '8 × 5.5 × 5.5 ft',
      description: 'Powerful pickup for city & nearby town commercial transport.',
      base_fare: 750, base_km: 5, per_km_rate: 26, min_fare: 750,
      waiting_charge_per_hr: 200, free_loading_mins: 60, loading_helper_fee: 400,
      surge_multiplier: 1.0, commission_pct: 10, toll_per_km_est: 0.9,
      suitable_for: '2BHK shifting, marble/tiles, agri produce', sort_order: 3,
    },
    {
      id: 'vt-407', code: 'TATA_407', name: 'Tata 407 / LCV (10ft)', name_hi: 'टाटा 407 ट्रक (10 फीट)',
      category: 'lcv', body_type: 'Open', capacity_kg: 2500, dimensions_ft: '10 × 6 × 6 ft',
      description: 'Reliable regional light commercial truck for factory & distributor loads.',
      base_fare: 1200, base_km: 8, per_km_rate: 32, min_fare: 1400,
      waiting_charge_per_hr: 250, free_loading_mins: 60, loading_helper_fee: 500,
      surge_multiplier: 1.0, commission_pct: 10, toll_per_km_est: 1.4,
      suitable_for: 'Industrial spares, textile bales, office shifting', sort_order: 4,
    },
    {
      id: 'vt-14ft', code: 'OPEN_14FT', name: '14 ft Open / Closed Truck', name_hi: '14 फीट ट्रक (4 टन)',
      category: 'medium', body_type: 'Open', capacity_kg: 4000, dimensions_ft: '14 × 6.5 × 6.5 ft',
      description: 'Ideal medium truck for inter-city freight across neighboring states.',
      base_fare: 1800, base_km: 10, per_km_rate: 38, min_fare: 2500,
      waiting_charge_per_hr: 300, free_loading_mins: 90, loading_helper_fee: 600,
      surge_multiplier: 1.0, commission_pct: 10, toll_per_km_est: 1.8,
      suitable_for: 'FMCG pallets, machinery, construction goods', sort_order: 5,
    },
    {
      id: 'vt-20ft', code: 'CONTAINER_20FT', name: '20 ft Container (SXL)', name_hi: '20 फीट कंटेनर (7 टन)',
      category: 'container', body_type: 'Closed Container', capacity_kg: 7000, dimensions_ft: '20 × 8 × 8 ft',
      description: 'Weather-proof locked container truck for high-value inter-state cargo.',
      base_fare: 3200, base_km: 15, per_km_rate: 48, min_fare: 5500,
      waiting_charge_per_hr: 400, free_loading_mins: 120, loading_helper_fee: 800,
      surge_multiplier: 1.0, commission_pct: 9, toll_per_km_est: 2.3,
      suitable_for: 'Electronics, pharma, e-commerce, white goods', sort_order: 6,
    },
    {
      id: 'vt-32ft', code: 'CONTAINER_32FT_MXL', name: '32 ft Multi-Axle Container (MXL)', name_hi: '32 फीट कंटेनर (15 टन)',
      category: 'container', body_type: 'Closed Container', capacity_kg: 15000, dimensions_ft: '32 × 8 × 8.5 ft',
      description: 'Long-haul highway container designed for bulk corporate FTL contracts.',
      base_fare: 5500, base_km: 20, per_km_rate: 68, min_fare: 12000,
      waiting_charge_per_hr: 600, free_loading_mins: 180, loading_helper_fee: 1200,
      surge_multiplier: 1.0, commission_pct: 8, toll_per_km_est: 3.1,
      suitable_for: 'Auto parts, consumer durables, bulk FMCG', sort_order: 7,
    },
    {
      id: 'vt-trailer', code: 'TRAILER_25T', name: '12-Wheeler / Flatbed Trailer', name_hi: '12-व्हीलर ट्रेलर (25 टन)',
      category: 'trailer', body_type: 'Trailer', capacity_kg: 25000, dimensions_ft: '40 × 8 × 9 ft',
      description: 'Heavy-duty highway hauler for steel, cement, pipes & oversized machinery.',
      base_fare: 7500, base_km: 25, per_km_rate: 88, min_fare: 18000,
      waiting_charge_per_hr: 800, free_loading_mins: 240, loading_helper_fee: 1500,
      surge_multiplier: 1.0, commission_pct: 7, toll_per_km_est: 3.9,
      suitable_for: 'Steel coils, cement bags, heavy plant machinery', sort_order: 8,
    },
  ];

  for (const vt of vehicleTypes) {
    await db.execute(
      `INSERT INTO vehicle_types (
        id, code, name, name_hi, category, body_type, capacity_kg, dimensions_ft, description,
        base_fare, base_km, per_km_rate, min_fare, waiting_charge_per_hr, free_loading_mins,
        loading_helper_fee, surge_multiplier, commission_pct, toll_per_km_est, suitable_for,
        is_active, sort_order, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,1,$21,$22,$23)`,
      [
        vt.id, vt.code, vt.name, vt.name_hi, vt.category, vt.body_type, vt.capacity_kg,
        vt.dimensions_ft, vt.description, vt.base_fare, vt.base_km, vt.per_km_rate,
        vt.min_fare, vt.waiting_charge_per_hr, vt.free_loading_mins, vt.loading_helper_fee,
        vt.surge_multiplier, vt.commission_pct, vt.toll_per_km_est, vt.suitable_for,
        vt.sort_order, ts, ts,
      ]
    );
  }

  // 4. Seed Fleet Vehicles
  const vehicles = [
    {
      id: 'veh-1', owner_id: 'usr-owner-1', vehicle_type_id: 'vt-20ft', reg_no: 'MH-12-TR-4582',
      model_name: 'Tata 1618 SXL Container', body_type: 'Closed Container', capacity_kg: 7000,
      rc_number: 'RC-MH12-2022-88412', insurance_number: 'INS-ICICI-991042', insurance_expiry: '2027-06-30',
      permit_type: 'All India National Permit', permit_expiry: '2028-03-31', fitness_expiry: '2027-09-15',
      puc_expiry: '2027-02-28', kyc_status: 'verified', is_available: 1, assigned_driver_id: 'usr-driver-1',
    },
    {
      id: 'veh-2', owner_id: 'usr-owner-1', vehicle_type_id: 'vt-32ft', reg_no: 'DL-01-GB-9021',
      model_name: 'Ashok Leyland 3520 MXL', body_type: 'Closed Container', capacity_kg: 15000,
      rc_number: 'RC-DL01-2023-33219', insurance_number: 'INS-HDFC-441028', insurance_expiry: '2027-10-12',
      permit_type: 'All India National Permit', permit_expiry: '2029-01-20', fitness_expiry: '2028-04-10',
      puc_expiry: '2027-05-01', kyc_status: 'verified', is_available: 1, assigned_driver_id: 'usr-driver-2',
    },
    {
      id: 'veh-3', owner_id: 'usr-owner-1', vehicle_type_id: 'vt-ace', reg_no: 'MH-43-CA-1109',
      model_name: 'Tata Ace Gold Diesel', body_type: 'Open', capacity_kg: 750,
      rc_number: 'RC-MH43-2024-11092', insurance_number: 'INS-TATA-771234', insurance_expiry: '2027-04-22',
      permit_type: 'State Permit (Maharashtra)', permit_expiry: '2028-04-22', fitness_expiry: '2028-04-22',
      puc_expiry: '2027-01-19', kyc_status: 'verified', is_available: 1, assigned_driver_id: null,
    },
    {
      id: 'veh-4', owner_id: 'usr-owner-2', vehicle_type_id: 'vt-14ft', reg_no: 'GJ-01-HT-7740',
      model_name: 'Eicher Pro 2049 14ft', body_type: 'Open', capacity_kg: 4000,
      rc_number: 'RC-GJ01-2021-77405', insurance_number: 'INS-NEWIND-66120', insurance_expiry: '2027-08-18',
      permit_type: 'All India National Permit', permit_expiry: '2027-12-31', fitness_expiry: '2027-07-05',
      puc_expiry: '2027-03-10', kyc_status: 'pending', is_available: 1, assigned_driver_id: null,
    },
  ];

  for (const v of vehicles) {
    await db.execute(
      `INSERT INTO vehicles (
        id, owner_id, vehicle_type_id, reg_no, model_name, body_type, capacity_kg,
        rc_number, insurance_number, insurance_expiry, permit_type, permit_expiry,
        fitness_expiry, puc_expiry, kyc_status, is_available, assigned_driver_id, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
      [
        v.id, v.owner_id, v.vehicle_type_id, v.reg_no, v.model_name, v.body_type, v.capacity_kg,
        v.rc_number, v.insurance_number, v.insurance_expiry, v.permit_type, v.permit_expiry,
        v.fitness_expiry, v.puc_expiry, v.kyc_status, v.is_available, v.assigned_driver_id, ts, ts,
      ]
    );
  }

  // 5. Seed Major Indian Cities
  const cities = [
    ['city-mum', 'Mumbai', 'Maharashtra', 19.076, 72.8777, 1.0],
    ['city-del', 'Delhi', 'Delhi NCR', 28.7041, 77.1025, 1.0],
    ['city-blr', 'Bengaluru', 'Karnataka', 12.9716, 77.5946, 1.0],
    ['city-hyd', 'Hyderabad', 'Telangana', 17.385, 78.4867, 1.0],
    ['city-pun', 'Pune', 'Maharashtra', 18.5204, 73.8567, 1.0],
    ['city-ahm', 'Ahmedabad', 'Gujarat', 23.0225, 72.5714, 1.0],
    ['city-chn', 'Chennai', 'Tamil Nadu', 13.0827, 80.2707, 1.0],
    ['city-kol', 'Kolkata', 'West Bengal', 22.5726, 88.3639, 1.0],
    ['city-jpr', 'Jaipur', 'Rajasthan', 26.9124, 75.7873, 1.0],
    ['city-srt', 'Surat', 'Gujarat', 21.1702, 72.8311, 1.0],
    ['city-lko', 'Lucknow', 'Uttar Pradesh', 26.8467, 80.9462, 1.0],
    ['city-ind', 'Indore', 'Madhya Pradesh', 22.7196, 75.8577, 1.0],
    ['city-nag', 'Nagpur', 'Maharashtra', 21.1458, 79.0882, 1.0],
    ['city-pat', 'Patna', 'Bihar', 25.5941, 85.1376, 1.0],
    ['city-chd', 'Chandigarh', 'Punjab / Haryana', 30.7333, 76.7794, 1.0],
    ['city-vja', 'Vijayawada', 'Andhra Pradesh', 16.5062, 80.648, 1.0],
  ] as const;

  for (const [id, name, state, lat, lng, surge] of cities) {
    await db.execute(
      `INSERT INTO cities (id, name, state, lat, lng, surge_multiplier, is_popular, is_active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,1,1,$7)`,
      [id, name, state, lat, lng, surge, ts]
    );
  }

  // 6. Seed Popular India Freight Corridors
  const routes = [
    ['rt-1', 'Mumbai', 'Pune', 150, 4.5, 'vt-14ft', 7500],
    ['rt-2', 'Delhi', 'Mumbai', 1420, 34, 'vt-32ft', 98000],
    ['rt-3', 'Delhi', 'Jaipur', 280, 6.5, 'vt-20ft', 16500],
    ['rt-4', 'Ahmedabad', 'Mumbai', 525, 11, 'vt-20ft', 28500],
    ['rt-5', 'Bengaluru', 'Chennai', 350, 8, 'vt-20ft', 19500],
    ['rt-6', 'Bengaluru', 'Hyderabad', 570, 12, 'vt-20ft', 30500],
    ['rt-7', 'Kolkata', 'Patna', 580, 14, 'vt-14ft', 24500],
    ['rt-8', 'Surat', 'Delhi', 1150, 26, 'vt-32ft', 82000],
    ['rt-9', 'Indore', 'Nagpur', 440, 10, 'vt-14ft', 18900],
    ['rt-10', 'Hyderabad', 'Vijayawada', 275, 6, 'vt-407', 10200],
  ] as const;

  for (const [id, origin, dest, dist, hrs, vtId, fare] of routes) {
    await db.execute(
      `INSERT INTO routes (id, origin_city, destination_city, distance_km, estimated_hours, default_vehicle_type_id, suggested_fare, is_popular, is_active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,1,1,$8)`,
      [id, origin, dest, dist, hrs, vtId, fare, ts]
    );
  }

  // 7. Seed Promo Codes
  const promos = [
    ['pr-1', 'FIRST500', 'Flat ₹500 OFF on your first truck booking', 'flat', 500, 2000, 500, 500, 18],
    ['pr-2', 'BHARAT10', '10% OFF on inter-city FTL bookings (up to ₹2,000)', 'percent', 10, 8000, 2000, 300, 42],
    ['pr-3', 'DIWALI200', 'Instant ₹200 OFF on mini trucks (Tata Ace / Pickup)', 'flat', 200, 700, 200, 1000, 64],
  ] as const;

  for (const [id, code, desc, type, val, minOrd, maxDisc, limit, used] of promos) {
    await db.execute(
      `INSERT INTO promo_codes (id, code, description, discount_type, discount_value, min_order_value, max_discount, usage_limit, used_count, expires_at, is_active, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'2027-12-31T23:59:59.000Z',1,$10)`,
      [id, code, desc, type, val, minOrd, maxDisc, limit, used, ts]
    );
  }

  // 8. Seed Homepage CMS Banners
  const banners = [
    {
      id: 'bn-1', title: 'Book Verified Trucks Across India in 60 Seconds',
      subtitle: 'Instant quote, live GPS tracking, Digital LR/Bilty & GST invoices under SAC 996511.',
      cta_text: 'Get Instant Quote', cta_link: '#estimator', badge: 'GST & E-Way Bill Ready', bg_theme: 'saffron', sort_order: 1,
    },
    {
      id: 'bn-2', title: 'Zero Idle Miles for Fleet Owners & Drivers',
      subtitle: 'Accept fixed-rate loads or bid directly on verified business shipments. Same-day payouts!',
      cta_text: 'Open Fleet Owner Portal', cta_link: '/owner', badge: '0% Joining Fee', bg_theme: 'navy', sort_order: 2,
    },
  ];
  for (const b of banners) {
    await db.execute(
      `INSERT INTO banners (id, title, subtitle, cta_text, cta_link, badge, bg_theme, is_active, sort_order, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,1,$8,$9)`,
      [b.id, b.title, b.subtitle, b.cta_text, b.cta_link, b.badge, b.bg_theme, b.sort_order, ts]
    );
  }

  // 9. Seed Sample Bookings (showing active trip, open load, bidding load, delivered trip)
  const bookings = [
    {
      id: 'bk-1', booking_code: 'TB-2026-1001', lr_number: 'LR/26-27/1001', invoice_number: 'INV/TB/26-27/1001',
      customer_id: 'usr-cust-1', owner_id: 'usr-owner-1', driver_id: 'usr-driver-1', vehicle_id: 'veh-1',
      vehicle_type_id: 'vt-20ft', pickup_city: 'Mumbai', pickup_address: 'Bhiwandi Warehouse Hub, Gate 4',
      pickup_lat: 19.2968, pickup_lng: 73.0631, drop_city: 'Pune', drop_address: 'Chakan MIDC Phase 2, Plot B-12',
      drop_lat: 18.7606, drop_lng: 73.8636, distance_km: 150, cargo_type: 'FMCG & Packaged Goods',
      cargo_weight_kg: 5800, cargo_value: 340000, eway_bill_no: '271048829104', gst_mode: 'rcm_5',
      consignor_name: 'Agarwal Steel & Traders', consignor_phone: '9811100002', consignor_gstin: '07AAACA8821B1Z2',
      consignee_name: 'Pune Retail Hub Pvt Ltd', consignee_phone: '9822211144', consignee_gstin: '27AAACP9910F1Z1',
      booking_mode: 'instant', payment_method: 'advance_balance', payment_status: 'partial',
      loading_helpers: 2, promo_code: 'FIRST500',
      base_fare: 3200, distance_charge: 6480, loading_charge: 1600, toll_estimate: 345,
      waiting_charge: 0, surge_amount: 0, discount_amount: 500, subtotal: 11125,
      gst_rate: 5, gst_amount: 556.25, total_fare: 11125, commission_pct: 9,
      commission_amount: 1001.25, tds_amount: 101.24, owner_payout: 10022.51, advance_paid: 3338,
      start_otp: '4829', status: 'in_transit', current_lat: 18.96, current_lng: 73.44, progress_pct: 62,
      arrived_pickup_at: new Date(Date.now() - 3 * 3600000).toISOString(),
      trip_started_at: new Date(Date.now() - 2 * 3600000).toISOString(),
      notes: 'Fragile cartons — cover with tarpaulin if raining.',
    },
    {
      id: 'bk-2', booking_code: 'TB-2026-1002', lr_number: 'LR/26-27/1002', invoice_number: null,
      customer_id: 'usr-cust-2', owner_id: null, driver_id: null, vehicle_id: null,
      vehicle_type_id: 'vt-20ft', pickup_city: 'Bengaluru', pickup_address: 'Peenya Industrial Estate, Stage 3',
      pickup_lat: 13.0285, pickup_lng: 77.5197, drop_city: 'Chennai', drop_address: 'Sriperumbudur Logistics Park',
      drop_lat: 12.9675, drop_lng: 79.9419, distance_km: 350, cargo_type: 'Electronics & Appliances',
      cargo_weight_kg: 6200, cargo_value: 820000, eway_bill_no: '291829004122', gst_mode: 'forward_18',
      consignor_name: 'Deccan FMCG Distributors', consignor_phone: '9845000003', consignor_gstin: '29AABCD4410K1Z9',
      consignee_name: 'South Tech Warehousing', consignee_phone: '9840099112', consignee_gstin: '33AAACS3301H1Z7',
      booking_mode: 'instant', payment_method: 'upi', payment_status: 'paid',
      loading_helpers: 2, promo_code: null,
      base_fare: 3200, distance_charge: 16080, loading_charge: 1600, toll_estimate: 805,
      waiting_charge: 0, surge_amount: 0, discount_amount: 0, subtotal: 21685,
      gst_rate: 18, gst_amount: 3903.3, total_fare: 25588.3, commission_pct: 9,
      commission_amount: 1951.65, tds_amount: 197.33, owner_payout: 19536.02, advance_paid: 25588.3,
      start_otp: '7314', status: 'pending', current_lat: 13.0285, current_lng: 77.5197, progress_pct: 0,
      notes: 'Urgent dispatch needed before 6 PM.',
    },
    {
      id: 'bk-3', booking_code: 'TB-2026-1003', lr_number: 'LR/26-27/1003', invoice_number: null,
      customer_id: 'usr-cust-1', owner_id: null, driver_id: null, vehicle_id: null,
      vehicle_type_id: 'vt-32ft', pickup_city: 'Delhi', pickup_address: 'Okhla Phase 2, Shed 19',
      pickup_lat: 28.5355, pickup_lng: 77.271, drop_city: 'Ahmedabad', drop_address: 'Aslali Transport Nagar, Block C',
      drop_lat: 22.9126, drop_lng: 72.596, distance_km: 930, cargo_type: 'Steel & Hardware',
      cargo_weight_kg: 14200, cargo_value: 1150000, eway_bill_no: '071190234811', gst_mode: 'rcm_5',
      consignor_name: 'Agarwal Steel & Traders', consignor_phone: '9811100002', consignor_gstin: '07AAACA8821B1Z2',
      consignee_name: 'Western Infra Corp', consignee_phone: '9825112233', consignee_gstin: '24AAACW5512D1Z3',
      booking_mode: 'bidding', payment_method: 'advance_balance', payment_status: 'pending',
      loading_helpers: 0, promo_code: null,
      base_fare: 5500, distance_charge: 61880, loading_charge: 0, toll_estimate: 2883,
      waiting_charge: 0, surge_amount: 0, discount_amount: 0, subtotal: 70263,
      gst_rate: 5, gst_amount: 3513.15, total_fare: 70263, commission_pct: 8,
      commission_amount: 5621.04, tds_amount: 646.42, owner_payout: 63995.54, advance_paid: 0,
      start_otp: '5502', status: 'bidding', current_lat: 28.5355, current_lng: 77.271, progress_pct: 0,
      notes: 'Open for competitive fleet owner bids. GPS mandatory.',
    },
    {
      id: 'bk-4', booking_code: 'TB-2026-1000', lr_number: 'LR/26-27/1000', invoice_number: 'INV/TB/26-27/1000',
      customer_id: 'usr-cust-1', owner_id: 'usr-owner-1', driver_id: 'usr-driver-2', vehicle_id: 'veh-2',
      vehicle_type_id: 'vt-ace', pickup_city: 'Delhi', pickup_address: 'Lajpat Nagar Market Gate 2',
      pickup_lat: 28.5677, pickup_lng: 77.2433, drop_city: 'Delhi', drop_address: 'Noida Sector 62 IT Park',
      drop_lat: 28.6279, drop_lng: 77.3649, distance_km: 19, cargo_type: 'Office Furniture & Boxes',
      cargo_weight_kg: 620, cargo_value: 42000, eway_bill_no: null, gst_mode: 'rcm_5',
      consignor_name: 'Agarwal Steel & Traders', consignor_phone: '9811100002', consignor_gstin: '07AAACA8821B1Z2',
      consignee_name: 'Vertex Consulting Noida', consignee_phone: '9810988776', consignee_gstin: null,
      booking_mode: 'instant', payment_method: 'upi', payment_status: 'paid',
      loading_helpers: 1, promo_code: null,
      base_fare: 450, distance_charge: 300, loading_charge: 350, toll_estimate: 10,
      waiting_charge: 150, surge_amount: 0, discount_amount: 0, subtotal: 1260,
      gst_rate: 0, gst_amount: 0, total_fare: 1260, commission_pct: 12,
      commission_amount: 151.2, tds_amount: 11.09, owner_payout: 1097.71, advance_paid: 1260,
      start_otp: '2194', status: 'delivered', current_lat: 28.6279, current_lng: 77.3649, progress_pct: 100,
      arrived_pickup_at: new Date(Date.now() - 28 * 3600000).toISOString(),
      trip_started_at: new Date(Date.now() - 27 * 3600000).toISOString(),
      arrived_drop_at: new Date(Date.now() - 26 * 3600000).toISOString(),
      delivered_at: new Date(Date.now() - 25.5 * 3600000).toISOString(),
      pod_receiver_name: 'Sunil Verma', pod_receiver_phone: '9810988776',
      pod_notes: 'All 14 boxes received intact with zero damage.', rating: 5,
      rating_comment: 'Very fast delivery and polite driver!',
    },
  ];

  for (const b of bookings) {
    await db.execute(
      `INSERT INTO bookings (
        id, booking_code, lr_number, invoice_number, customer_id, owner_id, driver_id, vehicle_id,
        vehicle_type_id, pickup_city, pickup_address, pickup_lat, pickup_lng,
        drop_city, drop_address, drop_lat, drop_lng, distance_km, cargo_type, cargo_weight_kg,
        cargo_value, eway_bill_no, gst_mode, consignor_name, consignor_phone, consignor_gstin,
        consignee_name, consignee_phone, consignee_gstin, booking_mode, payment_method, payment_status,
        loading_helpers, promo_code, base_fare, distance_charge, loading_charge, toll_estimate,
        waiting_charge, surge_amount, discount_amount, subtotal, gst_rate, gst_amount, total_fare,
        commission_pct, commission_amount, tds_amount, owner_payout, advance_paid, start_otp, status,
        notes, current_lat, current_lng, progress_pct, arrived_pickup_at, trip_started_at,
        arrived_drop_at, delivered_at, pod_receiver_name, pod_receiver_phone, pod_notes,
        rating, rating_comment, created_at, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,
        $24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44,$45,
        $46,$47,$48,$49,$50,$51,$52,$53,$54,$55,$56,$57,$58,$59,$60,$61,$62,$63,$64,$65,$66,$67
      )`,
      [
        b.id, b.booking_code, b.lr_number, b.invoice_number ?? null, b.customer_id,
        b.owner_id ?? null, b.driver_id ?? null, b.vehicle_id ?? null, b.vehicle_type_id,
        b.pickup_city, b.pickup_address, b.pickup_lat, b.pickup_lng,
        b.drop_city, b.drop_address, b.drop_lat, b.drop_lng, b.distance_km, b.cargo_type,
        b.cargo_weight_kg, b.cargo_value, b.eway_bill_no ?? null, b.gst_mode,
        b.consignor_name, b.consignor_phone, b.consignor_gstin ?? null,
        b.consignee_name, b.consignee_phone, b.consignee_gstin ?? null,
        b.booking_mode, b.payment_method, b.payment_status, b.loading_helpers, b.promo_code ?? null,
        b.base_fare, b.distance_charge, b.loading_charge, b.toll_estimate, b.waiting_charge,
        b.surge_amount, b.discount_amount, b.subtotal, b.gst_rate, b.gst_amount, b.total_fare,
        b.commission_pct, b.commission_amount, b.tds_amount, b.owner_payout, b.advance_paid,
        b.start_otp, b.status, b.notes ?? null, b.current_lat, b.current_lng, b.progress_pct,
        b.arrived_pickup_at ?? null, b.trip_started_at ?? null, b.arrived_drop_at ?? null,
        b.delivered_at ?? null, b.pod_receiver_name ?? null, b.pod_receiver_phone ?? null,
        b.pod_notes ?? null, b.rating ?? null, b.rating_comment ?? null, ts, ts,
      ]
    );
  }

  // 10. Seed Bids, Payouts, Transactions, Ticket & Audit Log
  await db.execute(
    `INSERT INTO bids (id, booking_id, owner_id, vehicle_id, bid_amount, note, status, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,'pending',$7)`,
    ['bid-1', 'bk-3', 'usr-owner-1', 'veh-2', 66500, 'GPS-enabled 32ft MXL ready at Okhla within 2 hours.', ts]
  );

  await db.execute(
    `INSERT INTO payout_requests (id, owner_id, amount, bank_account_name, bank_account_no, bank_ifsc, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
    ['pay-1', 'usr-owner-1', 15000, 'Singh Highway Roadlines', '50200045678912', 'HDFC0001234', ts, ts]
  );

  for (const [id, uid, bid, type, amt, desc, ref] of [
    ['tx-1', 'usr-owner-1', 'bk-4', 'credit', 1097.71, 'Trip settlement TB-2026-1000 (after commission & TDS)', 'SET-1000'],
    ['tx-2', 'usr-cust-1', 'bk-1', 'debit', 3338, 'Advance payment (30%) for TB-2026-1001 via UPI', 'UPI-8829104'],
    ['tx-3', 'usr-admin-1', 'bk-4', 'commission', 151.2, 'Platform commission on TB-2026-1000', 'COM-1000'],
  ] as const) {
    await db.execute(
      `INSERT INTO transactions (id, user_id, booking_id, type, amount, description, reference_no, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'completed',$8)`,
      [id, uid, bid, type, amt, desc, ref, ts]
    );
  }

  await db.execute(
    `INSERT INTO support_tickets (id, ticket_code, user_id, booking_id, category, subject, description, priority, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,'general',$5,$6,'medium','open',$7,$8)`,
    [
      'tkt-1', 'SUP-1042', 'usr-cust-1', 'bk-1',
      'Need updated consignee phone on LR',
      'Please add alternate warehouse manager phone +91 98222 11155 in remarks for delivery coordination.',
      ts, ts,
    ]
  );

  await db.execute(
    `INSERT INTO audit_logs (id, actor_id, actor_name, action, entity_type, entity_id, details, created_at)
     VALUES ($1,'usr-admin-1','Rajesh Sharma (Admin)','SYSTEM_SEED','platform','truckbharat','Initial Indian logistics marketplace seed completed',$2)`,
    ['aud-1', ts]
  );

  console.log('[SEED] TruckBharat database seeded successfully!');
}

if (require.main === module) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED] Error:', err);
      process.exit(1);
    });
}
