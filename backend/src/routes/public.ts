import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { calculateQuote } from '../services/pricing';
import { getAllSettings } from '../services/settings';

const router = Router();

// GET /api/v1/public/bootstrap — single fast payload for homepage & quote widget
router.get('/bootstrap', async (_req: Request, res: Response) => {
  try {
    const db = await getDb();
    const [settings, vehicleTypes, cities, routes, banners, promos, statsRow] = await Promise.all([
      getAllSettings(),
      db.query('SELECT * FROM vehicle_types WHERE is_active = 1 ORDER BY sort_order ASC, capacity_kg ASC'),
      db.query('SELECT * FROM cities WHERE is_active = 1 ORDER BY is_popular DESC, name ASC'),
      db.query(
        `SELECT r.*, vt.name as vehicle_type_name, vt.capacity_kg
         FROM routes r
         LEFT JOIN vehicle_types vt ON vt.id = r.default_vehicle_type_id
         WHERE r.is_active = 1
         ORDER BY r.is_popular DESC, r.distance_km ASC`
      ),
      db.query('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC'),
      db.query('SELECT id, code, description, discount_type, discount_value, min_order_value, max_discount FROM promo_codes WHERE is_active = 1'),
      db.get<{ total_trips: number; verified_trucks: number; active_drivers: number }>(
        `SELECT
          (SELECT COUNT(*) FROM bookings) as total_trips,
          (SELECT COUNT(*) FROM vehicles WHERE kyc_status = 'verified') as verified_trucks,
          (SELECT COUNT(*) FROM users WHERE role = 'driver' AND is_active = 1) as active_drivers`
      ),
    ]);

    res.json({
      settings,
      vehicleTypes,
      cities,
      routes,
      banners,
      promos,
      stats: {
        total_trips: 12450 + Number(statsRow?.total_trips || 0),
        verified_trucks: 1840 + Number(statsRow?.verified_trucks || 0),
        active_drivers: 2150 + Number(statsRow?.active_drivers || 0),
        cities_covered: cities.length,
      },
    });
  } catch (err) {
    console.error('[PUBLIC BOOTSTRAP]', err);
    res.status(500).json({ error: 'Failed to load marketplace data' });
  }
});

// POST /api/v1/public/quote — live dynamic fare estimator
router.post('/quote', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      vehicleTypeId: z.string().min(1),
      pickupCity: z.string().min(2),
      dropCity: z.string().min(2),
      distanceKm: z.number().positive().optional(),
      loadingHelpers: z.number().int().min(0).max(6).optional(),
      promoCode: z.string().optional(),
      gstMode: z.enum(['rcm_5', 'forward_18', 'exempt']).optional(),
      cargoValue: z.number().min(0).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quote input' });
      return;
    }

    const quote = await calculateQuote(parsed.data);
    res.json({ quote });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to calculate fare quote';
    res.status(400).json({ error: message });
  }
});

// GET /api/v1/public/track/:code — shareable live tracking link
router.get('/track/:code', async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const booking = await db.get<Record<string, unknown>>(
      `SELECT b.id, b.booking_code, b.lr_number, b.pickup_city, b.pickup_address, b.pickup_lat, b.pickup_lng,
              b.drop_city, b.drop_address, b.drop_lat, b.drop_lng, b.distance_km, b.cargo_type, b.cargo_weight_kg,
              b.status, b.current_lat, b.current_lng, b.progress_pct, b.arrived_pickup_at, b.trip_started_at,
              b.arrived_drop_at, b.delivered_at, b.pod_receiver_name, b.created_at, b.updated_at,
              vt.name as vehicle_type_name, vt.body_type,
              v.reg_no as vehicle_reg_no,
              d.name as driver_name, d.phone as driver_phone, d.rating as driver_rating
       FROM bookings b
       LEFT JOIN vehicle_types vt ON vt.id = b.vehicle_type_id
       LEFT JOIN vehicles v ON v.id = b.vehicle_id
       LEFT JOIN users d ON d.id = b.driver_id
       WHERE UPPER(b.booking_code) = UPPER($1) OR UPPER(b.lr_number) = UPPER($2)`,
      [req.params.code, req.params.code]
    );

    if (!booking) {
      res.status(404).json({ error: 'Booking or LR number not found.' });
      return;
    }
    const settings = await getAllSettings();
    res.json({ booking, brand_name: settings.brand_name, support_phone: settings.support_phone });
  } catch (err) {
    console.error('[PUBLIC TRACK]', err);
    res.status(500).json({ error: 'Failed to load tracking info' });
  }
});

export default router;
