import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb, nowIso } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { getAllSettings } from '../services/settings';

const router = Router();

// --- FLEET VEHICLES (Owner) ---
router.get('/vehicles', requireAuth, async (req: Request, res: Response) => {
  const db = await getDb();
  let sql = `
    SELECT v.*, vt.name as vehicle_type_name, vt.capacity_kg as default_capacity_kg,
           d.name as driver_name, d.phone as driver_phone,
           o.name as owner_name, o.company_name as owner_company
    FROM vehicles v
    LEFT JOIN vehicle_types vt ON vt.id = v.vehicle_type_id
    LEFT JOIN users d ON d.id = v.assigned_driver_id
    LEFT JOIN users o ON o.id = v.owner_id
  `;
  const params: string[] = [];
  if (req.user!.role === 'owner') {
    sql += ' WHERE v.owner_id = $1';
    params.push(req.user!.id);
  }
  sql += ' ORDER BY v.created_at DESC';
  const vehicles = await db.query(sql, params);
  res.json({ vehicles });
});

router.post('/vehicles', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      vehicle_type_id: z.string().min(1),
      reg_no: z.string().min(5),
      model_name: z.string().optional(),
      body_type: z.string().default('Open'),
      capacity_kg: z.number().positive(),
      rc_number: z.string().optional(),
      insurance_number: z.string().optional(),
      insurance_expiry: z.string().optional(),
      permit_type: z.string().optional(),
      permit_expiry: z.string().optional(),
      fitness_expiry: z.string().optional(),
      puc_expiry: z.string().optional(),
      assigned_driver_id: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid truck details' });
      return;
    }

    const d = parsed.data;
    const db = await getDb();
    const id = `veh-${crypto.randomUUID().slice(0, 8)}`;
    const ts = nowIso();
    const ownerId = req.user!.role === 'admin' && req.body.owner_id ? req.body.owner_id : req.user!.id;

    await db.execute(
      `INSERT INTO vehicles (
        id, owner_id, vehicle_type_id, reg_no, model_name, body_type, capacity_kg,
        rc_number, insurance_number, insurance_expiry, permit_type, permit_expiry,
        fitness_expiry, puc_expiry, kyc_status, is_available, assigned_driver_id, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'pending',1,$15,$16,$17)`,
      [
        id, ownerId, d.vehicle_type_id, d.reg_no.toUpperCase().trim(), d.model_name || null,
        d.body_type, d.capacity_kg, d.rc_number || null, d.insurance_number || null,
        d.insurance_expiry || null, d.permit_type || 'All India National Permit',
        d.permit_expiry || null, d.fitness_expiry || null, d.puc_expiry || null,
        d.assigned_driver_id || null, ts, ts,
      ]
    );
    const vehicle = await db.get('SELECT * FROM vehicles WHERE id = $1', [id]);
    res.status(201).json({ vehicle });
  } catch (err) {
    console.error('[ADD VEHICLE]', err);
    res.status(400).json({ error: 'Truck registration number may already exist.' });
  }
});

router.patch('/vehicles/:id', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
  const db = await getDb();
  const { is_available, assigned_driver_id, insurance_expiry, permit_expiry, fitness_expiry, puc_expiry } = req.body || {};
  await db.execute(
    `UPDATE vehicles SET
      is_available = COALESCE($1, is_available),
      assigned_driver_id = COALESCE($2, assigned_driver_id),
      insurance_expiry = COALESCE($3, insurance_expiry),
      permit_expiry = COALESCE($4, permit_expiry),
      fitness_expiry = COALESCE($5, fitness_expiry),
      puc_expiry = COALESCE($6, puc_expiry),
      updated_at = $7
     WHERE id = $8`,
    [
      is_available !== undefined ? (is_available ? 1 : 0) : null,
      assigned_driver_id ?? null, insurance_expiry ?? null, permit_expiry ?? null,
      fitness_expiry ?? null, puc_expiry ?? null, nowIso(), req.params.id,
    ]
  );
  const vehicle = await db.get('SELECT * FROM vehicles WHERE id = $1', [req.params.id]);
  res.json({ vehicle });
});

// --- DRIVERS (Owner manages drivers) ---
router.get('/drivers', requireAuth, async (req: Request, res: Response) => {
  const db = await getDb();
  let sql = `SELECT id, name, phone, email, city, language, kyc_status, is_active, is_online, dl_number, dl_expiry, aadhaar_last4, rating, total_trips, owner_id FROM users WHERE role = 'driver'`;
  const params: string[] = [];
  if (req.user!.role === 'owner') {
    sql += ' AND owner_id = $1';
    params.push(req.user!.id);
  }
  sql += ' ORDER BY name ASC';
  const drivers = await db.query(sql, params);
  res.json({ drivers });
});

router.post('/drivers', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().min(2),
      phone: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian phone required'),
      city: z.string().optional(),
      dl_number: z.string().min(5),
      dl_expiry: z.string().optional(),
      aadhaar_last4: z.string().max(4).optional(),
      language: z.enum(['en', 'hi']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid driver details' });
      return;
    }

    const db = await getDb();
    const existing = await db.get('SELECT id FROM users WHERE phone = $1', [parsed.data.phone]);
    if (existing) {
      res.status(409).json({ error: 'Driver phone number already exists.' });
      return;
    }
    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const hash = await bcrypt.hash('Demo@123', 10);
    const ts = nowIso();
    const ownerId = req.user!.role === 'owner' ? req.user!.id : (req.body.owner_id || null);

    await db.execute(
      `INSERT INTO users (id, name, phone, password_hash, role, city, language, kyc_status, is_active, is_online, owner_id, dl_number, dl_expiry, aadhaar_last4, rating, total_trips, wallet_balance, created_at, updated_at)
       VALUES ($1,$2,$3,$4,'driver',$5,$6,'pending',1,0,$7,$8,$9,$10,4.8,0,0,$11,$12)`,
      [
        id, parsed.data.name, parsed.data.phone, hash, parsed.data.city || null,
        parsed.data.language || 'hi', ownerId, parsed.data.dl_number.toUpperCase(),
        parsed.data.dl_expiry || null, parsed.data.aadhaar_last4 || null, ts, ts,
      ]
    );
    const driver = await db.get('SELECT id, name, phone, city, language, kyc_status, is_online, dl_number, dl_expiry, rating, total_trips FROM users WHERE id = $1', [id]);
    res.status(201).json({ driver });
  } catch (err) {
    console.error('[ADD DRIVER]', err);
    res.status(500).json({ error: 'Failed to add driver' });
  }
});

// --- WALLET, TRANSACTIONS & PAYOUTS ---
router.get('/wallet', requireAuth, async (req: Request, res: Response) => {
  const db = await getDb();
  const user = await db.get<{ wallet_balance: number; bank_account_name: string; bank_account_no: string; bank_ifsc: string }>(
    'SELECT wallet_balance, bank_account_name, bank_account_no, bank_ifsc FROM users WHERE id = $1',
    [req.user!.id]
  );
  const transactions = await db.query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [req.user!.id]);
  const payouts = req.user!.role === 'owner'
    ? await db.query('SELECT * FROM payout_requests WHERE owner_id = $1 ORDER BY created_at DESC', [req.user!.id])
    : [];
  res.json({ wallet: user, transactions, payouts });
});

router.post('/wallet/topup', requireAuth, async (req: Request, res: Response) => {
  const amount = Number(req.body?.amount || 0);
  if (amount <= 0 || amount > 500000) {
    res.status(400).json({ error: 'Enter a valid amount between ₹1 and ₹5,00,000.' });
    return;
  }
  const db = await getDb();
  await db.execute('UPDATE users SET wallet_balance = wallet_balance + $1 WHERE id = $2', [amount, req.user!.id]);
  await db.execute(
    `INSERT INTO transactions (id, user_id, type, amount, description, reference_no, status, created_at)
     VALUES ($1,$2,'wallet_topup',$3,'Wallet top-up via UPI (Demo)',$4,'completed',$5)`,
    [`tx-${crypto.randomUUID().slice(0, 8)}`, req.user!.id, amount, `TOP-${Date.now().toString().slice(-6)}`, nowIso()]
  );
  const user = await db.get<{ wallet_balance: number }>('SELECT wallet_balance FROM users WHERE id = $1', [req.user!.id]);
  res.json({ wallet_balance: user?.wallet_balance });
});

router.post('/payouts', requireAuth, requireRole('owner'), async (req: Request, res: Response) => {
  try {
    const settings = await getAllSettings();
    const amount = Number(req.body?.amount || 0);
    if (amount < Number(settings.min_payout_amount || 1000)) {
      res.status(400).json({ error: `Minimum payout amount is ₹${settings.min_payout_amount}.` });
      return;
    }

    const db = await getDb();
    const user = await db.get<{ wallet_balance: number; bank_account_name: string; bank_account_no: string; bank_ifsc: string }>(
      'SELECT wallet_balance, bank_account_name, bank_account_no, bank_ifsc FROM users WHERE id = $1',
      [req.user!.id]
    );
    if (!user || Number(user.wallet_balance) < amount) {
      res.status(400).json({ error: 'Insufficient wallet balance for this payout request.' });
      return;
    }

    const id = `pay-${crypto.randomUUID().slice(0, 8)}`;
    const ts = nowIso();
    await db.execute('UPDATE users SET wallet_balance = wallet_balance - $1 WHERE id = $2', [amount, req.user!.id]);
    await db.execute(
      `INSERT INTO payout_requests (id, owner_id, amount, bank_account_name, bank_account_no, bank_ifsc, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
      [
        id, req.user!.id, amount,
        req.body.bank_account_name || user.bank_account_name || req.user!.name,
        req.body.bank_account_no || user.bank_account_no || 'Not Set',
        req.body.bank_ifsc || user.bank_ifsc || 'Not Set',
        ts, ts,
      ]
    );
    await db.execute(
      `INSERT INTO transactions (id, user_id, type, amount, description, reference_no, status, created_at)
       VALUES ($1,$2,'payout',$3,'Withdrawal request submitted',$4,'pending',$5)`,
      [`tx-${crypto.randomUUID().slice(0, 8)}`, req.user!.id, amount, id.toUpperCase(), ts]
    );
    res.status(201).json({ payoutId: id });
  } catch (err) {
    console.error('[PAYOUT REQUEST]', err);
    res.status(500).json({ error: 'Failed to request payout' });
  }
});

// --- SUPPORT TICKETS ---
router.get('/tickets', requireAuth, async (req: Request, res: Response) => {
  const db = await getDb();
  let sql = `SELECT t.*, u.name as user_name, u.phone as user_phone, u.role as user_role, b.booking_code
             FROM support_tickets t
             LEFT JOIN users u ON u.id = t.user_id
             LEFT JOIN bookings b ON b.id = t.booking_id`;
  const params: string[] = [];
  if (req.user!.role !== 'admin') {
    sql += ' WHERE t.user_id = $1';
    params.push(req.user!.id);
  }
  sql += ' ORDER BY t.created_at DESC';
  const tickets = await db.query(sql, params);
  res.json({ tickets });
});

router.post('/tickets', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    booking_id: z.string().optional(),
    category: z.enum(['payment', 'delay', 'damage', 'kyc', 'general']).default('general'),
    subject: z.string().min(3),
    description: z.string().min(5),
    priority: z.enum(['low', 'medium', 'high']).default('medium'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ticket details' });
    return;
  }
  const db = await getDb();
  const id = `tkt-${crypto.randomUUID().slice(0, 8)}`;
  const code = `SUP-${1000 + Math.floor(Math.random() * 8999)}`;
  const ts = nowIso();
  await db.execute(
    `INSERT INTO support_tickets (id, ticket_code, user_id, booking_id, category, subject, description, priority, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'open',$9,$10)`,
    [id, code, req.user!.id, parsed.data.booking_id || null, parsed.data.category, parsed.data.subject, parsed.data.description, parsed.data.priority, ts, ts]
  );
  const ticket = await db.get('SELECT * FROM support_tickets WHERE id = $1', [id]);
  res.status(201).json({ ticket });
});

export default router;
