import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { getDb, nowIso } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { calculateQuote } from '../services/pricing';
import { getAllSettings, logAudit } from '../services/settings';
import { broadcastBookingUpdate, emitEvent } from '../services/realtime';

const router = Router();

async function getEnrichedBooking(id: string) {
  const db = await getDb();
  const booking = await db.get<Record<string, unknown>>(
    `SELECT b.*,
            vt.name as vehicle_type_name, vt.name_hi as vehicle_type_name_hi, vt.body_type, vt.capacity_kg,
            vt.waiting_charge_per_hr, vt.free_loading_mins,
            v.reg_no as vehicle_reg_no, v.model_name as vehicle_model_name,
            c.name as customer_name, c.phone as customer_phone, c.company_name as customer_company,
            o.name as owner_name, o.phone as owner_phone, o.company_name as owner_company,
            d.name as driver_name, d.phone as driver_phone, d.rating as driver_rating, d.dl_number as driver_dl_number
     FROM bookings b
     LEFT JOIN vehicle_types vt ON vt.id = b.vehicle_type_id
     LEFT JOIN vehicles v ON v.id = b.vehicle_id
     LEFT JOIN users c ON c.id = b.customer_id
     LEFT JOIN users o ON o.id = b.owner_id
     LEFT JOIN users d ON d.id = b.driver_id
     WHERE b.id = $1`,
    [id]
  );
  if (!booking) return null;
  const bids = await db.query(
    `SELECT bd.*, u.name as owner_name, u.company_name as owner_company, u.rating as owner_rating,
            v.reg_no as vehicle_reg_no
     FROM bids bd
     LEFT JOIN users u ON u.id = bd.owner_id
     LEFT JOIN vehicles v ON v.id = bd.vehicle_id
     WHERE bd.booking_id = $1
     ORDER BY bd.bid_amount ASC`,
    [id]
  );
  return { ...booking, bids };
}

function generateBookingCode(): string {
  const num = 1000 + Math.floor(Math.random() * 8999);
  return `TB-2026-${num}`;
}

function generateOtp(): string {
  return String(1000 + Math.floor(Math.random() * 8999));
}

// GET /api/v1/bookings — role-scoped list
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const { role, id } = req.user!;
    const statusFilter = req.query.status ? String(req.query.status) : null;

    let sql = `
      SELECT b.*,
             vt.name as vehicle_type_name, vt.name_hi as vehicle_type_name_hi, vt.body_type, vt.capacity_kg,
             vt.waiting_charge_per_hr, vt.free_loading_mins,
             v.reg_no as vehicle_reg_no, v.model_name as vehicle_model_name,
             c.name as customer_name, c.phone as customer_phone, c.company_name as customer_company,
             o.name as owner_name, o.phone as owner_phone, o.company_name as owner_company,
             d.name as driver_name, d.phone as driver_phone, d.rating as driver_rating
      FROM bookings b
      LEFT JOIN vehicle_types vt ON vt.id = b.vehicle_type_id
      LEFT JOIN vehicles v ON v.id = b.vehicle_id
      LEFT JOIN users c ON c.id = b.customer_id
      LEFT JOIN users o ON o.id = b.owner_id
      LEFT JOIN users d ON d.id = b.driver_id
    `;
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    let idx = 1;

    if (role === 'customer') {
      conditions.push(`b.customer_id = $${idx++}`);
      params.push(id);
    } else if (role === 'owner') {
      const scope = String(req.query.scope || 'all');
      if (scope === 'loadboard') {
        conditions.push(`b.status IN ('pending', 'bidding')`);
      } else if (scope === 'mine') {
        conditions.push(`b.owner_id = $${idx++}`);
        params.push(id);
      } else {
        conditions.push(`(b.owner_id = $${idx++} OR b.status IN ('pending', 'bidding'))`);
        params.push(id);
      }
    } else if (role === 'driver') {
      const scope = String(req.query.scope || 'all');
      if (scope === 'available') {
        conditions.push(`b.status = 'pending'`);
      } else if (scope === 'mine') {
        conditions.push(`b.driver_id = $${idx++}`);
        params.push(id);
      } else {
        conditions.push(`(b.driver_id = $${idx++} OR b.status = 'pending')`);
        params.push(id);
      }
    }

    if (statusFilter && statusFilter !== 'all') {
      conditions.push(`b.status = $${idx++}`);
      params.push(statusFilter);
    }

    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`;
    }
    sql += ' ORDER BY b.created_at DESC';

    const rows = await db.query<Record<string, unknown>>(sql, params);
    const enriched = await Promise.all(
      rows.map(async (row) => {
        const bids = await db.query(
          `SELECT bd.*, u.name as owner_name, u.company_name as owner_company, v.reg_no as vehicle_reg_no
           FROM bids bd
           LEFT JOIN users u ON u.id = bd.owner_id
           LEFT JOIN vehicles v ON v.id = bd.vehicle_id
           WHERE bd.booking_id = $1
           ORDER BY bd.bid_amount ASC`,
          [String(row.id)]
        );
        return { ...row, bids };
      })
    );

    res.json({ bookings: enriched });
  } catch (err) {
    console.error('[BOOKINGS LIST]', err);
    res.status(500).json({ error: 'Failed to load bookings' });
  }
});

// GET /api/v1/bookings/:id
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  const booking = await getEnrichedBooking(String(req.params.id));
  if (!booking) {
    res.status(404).json({ error: 'Booking not found' });
    return;
  }
  const settings = await getAllSettings();
  res.json({ booking, company: settings });
});

// POST /api/v1/bookings — create new truck booking
router.post('/', requireAuth, requireRole('customer', 'admin'), async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      vehicleTypeId: z.string().min(1),
      pickupCity: z.string().min(2),
      pickupAddress: z.string().min(3),
      dropCity: z.string().min(2),
      dropAddress: z.string().min(3),
      distanceKm: z.number().positive().optional(),
      cargoType: z.string().min(2),
      cargoWeightKg: z.number().positive(),
      cargoValue: z.number().min(0).optional(),
      ewayBillNo: z.string().optional(),
      gstMode: z.enum(['rcm_5', 'forward_18', 'exempt']).optional(),
      consignorName: z.string().optional(),
      consignorPhone: z.string().optional(),
      consignorGstin: z.string().optional(),
      consigneeName: z.string().optional(),
      consigneePhone: z.string().optional(),
      consigneeGstin: z.string().optional(),
      bookingMode: z.enum(['instant', 'bidding']).optional(),
      paymentMethod: z.enum(['upi', 'cod', 'advance_balance', 'wallet']).optional(),
      scheduledAt: z.string().optional(),
      loadingHelpers: z.number().int().min(0).max(6).optional(),
      promoCode: z.string().optional(),
      notes: z.string().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details' });
      return;
    }

    const d = parsed.data;
    const settings = await getAllSettings();
    const quote = await calculateQuote({
      vehicleTypeId: d.vehicleTypeId,
      pickupCity: d.pickupCity,
      dropCity: d.dropCity,
      distanceKm: d.distanceKm,
      loadingHelpers: d.loadingHelpers,
      promoCode: d.promoCode,
      gstMode: d.gstMode,
      cargoValue: d.cargoValue,
    });

    const db = await getDb();
    const id = `bk-${crypto.randomUUID().slice(0, 8)}`;
    const code = generateBookingCode();
    const lrNum = `LR/26-27/${Math.floor(1000 + Math.random() * 8999)}`;
    const ts = nowIso();
    const bookingMode = d.bookingMode || (settings.enable_instant_booking ? 'instant' : 'bidding');
    const status = bookingMode === 'bidding' ? 'bidding' : 'pending';
    const paymentMethod = d.paymentMethod || 'upi';

    let paymentStatus = 'pending';
    let advancePaid = 0;

    if (paymentMethod === 'wallet') {
      const cust = await db.get<{ wallet_balance: number }>('SELECT wallet_balance FROM users WHERE id = $1', [req.user!.id]);
      if (!cust || Number(cust.wallet_balance) < quote.totalFare) {
        res.status(400).json({ error: 'Insufficient wallet balance. Choose UPI or Cash/To-Pay.' });
        return;
      }
      await db.execute('UPDATE users SET wallet_balance = wallet_balance - $1 WHERE id = $2', [quote.totalFare, req.user!.id]);
      paymentStatus = 'paid';
      advancePaid = quote.totalFare;
      await db.execute(
        `INSERT INTO transactions (id, user_id, booking_id, type, amount, description, reference_no, status, created_at)
         VALUES ($1,$2,$3,'debit',$4,$5,$6,'completed',$7)`,
        [`tx-${crypto.randomUUID().slice(0, 8)}`, req.user!.id, id, quote.totalFare, `Wallet payment for ${code}`, `WAL-${code}`, ts]
      );
    } else if (paymentMethod === 'upi') {
      // Demo instant UPI confirmation
      paymentStatus = 'paid';
      advancePaid = quote.totalFare;
      await db.execute(
        `INSERT INTO transactions (id, user_id, booking_id, type, amount, description, reference_no, status, created_at)
         VALUES ($1,$2,$3,'debit',$4,$5,$6,'completed',$7)`,
        [`tx-${crypto.randomUUID().slice(0, 8)}`, req.user!.id, id, quote.totalFare, `UPI payment for ${code}`, `UPI-${Date.now().toString().slice(-6)}`, ts]
      );
    } else if (paymentMethod === 'advance_balance') {
      paymentStatus = 'partial';
      advancePaid = quote.advanceAmount;
      await db.execute(
        `INSERT INTO transactions (id, user_id, booking_id, type, amount, description, reference_no, status, created_at)
         VALUES ($1,$2,$3,'debit',$4,$5,$6,'completed',$7)`,
        [`tx-${crypto.randomUUID().slice(0, 8)}`, req.user!.id, id, quote.advanceAmount, `Advance (${settings.advance_pct}%) for ${code}`, `ADV-${code}`, ts]
      );
    }

    if (quote.promoApplied) {
      await db.execute('UPDATE promo_codes SET used_count = used_count + 1 WHERE UPPER(code) = UPPER($1)', [quote.promoApplied]);
    }

    await db.execute(
      `INSERT INTO bookings (
        id, booking_code, lr_number, customer_id, vehicle_type_id,
        pickup_city, pickup_address, pickup_lat, pickup_lng,
        drop_city, drop_address, drop_lat, drop_lng,
        distance_km, cargo_type, cargo_weight_kg, cargo_value, eway_bill_no, gst_mode,
        consignor_name, consignor_phone, consignor_gstin,
        consignee_name, consignee_phone, consignee_gstin,
        booking_mode, payment_method, payment_status, scheduled_at, loading_helpers, promo_code,
        base_fare, distance_charge, loading_charge, toll_estimate, waiting_charge,
        surge_amount, discount_amount, subtotal, gst_rate, gst_amount, total_fare,
        commission_pct, commission_amount, tds_amount, owner_payout, advance_paid,
        start_otp, status, notes, current_lat, current_lng, progress_pct, created_at, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,
        $23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,0,$36,$37,$38,$39,$40,$41,
        $42,$43,$44,$45,$46,$47,$48,$49,$50,$51,0,$52,$53
      )`,
      [
        id, code, lrNum, req.user!.id, quote.vehicleType.id,
        quote.pickupCity, d.pickupAddress, quote.pickupCoords?.lat ?? 19.076, quote.pickupCoords?.lng ?? 72.8777,
        quote.dropCity, d.dropAddress, quote.dropCoords?.lat ?? 28.7041, quote.dropCoords?.lng ?? 77.1025,
        quote.distanceKm, d.cargoType, d.cargoWeightKg, d.cargoValue ?? 0, d.ewayBillNo || null, quote.gstMode,
        d.consignorName || req.user!.name, d.consignorPhone || req.user!.phone, d.consignorGstin || null,
        d.consigneeName || 'Consignee Receiver', d.consigneePhone || req.user!.phone, d.consigneeGstin || null,
        bookingMode, paymentMethod, paymentStatus, d.scheduledAt || null, d.loadingHelpers ?? 0, quote.promoApplied,
        quote.baseFare, quote.distanceCharge, quote.loadingCharge, quote.tollEstimate,
        quote.surgeAmount, quote.discountAmount, quote.subtotal, quote.gstRate, quote.gstAmount, quote.totalFare,
        quote.commissionPct, quote.commissionAmount, quote.tdsAmount, quote.ownerPayout, advancePaid,
        generateOtp(), status, d.notes || null,
        quote.pickupCoords?.lat ?? 19.076, quote.pickupCoords?.lng ?? 72.8777, ts, ts,
      ]
    );

    const booking = await getEnrichedBooking(id);
    if (booking) {
      broadcastBookingUpdate(booking, 'booking:created');
      emitEvent(['owners', 'drivers'], 'booking:new_load', booking);
    }
    await logAudit(req.user!.id, req.user!.name, 'BOOKING_CREATED', 'booking', id, `${code} ${quote.pickupCity} -> ${quote.dropCity} ₹${quote.totalFare}`);

    res.status(201).json({ booking });
  } catch (err) {
    console.error('[BOOKING CREATE]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create booking' });
  }
});

// POST /api/v1/bookings/:id/accept — Owner or Driver accepts instant load
router.post('/:id/accept', requireAuth, requireRole('owner', 'driver', 'admin'), async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (!['pending', 'bidding'].includes(String(booking.status))) {
      res.status(400).json({ error: `Booking is already ${booking.status}.` });
      return;
    }

    let ownerId = booking.owner_id as string | null;
    let driverId = booking.driver_id as string | null;
    let vehicleId = req.body?.vehicleId || booking.vehicle_id || null;
    let newStatus = 'accepted';

    if (req.user!.role === 'owner') {
      ownerId = req.user!.id;
      if (req.body?.driverId) {
        driverId = req.body.driverId;
        newStatus = 'assigned';
      }
      if (!vehicleId) {
        const veh = await db.get<{ id: string; assigned_driver_id: string | null }>(
          'SELECT id, assigned_driver_id FROM vehicles WHERE owner_id = $1 AND is_available = 1 LIMIT 1',
          [req.user!.id]
        );
        if (veh) {
          vehicleId = veh.id;
          if (!driverId && veh.assigned_driver_id) {
            driverId = veh.assigned_driver_id;
            newStatus = 'assigned';
          }
        }
      }
    } else if (req.user!.role === 'driver') {
      driverId = req.user!.id;
      const drv = await db.get<{ owner_id: string | null }>('SELECT owner_id FROM users WHERE id = $1', [req.user!.id]);
      ownerId = drv?.owner_id || ownerId || req.user!.id;
      const veh = await db.get<{ id: string }>('SELECT id FROM vehicles WHERE assigned_driver_id = $1 LIMIT 1', [req.user!.id]);
      vehicleId = veh?.id || vehicleId;
      newStatus = 'assigned';
    } else if (req.user!.role === 'admin') {
      ownerId = req.body?.ownerId || ownerId;
      driverId = req.body?.driverId || driverId;
      newStatus = driverId ? 'assigned' : 'accepted';
    }

    await db.execute(
      `UPDATE bookings SET owner_id = $1, driver_id = $2, vehicle_id = $3, status = $4, updated_at = $5 WHERE id = $6`,
      [ownerId, driverId, vehicleId, newStatus, nowIso(), req.params.id]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:updated');
    res.json({ booking: updated });
  } catch (err) {
    console.error('[BOOKING ACCEPT]', err);
    res.status(500).json({ error: 'Failed to accept booking' });
  }
});

// POST /api/v1/bookings/:id/bids — Fleet owner places a competitive bid
router.post('/:id/bids', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      bidAmount: z.number().positive(),
      vehicleId: z.string().optional(),
      note: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid bid amount is required.' });
      return;
    }

    const db = await getDb();
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking || !['pending', 'bidding'].includes(String(booking.status))) {
      res.status(400).json({ error: 'This load is no longer open for bidding.' });
      return;
    }

    const bidId = `bid-${crypto.randomUUID().slice(0, 8)}`;
    await db.execute(
      `INSERT INTO bids (id, booking_id, owner_id, vehicle_id, bid_amount, note, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7)`,
      [bidId, req.params.id, req.user!.id, parsed.data.vehicleId || null, parsed.data.bidAmount, parsed.data.note || null, nowIso()]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:bid_placed');
    res.status(201).json({ booking: updated });
  } catch (err) {
    console.error('[PLACE BID]', err);
    res.status(500).json({ error: 'Failed to place bid' });
  }
});

// POST /api/v1/bookings/:id/bids/:bidId/accept — Customer or Admin accepts a bid
router.post('/:id/bids/:bidId/accept', requireAuth, requireRole('customer', 'admin'), async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const settings = await getAllSettings();
    const bid = await db.get<Record<string, unknown>>('SELECT * FROM bids WHERE id = $1 AND booking_id = $2', [req.params.bidId, req.params.id]);
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);

    if (!bid || !booking) {
      res.status(404).json({ error: 'Bid or booking not found' });
      return;
    }

    const subtotal = Number(bid.bid_amount);
    const gstRate = Number(booking.gst_rate || 0);
    const gstAmount = Math.round(subtotal * (gstRate / 100) * 100) / 100;
    const totalFare = booking.gst_mode === 'forward_18' ? subtotal + gstAmount : subtotal;
    const commissionPct = Number(booking.commission_pct || settings.global_commission_pct || 10);
    const commissionAmount = Math.round((subtotal * commissionPct) / 100 * 100) / 100;
    const tdsAmount = Math.round(((subtotal - commissionAmount) * Number(settings.tds_pct || 1)) / 100 * 100) / 100;
    const ownerPayout = Math.round((subtotal - commissionAmount - tdsAmount) * 100) / 100;

    let driverId: string | null = null;
    if (bid.vehicle_id) {
      const veh = await db.get<{ assigned_driver_id: string | null }>('SELECT assigned_driver_id FROM vehicles WHERE id = $1', [String(bid.vehicle_id)]);
      driverId = veh?.assigned_driver_id || null;
    }

    await db.execute(`UPDATE bids SET status = 'rejected' WHERE booking_id = $1`, [req.params.id]);
    await db.execute(`UPDATE bids SET status = 'accepted' WHERE id = $1`, [req.params.bidId]);
    await db.execute(
      `UPDATE bookings SET owner_id = $1, vehicle_id = $2, driver_id = $3,
        subtotal = $4, gst_amount = $5, total_fare = $6, commission_amount = $7, tds_amount = $8, owner_payout = $9,
        status = $10, updated_at = $11
       WHERE id = $12`,
      [
        bid.owner_id, bid.vehicle_id || null, driverId,
        subtotal, gstAmount, totalFare, commissionAmount, tdsAmount, ownerPayout,
        driverId ? 'assigned' : 'accepted', nowIso(), req.params.id,
      ]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:updated');
    res.json({ booking: updated });
  } catch (err) {
    console.error('[ACCEPT BID]', err);
    res.status(500).json({ error: 'Failed to accept bid' });
  }
});

// POST /api/v1/bookings/:id/assign — Owner or Admin assigns truck + driver
router.post('/:id/assign', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const { vehicleId, driverId, ownerId } = req.body || {};
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }

    await db.execute(
      `UPDATE bookings SET owner_id = COALESCE($1, owner_id), vehicle_id = COALESCE($2, vehicle_id),
        driver_id = COALESCE($3, driver_id), status = 'assigned', updated_at = $4
       WHERE id = $5`,
      [ownerId || (req.user!.role === 'owner' ? req.user!.id : null), vehicleId || null, driverId || null, nowIso(), req.params.id]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:updated');
    await logAudit(req.user!.id, req.user!.name, 'BOOKING_ASSIGNED', 'booking', String(req.params.id), `Driver: ${driverId}, Vehicle: ${vehicleId}`);
    res.json({ booking: updated });
  } catch (err) {
    console.error('[BOOKING ASSIGN]', err);
    res.status(500).json({ error: 'Failed to assign truck & driver' });
  }
});

// POST /api/v1/bookings/:id/status — Driver/Owner/Admin step progression + OTP + Waiting Timer + POD
router.post('/:id/status', requireAuth, requireRole('driver', 'owner', 'admin'), async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const { status, otp, podReceiverName, podReceiverPhone, podNotes, podImageData, progressPct } = req.body || {};
    const validStatuses = [
      'heading_to_pickup', 'arrived_pickup', 'loading', 'in_transit', 'arrived_drop', 'delivered', 'cancelled',
    ];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid trip status.' });
      return;
    }

    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }

    // OTP check when driver starts trip
    if (status === 'in_transit' && req.user!.role === 'driver') {
      if (!otp || String(otp).trim() !== String(booking.start_otp)) {
        res.status(400).json({ error: `Invalid Pickup OTP. Ask customer for OTP (${booking.start_otp} in demo).` });
        return;
      }
    }

    const ts = nowIso();
    const pLat = Number(booking.pickup_lat || 19.076);
    const pLng = Number(booking.pickup_lng || 72.8777);
    const dLat = Number(booking.drop_lat || 18.5204);
    const dLng = Number(booking.drop_lng || 73.8567);

    let prog = Number(progressPct ?? booking.progress_pct ?? 0);
    let waitingCharge = Number(booking.waiting_charge || 0);
    let arrivedPickupAt = booking.arrived_pickup_at as string | null;
    let tripStartedAt = booking.trip_started_at as string | null;
    let arrivedDropAt = booking.arrived_drop_at as string | null;
    let deliveredAt = booking.delivered_at as string | null;
    let invoiceNumber = booking.invoice_number as string | null;
    let paymentStatus = String(booking.payment_status);

    if (status === 'heading_to_pickup') prog = 8;
    if (status === 'arrived_pickup') {
      arrivedPickupAt = ts;
      prog = 15;
    }
    if (status === 'loading') prog = 20;
    if (status === 'in_transit') {
      tripStartedAt = ts;
      prog = Math.max(prog, 35);
      // Auto-calculate waiting / detention charges if waited beyond free mins
      if (arrivedPickupAt) {
        const vt = await db.get<{ free_loading_mins: number; waiting_charge_per_hr: number }>(
          'SELECT free_loading_mins, waiting_charge_per_hr FROM vehicle_types WHERE id = $1',
          [String(booking.vehicle_type_id)]
        );
        const minsWaited = Math.floor((Date.now() - new Date(arrivedPickupAt).getTime()) / 60000);
        const extraMins = Math.max(0, minsWaited - Number(vt?.free_loading_mins ?? 60));
        if (extraMins > 0) {
          waitingCharge = Math.round((extraMins / 60) * Number(vt?.waiting_charge_per_hr ?? 250));
        }
      }
    }
    if (status === 'arrived_drop') {
      arrivedDropAt = ts;
      prog = 92;
    }
    if (status === 'delivered') {
      deliveredAt = ts;
      prog = 100;
      paymentStatus = 'paid';
      if (!invoiceNumber) {
        invoiceNumber = `INV/TB/26-27/${String(booking.booking_code).slice(-4)}`;
      }
      // Credit Fleet Owner Wallet on delivery settlement
      if (booking.owner_id && booking.status !== 'delivered') {
        const payout = Number(booking.owner_payout || 0);
        await db.execute('UPDATE users SET wallet_balance = wallet_balance + $1, total_trips = total_trips + 1 WHERE id = $2', [payout, String(booking.owner_id)]);
        await db.execute(
          `INSERT INTO transactions (id, user_id, booking_id, type, amount, description, reference_no, status, created_at)
           VALUES ($1,$2,$3,'credit',$4,$5,$6,'completed',$7)`,
          [`tx-${crypto.randomUUID().slice(0, 8)}`, String(booking.owner_id), String(booking.id), payout, `Trip settlement ${booking.booking_code}`, `SET-${booking.booking_code}`, ts]
        );
      }
      if (booking.driver_id && booking.status !== 'delivered') {
        await db.execute('UPDATE users SET total_trips = total_trips + 1 WHERE id = $1', [String(booking.driver_id)]);
      }
    }

    const ratio = prog / 100;
    const curLat = pLat + (dLat - pLat) * ratio;
    const curLng = pLng + (dLng - pLng) * ratio;

    await db.execute(
      `UPDATE bookings SET
        status = $1, progress_pct = $2, current_lat = $3, current_lng = $4, waiting_charge = $5,
        arrived_pickup_at = $6, trip_started_at = $7, arrived_drop_at = $8, delivered_at = $9,
        invoice_number = $10, payment_status = $11,
        pod_receiver_name = COALESCE($12, pod_receiver_name),
        pod_receiver_phone = COALESCE($13, pod_receiver_phone),
        pod_notes = COALESCE($14, pod_notes),
        pod_image_data = COALESCE($15, pod_image_data),
        updated_at = $16
       WHERE id = $17`,
      [
        status, prog, curLat, curLng, waitingCharge,
        arrivedPickupAt, tripStartedAt, arrivedDropAt, deliveredAt,
        invoiceNumber, paymentStatus,
        podReceiverName || null, podReceiverPhone || null, podNotes || null, podImageData || null,
        ts, req.params.id,
      ]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:updated');
    res.json({ booking: updated });
  } catch (err) {
    console.error('[BOOKING STATUS]', err);
    res.status(500).json({ error: 'Failed to update trip status' });
  }
});

// POST /api/v1/bookings/:id/location — live GPS ping / progress simulation
router.post('/:id/location', requireAuth, async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    const progress = Math.min(98, Math.max(0, Number(req.body?.progressPct ?? Number(booking.progress_pct || 0) + 12)));
    const pLat = Number(booking.pickup_lat || 19.076);
    const pLng = Number(booking.pickup_lng || 72.8777);
    const dLat = Number(booking.drop_lat || 18.5204);
    const dLng = Number(booking.drop_lng || 73.8567);
    const ratio = progress / 100;
    const lat = req.body?.lat ? Number(req.body.lat) : pLat + (dLat - pLat) * ratio;
    const lng = req.body?.lng ? Number(req.body.lng) : pLng + (dLng - pLng) * ratio;

    await db.execute(
      'UPDATE bookings SET current_lat = $1, current_lng = $2, progress_pct = $3, updated_at = $4 WHERE id = $5',
      [lat, lng, progress, nowIso(), req.params.id]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:location');
    res.json({ booking: updated });
  } catch (err) {
    console.error('[LOCATION UPDATE]', err);
    res.status(500).json({ error: 'Failed to update GPS location' });
  }
});

// POST /api/v1/bookings/:id/cancel
router.post('/:id/cancel', requireAuth, async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const booking = await db.get<Record<string, unknown>>('SELECT * FROM bookings WHERE id = $1', [req.params.id]);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (booking.status === 'delivered') {
      res.status(400).json({ error: 'Delivered trips cannot be cancelled.' });
      return;
    }

    const reason = String(req.body?.reason || 'Cancelled by user');
    const ts = nowIso();
    await db.execute(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = $1, cancel_reason = $2, updated_at = $3 WHERE id = $4`,
      [ts, reason, ts, req.params.id]
    );

    const updated = await getEnrichedBooking(String(req.params.id));
    if (updated) broadcastBookingUpdate(updated, 'booking:updated');
    await logAudit(req.user!.id, req.user!.name, 'BOOKING_CANCELLED', 'booking', String(req.params.id), reason);
    res.json({ booking: updated });
  } catch (err) {
    console.error('[BOOKING CANCEL]', err);
    res.status(500).json({ error: 'Failed to cancel booking' });
  }
});

// POST /api/v1/bookings/:id/rate
router.post('/:id/rate', requireAuth, requireRole('customer', 'admin'), async (req: Request, res: Response) => {
  const rating = Math.min(5, Math.max(1, Number(req.body?.rating || 5)));
  const comment = String(req.body?.comment || '');
  const db = await getDb();
  await db.execute('UPDATE bookings SET rating = $1, rating_comment = $2, updated_at = $3 WHERE id = $4', [
    rating, comment, nowIso(), req.params.id,
  ]);
  const updated = await getEnrichedBooking(String(req.params.id));
  res.json({ booking: updated });
});

export default router;
