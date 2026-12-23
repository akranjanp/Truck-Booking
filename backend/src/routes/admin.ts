import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { getDb, nowIso } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { getAllSettings, logAudit, updateSettings } from '../services/settings';
import { emitEvent } from '../services/realtime';

const router = Router();
router.use(requireAuth, requireRole('admin'));

// GET /api/v1/admin/overview — executive KPIs & chart series
router.get('/overview', async (_req: Request, res: Response) => {
  try {
    const db = await getDb();
    const [
      bookingAgg,
      vehicleCounts,
      userCounts,
      pendingKycUsers,
      pendingKycVehicles,
      pendingPayouts,
      openTickets,
      vehicleMix,
      topRoutes,
      auditLogs,
    ] = await Promise.all([
      db.get<{ total: number; active: number; delivered: number; gmv: number; commission: number; gst: number }>(
        `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END) as active,
          SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_fare ELSE 0 END), 0) as gmv,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN commission_amount ELSE 0 END), 0) as commission,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN gst_amount ELSE 0 END), 0) as gst
         FROM bookings`
      ),
      db.get<{ total: number; verified: number }>(`SELECT COUNT(*) as total, SUM(CASE WHEN kyc_status='verified' THEN 1 ELSE 0 END) as verified FROM vehicles`),
      db.get<{ customers: number; owners: number; drivers: number; online_drivers: number }>(
        `SELECT
          SUM(CASE WHEN role='customer' THEN 1 ELSE 0 END) as customers,
          SUM(CASE WHEN role='owner' THEN 1 ELSE 0 END) as owners,
          SUM(CASE WHEN role='driver' THEN 1 ELSE 0 END) as drivers,
          SUM(CASE WHEN role='driver' AND is_online=1 THEN 1 ELSE 0 END) as online_drivers
         FROM users`
      ),
      db.query(`SELECT id, name, phone, role, company_name, gstin, dl_number, kyc_status, city, created_at FROM users WHERE kyc_status = 'pending' ORDER BY created_at DESC`),
      db.query(
        `SELECT v.*, vt.name as vehicle_type_name, u.name as owner_name, u.company_name as owner_company
         FROM vehicles v
         LEFT JOIN vehicle_types vt ON vt.id = v.vehicle_type_id
         LEFT JOIN users u ON u.id = v.owner_id
         WHERE v.kyc_status = 'pending' ORDER BY v.created_at DESC`
      ),
      db.get<{ cnt: number; amt: number }>(`SELECT COUNT(*) as cnt, COALESCE(SUM(amount),0) as amt FROM payout_requests WHERE status = 'pending'`),
      db.get<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM support_tickets WHERE status IN ('open','in_progress')`),
      db.query<{ name: string; count: number; revenue: number }>(
        `SELECT vt.name, COUNT(b.id) as count, COALESCE(SUM(b.total_fare), 0) as revenue
         FROM vehicle_types vt
         LEFT JOIN bookings b ON b.vehicle_type_id = vt.id AND b.status != 'cancelled'
         GROUP BY vt.id, vt.name
         ORDER BY revenue DESC LIMIT 6`
      ),
      db.query<{ route: string; trips: number; revenue: number }>(
        `SELECT (pickup_city || ' → ' || drop_city) as route, COUNT(*) as trips, COALESCE(SUM(total_fare), 0) as revenue
         FROM bookings WHERE status != 'cancelled'
         GROUP BY pickup_city, drop_city ORDER BY revenue DESC LIMIT 6`
      ),
      db.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 20'),
    ]);

    const revenueTrend = [
      { day: 'Mon', bookings: 14, gmv: 142000, commission: 13800 },
      { day: 'Tue', bookings: 19, gmv: 198000, commission: 18900 },
      { day: 'Wed', bookings: 16, gmv: 176000, commission: 16400 },
      { day: 'Thu', bookings: 24, gmv: 265000, commission: 24100 },
      { day: 'Fri', bookings: 29, gmv: 318000, commission: 29600 },
      { day: 'Sat', bookings: 22, gmv: 244000, commission: 22500 },
      { day: 'Today', bookings: 8 + Number(bookingAgg?.total || 0), gmv: 85000 + Number(bookingAgg?.gmv || 0), commission: 7900 + Number(bookingAgg?.commission || 0) },
    ];

    res.json({
      kpis: {
        total_bookings: Number(bookingAgg?.total || 0),
        active_trips: Number(bookingAgg?.active || 0),
        delivered_trips: Number(bookingAgg?.delivered || 0),
        gmv: Math.round(Number(bookingAgg?.gmv || 0)),
        commission_revenue: Math.round(Number(bookingAgg?.commission || 0)),
        gst_volume: Math.round(Number(bookingAgg?.gst || 0)),
        total_vehicles: Number(vehicleCounts?.total || 0),
        verified_vehicles: Number(vehicleCounts?.verified || 0),
        customers: Number(userCounts?.customers || 0),
        owners: Number(userCounts?.owners || 0),
        drivers: Number(userCounts?.drivers || 0),
        online_drivers: Number(userCounts?.online_drivers || 0),
        pending_kyc_count: pendingKycUsers.length + pendingKycVehicles.length,
        pending_payouts_count: Number(pendingPayouts?.cnt || 0),
        pending_payouts_amount: Number(pendingPayouts?.amt || 0),
        open_tickets: Number(openTickets?.cnt || 0),
      },
      pendingKycUsers,
      pendingKycVehicles,
      revenueTrend,
      vehicleMix,
      topRoutes,
      auditLogs,
    });
  } catch (err) {
    console.error('[ADMIN OVERVIEW]', err);
    res.status(500).json({ error: 'Failed to load admin overview' });
  }
});

// --- DYNAMIC SETTINGS & CMS ---
router.get('/settings', async (_req: Request, res: Response) => {
  res.json({ settings: await getAllSettings() });
});

router.put('/settings', async (req: Request, res: Response) => {
  try {
    const updated = await updateSettings(req.body || {});
    await logAudit(req.user!.id, req.user!.name, 'SETTINGS_UPDATED', 'settings', 'global', Object.keys(req.body || {}).join(', '));
    emitEvent(['admin', 'owners', 'drivers'], 'settings:updated', updated);
    res.json({ settings: updated });
  } catch (err) {
    console.error('[SETTINGS UPDATE]', err);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

// --- VEHICLE TYPES & DYNAMIC RATE CARDS ---
router.get('/vehicle-types', async (_req: Request, res: Response) => {
  const db = await getDb();
  const vehicleTypes = await db.query('SELECT * FROM vehicle_types ORDER BY sort_order ASC, capacity_kg ASC');
  res.json({ vehicleTypes });
});

router.post('/vehicle-types', async (req: Request, res: Response) => {
  try {
    const d = req.body || {};
    const db = await getDb();
    const id = `vt-${crypto.randomUUID().slice(0, 6)}`;
    const ts = nowIso();
    await db.execute(
      `INSERT INTO vehicle_types (
        id, code, name, name_hi, category, body_type, capacity_kg, dimensions_ft, description,
        base_fare, base_km, per_km_rate, min_fare, waiting_charge_per_hr, free_loading_mins,
        loading_helper_fee, surge_multiplier, commission_pct, toll_per_km_est, suitable_for,
        is_active, sort_order, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,1,$21,$22,$23)`,
      [
        id, String(d.code || id).toUpperCase().replace(/\s+/g, '_'),
        d.name, d.name_hi || d.name, d.category || 'medium', d.body_type || 'Open',
        Number(d.capacity_kg || 1000), d.dimensions_ft || '10 × 6 × 6 ft', d.description || '',
        Number(d.base_fare || 500), Number(d.base_km || 5), Number(d.per_km_rate || 25),
        Number(d.min_fare || 500), Number(d.waiting_charge_per_hr || 200), Number(d.free_loading_mins || 60),
        Number(d.loading_helper_fee || 400), Number(d.surge_multiplier || 1.0), Number(d.commission_pct || 10),
        Number(d.toll_per_km_est || 1.5), d.suitable_for || 'General cargo', Number(d.sort_order || 20), ts, ts,
      ]
    );
    await logAudit(req.user!.id, req.user!.name, 'VEHICLE_TYPE_CREATED', 'vehicle_type', id, d.name);
    res.status(201).json({ vehicleType: await db.get('SELECT * FROM vehicle_types WHERE id = $1', [id]) });
  } catch (err) {
    console.error('[CREATE VEHICLE TYPE]', err);
    res.status(400).json({ error: 'Could not create vehicle type (check duplicate code).' });
  }
});

router.patch('/vehicle-types/:id', async (req: Request, res: Response) => {
  try {
    const d = req.body || {};
    const db = await getDb();
    const allowed = [
      'name', 'name_hi', 'category', 'body_type', 'capacity_kg', 'dimensions_ft', 'description',
      'base_fare', 'base_km', 'per_km_rate', 'min_fare', 'waiting_charge_per_hr',
      'free_loading_mins', 'loading_helper_fee', 'surge_multiplier', 'commission_pct',
      'toll_per_km_est', 'suitable_for', 'is_active', 'sort_order',
    ];
    const updates: string[] = [];
    const params: (string | number | boolean | null)[] = [];
    let idx = 1;
    for (const k of allowed) {
      if (d[k] !== undefined) {
        updates.push(`${k} = $${idx++}`);
        params.push(k === 'is_active' ? (d[k] ? 1 : 0) : d[k]);
      }
    }
    updates.push(`updated_at = $${idx++}`);
    params.push(nowIso());
    params.push(String(req.params.id));
    await db.execute(`UPDATE vehicle_types SET ${updates.join(', ')} WHERE id = $${idx}`, params);
    await logAudit(req.user!.id, req.user!.name, 'RATE_CARD_UPDATED', 'vehicle_type', String(req.params.id), JSON.stringify(d).slice(0, 180));
    res.json({ vehicleType: await db.get('SELECT * FROM vehicle_types WHERE id = $1', [req.params.id]) });
  } catch (err) {
    console.error('[UPDATE VEHICLE TYPE]', err);
    res.status(500).json({ error: 'Failed to update rate card' });
  }
});

// --- CITIES & ROUTES ---
router.get('/cities', async (_req: Request, res: Response) => {
  const db = await getDb();
  res.json({ cities: await db.query('SELECT * FROM cities ORDER BY name ASC') });
});

router.post('/cities', async (req: Request, res: Response) => {
  const d = req.body || {};
  const db = await getDb();
  const id = `city-${crypto.randomUUID().slice(0, 6)}`;
  await db.execute(
    `INSERT INTO cities (id, name, state, lat, lng, surge_multiplier, is_popular, is_active, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,1,1,$7)`,
    [id, d.name, d.state, Number(d.lat || 22.9734), Number(d.lng || 78.6569), Number(d.surge_multiplier || 1.0), nowIso()]
  );
  res.status(201).json({ city: await db.get('SELECT * FROM cities WHERE id = $1', [id]) });
});

router.patch('/cities/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { surge_multiplier, is_active } = req.body || {};
  await db.execute(
    `UPDATE cities SET surge_multiplier = COALESCE($1, surge_multiplier), is_active = COALESCE($2, is_active) WHERE id = $3`,
    [surge_multiplier !== undefined ? Number(surge_multiplier) : null, is_active !== undefined ? (is_active ? 1 : 0) : null, req.params.id]
  );
  res.json({ city: await db.get('SELECT * FROM cities WHERE id = $1', [req.params.id]) });
});

router.get('/routes', async (_req: Request, res: Response) => {
  const db = await getDb();
  res.json({ routes: await db.query('SELECT * FROM routes ORDER BY distance_km ASC') });
});

router.post('/routes', async (req: Request, res: Response) => {
  const d = req.body || {};
  const db = await getDb();
  const id = `rt-${crypto.randomUUID().slice(0, 6)}`;
  await db.execute(
    `INSERT INTO routes (id, origin_city, destination_city, distance_km, estimated_hours, default_vehicle_type_id, suggested_fare, is_popular, is_active, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,1,1,$8)`,
    [id, d.origin_city, d.destination_city, Number(d.distance_km), Number(d.estimated_hours || 8), d.default_vehicle_type_id || 'vt-20ft', Number(d.suggested_fare), nowIso()]
  );
  res.status(201).json({ route: await db.get('SELECT * FROM routes WHERE id = $1', [id]) });
});

router.delete('/routes/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  await db.execute('DELETE FROM routes WHERE id = $1', [req.params.id]);
  res.json({ deleted: true });
});

// --- PROMO CODES ---
router.get('/promos', async (_req: Request, res: Response) => {
  const db = await getDb();
  res.json({ promos: await db.query('SELECT * FROM promo_codes ORDER BY created_at DESC') });
});

router.post('/promos', async (req: Request, res: Response) => {
  const d = req.body || {};
  const db = await getDb();
  const id = `pr-${crypto.randomUUID().slice(0, 6)}`;
  await db.execute(
    `INSERT INTO promo_codes (id, code, description, discount_type, discount_value, min_order_value, max_discount, usage_limit, used_count, expires_at, is_active, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,1,$10)`,
    [
      id, String(d.code).toUpperCase().trim(), d.description || 'Special freight discount',
      d.discount_type || 'flat', Number(d.discount_value || 0), Number(d.min_order_value || 0),
      Number(d.max_discount || 0), Number(d.usage_limit || 500),
      d.expires_at || '2027-12-31T23:59:59.000Z', nowIso(),
    ]
  );
  await logAudit(req.user!.id, req.user!.name, 'PROMO_CREATED', 'promo_code', id, String(d.code).toUpperCase());
  res.status(201).json({ promo: await db.get('SELECT * FROM promo_codes WHERE id = $1', [id]) });
});

router.patch('/promos/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { is_active } = req.body || {};
  await db.execute('UPDATE promo_codes SET is_active = $1 WHERE id = $2', [is_active ? 1 : 0, req.params.id]);
  res.json({ promo: await db.get('SELECT * FROM promo_codes WHERE id = $1', [req.params.id]) });
});

router.delete('/promos/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  await db.execute('DELETE FROM promo_codes WHERE id = $1', [req.params.id]);
  res.json({ deleted: true });
});

// --- BANNERS CMS ---
router.get('/banners', async (_req: Request, res: Response) => {
  const db = await getDb();
  res.json({ banners: await db.query('SELECT * FROM banners ORDER BY sort_order ASC') });
});

router.post('/banners', async (req: Request, res: Response) => {
  const d = req.body || {};
  const db = await getDb();
  const id = `bn-${crypto.randomUUID().slice(0, 6)}`;
  await db.execute(
    `INSERT INTO banners (id, title, subtitle, cta_text, cta_link, badge, bg_theme, is_active, sort_order, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,1,$8,$9)`,
    [id, d.title, d.subtitle, d.cta_text || 'Book Now', d.cta_link || '#estimator', d.badge || '', d.bg_theme || 'saffron', Number(d.sort_order || 1), nowIso()]
  );
  res.status(201).json({ banner: await db.get('SELECT * FROM banners WHERE id = $1', [id]) });
});

router.patch('/banners/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { is_active, title, subtitle, badge, bg_theme } = req.body || {};
  await db.execute(
    `UPDATE banners SET
      is_active = COALESCE($1, is_active),
      title = COALESCE($2, title),
      subtitle = COALESCE($3, subtitle),
      badge = COALESCE($4, badge),
      bg_theme = COALESCE($5, bg_theme)
     WHERE id = $6`,
    [is_active !== undefined ? (is_active ? 1 : 0) : null, title ?? null, subtitle ?? null, badge ?? null, bg_theme ?? null, req.params.id]
  );
  res.json({ banner: await db.get('SELECT * FROM banners WHERE id = $1', [req.params.id]) });
});

router.delete('/banners/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  await db.execute('DELETE FROM banners WHERE id = $1', [req.params.id]);
  res.json({ deleted: true });
});

// --- USERS & KYC MANAGEMENT ---
router.get('/users', async (req: Request, res: Response) => {
  const db = await getDb();
  const role = req.query.role ? String(req.query.role) : null;
  let sql = `SELECT id, name, phone, email, role, company_name, gstin, city, language, kyc_status, kyc_notes, wallet_balance, is_active, is_online, dl_number, rating, total_trips, created_at FROM users`;
  const params: string[] = [];
  if (role && role !== 'all') {
    sql += ' WHERE role = $1';
    params.push(role);
  }
  sql += ' ORDER BY created_at DESC';
  res.json({ users: await db.query(sql, params) });
});

router.patch('/users/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { kyc_status, kyc_notes, is_active, wallet_adjust, wallet_reason } = req.body || {};
  if (kyc_status) {
    await db.execute('UPDATE users SET kyc_status = $1, kyc_notes = $2, updated_at = $3 WHERE id = $4', [
      kyc_status, kyc_notes || null, nowIso(), req.params.id,
    ]);
    await logAudit(req.user!.id, req.user!.name, `KYC_${String(kyc_status).toUpperCase()}`, 'user', String(req.params.id), kyc_notes || '');
  }
  if (is_active !== undefined) {
    await db.execute('UPDATE users SET is_active = $1, updated_at = $2 WHERE id = $3', [is_active ? 1 : 0, nowIso(), req.params.id]);
    await logAudit(req.user!.id, req.user!.name, is_active ? 'USER_ACTIVATED' : 'USER_SUSPENDED', 'user', String(req.params.id));
  }
  if (wallet_adjust !== undefined && Number(wallet_adjust) !== 0) {
    const amt = Number(wallet_adjust);
    await db.execute('UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2', [amt, req.params.id]);
    await db.execute(
      `INSERT INTO transactions (id, user_id, type, amount, description, reference_no, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'completed',$7)`,
      [`tx-${crypto.randomUUID().slice(0, 8)}`, req.params.id, amt > 0 ? 'credit' : 'debit', Math.abs(amt), wallet_reason || 'Admin wallet adjustment', `ADM-${Date.now().toString().slice(-5)}`, nowIso()]
    );
    await logAudit(req.user!.id, req.user!.name, 'WALLET_ADJUST', 'user', String(req.params.id), `${amt > 0 ? '+' : ''}₹${amt} (${wallet_reason || ''})`);
  }
  const user = await db.get('SELECT id, name, phone, role, kyc_status, is_active, wallet_balance FROM users WHERE id = $1', [req.params.id]);
  res.json({ user });
});

router.patch('/vehicles/:id/kyc', async (req: Request, res: Response) => {
  const db = await getDb();
  const { kyc_status, kyc_notes } = req.body || {};
  await db.execute('UPDATE vehicles SET kyc_status = $1, kyc_notes = $2, updated_at = $3 WHERE id = $4', [
    kyc_status, kyc_notes || null, nowIso(), req.params.id,
  ]);
  await logAudit(req.user!.id, req.user!.name, `VEHICLE_KYC_${String(kyc_status).toUpperCase()}`, 'vehicle', String(req.params.id), kyc_notes || '');
  res.json({ vehicle: await db.get('SELECT * FROM vehicles WHERE id = $1', [req.params.id]) });
});

// --- PAYOUTS ---
router.get('/payouts', async (_req: Request, res: Response) => {
  const db = await getDb();
  const payouts = await db.query(
    `SELECT p.*, u.name as owner_name, u.company_name as owner_company, u.phone as owner_phone
     FROM payout_requests p LEFT JOIN users u ON u.id = p.owner_id
     ORDER BY p.created_at DESC`
  );
  res.json({ payouts });
});

router.patch('/payouts/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { status, utr_number, admin_note } = req.body || {};
  await db.execute(
    'UPDATE payout_requests SET status = $1, utr_number = $2, admin_note = $3, updated_at = $4 WHERE id = $5',
    [status, utr_number || null, admin_note || null, nowIso(), req.params.id]
  );
  if (status === 'rejected') {
    const pay = await db.get<{ owner_id: string; amount: number }>('SELECT owner_id, amount FROM payout_requests WHERE id = $1', [req.params.id]);
    if (pay) {
      await db.execute('UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2', [pay.amount, pay.owner_id]);
    }
  }
  await logAudit(req.user!.id, req.user!.name, `PAYOUT_${String(status).toUpperCase()}`, 'payout', String(req.params.id), `UTR: ${utr_number || '-'}`);
  res.json({ payout: await db.get('SELECT * FROM payout_requests WHERE id = $1', [req.params.id]) });
});

// --- SUPPORT TICKETS ---
router.patch('/tickets/:id', async (req: Request, res: Response) => {
  const db = await getDb();
  const { status, resolution_note } = req.body || {};
  await db.execute(
    'UPDATE support_tickets SET status = $1, resolution_note = $2, updated_at = $3 WHERE id = $4',
    [status, resolution_note || null, nowIso(), req.params.id]
  );
  await logAudit(req.user!.id, req.user!.name, `TICKET_${String(status).toUpperCase()}`, 'ticket', String(req.params.id), resolution_note || '');
  res.json({ ticket: await db.get('SELECT * FROM support_tickets WHERE id = $1', [req.params.id]) });
});

export default router;
