import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb, nowIso } from '../db';
import { env } from '../config/env';
import { requireAuth, signToken, UserRole } from '../middleware/auth';
import { getAllSettings, logAudit } from '../services/settings';

const router = Router();

const sanitizeUser = (u: Record<string, unknown>) => {
  const { password_hash, ...safe } = u;
  void password_hash;
  return safe;
};

// POST /api/v1/auth/register
router.post('/register', async (req: Request, res: Response) => {
  try {
    const settings = await getAllSettings();
    if (!settings.enable_self_registration) {
      res.status(403).json({ error: 'Self-registration is currently disabled by admin.' });
      return;
    }

    const schema = z.object({
      name: z.string().min(2).max(120),
      phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
      email: z.string().email().optional().or(z.literal('')),
      password: z.string().min(6),
      role: z.enum(['customer', 'owner', 'driver']),
      company_name: z.string().optional(),
      gstin: z.string().optional(),
      city: z.string().optional(),
      dl_number: z.string().optional(),
      language: z.enum(['en', 'hi']).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
      return;
    }

    const data = parsed.data;
    const db = await getDb();
    const existing = await db.get('SELECT id FROM users WHERE phone = $1', [data.phone]);
    if (existing) {
      res.status(409).json({ error: 'Mobile number is already registered. Please log in.' });
      return;
    }

    const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const ts = nowIso();
    const passwordHash = await bcrypt.hash(data.password, 10);

    await db.execute(
      `INSERT INTO users (
        id, name, phone, email, password_hash, role, company_name, gstin, city,
        language, dl_number, kyc_status, is_active, is_online, wallet_balance, rating, total_trips, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1,0,0,5.0,0,$13,$14)`,
      [
        id, data.name.trim(), data.phone, data.email || null, passwordHash, data.role,
        data.company_name || null, data.gstin || null, data.city || null,
        data.language || settings.default_language || 'en', data.dl_number || null,
        data.role === 'customer' ? 'verified' : 'pending', ts, ts,
      ]
    );

    const user = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [id]);
    const token = signToken({ id, role: data.role, name: data.name.trim(), phone: data.phone });
    await logAudit(id, data.name, 'USER_REGISTER', 'user', id, `Registered as ${data.role}`);

    res.status(201).json({ token, user: sanitizeUser(user!) });
  } catch (err) {
    console.error('[AUTH REGISTER]', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/v1/auth/login (phone or email + password)
router.post('/login', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      identifier: z.string().min(3),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Phone/Email and password are required.' });
      return;
    }

    const db = await getDb();
    const idVal = parsed.data.identifier.trim();
    const user = await db.get<Record<string, unknown>>(
      'SELECT * FROM users WHERE phone = $1 OR LOWER(email) = LOWER($2)',
      [idVal, idVal]
    );

    if (!user) {
      res.status(401).json({ error: 'Account not found. Check your mobile number or email.' });
      return;
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'This account has been suspended by admin.' });
      return;
    }

    const valid = await bcrypt.compare(parsed.data.password, String(user.password_hash));
    if (!valid) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const token = signToken({
      id: String(user.id),
      role: user.role as UserRole,
      name: String(user.name),
      phone: String(user.phone),
    });
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('[AUTH LOGIN]', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/v1/auth/otp/request
router.post('/otp/request', async (req: Request, res: Response) => {
  const schema = z.object({
    phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid phone number' });
    return;
  }

  res.json({
    sent: true,
    phone: parsed.data.phone,
    demo_mode: env.demoOtpEnabled,
    demo_otp: env.demoOtpEnabled ? env.demoOtpCode : undefined,
    message: env.demoOtpEnabled
      ? `OTP sent (Demo Mode: use ${env.demoOtpCode})`
      : 'OTP sent via SMS gateway.',
  });
});

// POST /api/v1/auth/otp/verify
router.post('/otp/verify', async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      phone: z.string().regex(/^[6-9]\d{9}$/),
      otp: z.string().min(4).max(8),
      role: z.enum(['customer', 'owner', 'driver', 'admin']).optional(),
      name: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid phone and OTP required.' });
      return;
    }

    if (!env.demoOtpEnabled || parsed.data.otp !== env.demoOtpCode) {
      res.status(401).json({ error: 'Invalid OTP. In demo mode, enter 123456.' });
      return;
    }

    const db = await getDb();
    let user = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE phone = $1', [parsed.data.phone]);

    if (!user) {
      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const ts = nowIso();
      const role = parsed.data.role && parsed.data.role !== 'admin' ? parsed.data.role : 'customer';
      const name = parsed.data.name?.trim() || `User ${parsed.data.phone.slice(-4)}`;
      const hash = await bcrypt.hash(crypto.randomUUID(), 8);
      await db.execute(
        `INSERT INTO users (id, name, phone, password_hash, role, kyc_status, is_active, is_online, wallet_balance, language, rating, total_trips, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,1,0,0,'en',5.0,0,$7,$8)`,
        [id, name, parsed.data.phone, hash, role, role === 'customer' ? 'verified' : 'pending', ts, ts]
      );
      user = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [id]);
    }

    if (!user!.is_active) {
      res.status(403).json({ error: 'Account suspended.' });
      return;
    }

    const token = signToken({
      id: String(user!.id),
      role: user!.role as UserRole,
      name: String(user!.name),
      phone: String(user!.phone),
    });
    res.json({ token, user: sanitizeUser(user!) });
  } catch (err) {
    console.error('[AUTH OTP VERIFY]', err);
    res.status(500).json({ error: 'OTP verification failed' });
  }
});

// POST /api/v1/auth/demo (one-click role switch for client presentation)
router.post('/demo', async (req: Request, res: Response) => {
  try {
    if (!env.demoOtpEnabled) {
      res.status(403).json({ error: 'Demo login is disabled in production.' });
      return;
    }
    const role = String(req.body?.role || 'customer');
    const idMap: Record<string, string> = {
      admin: 'usr-admin-1',
      customer: 'usr-cust-1',
      owner: 'usr-owner-1',
      driver: 'usr-driver-1',
    };
    const userId = idMap[role];
    if (!userId) {
      res.status(400).json({ error: 'Invalid demo role.' });
      return;
    }

    const db = await getDb();
    const user = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [userId]);
    if (!user) {
      res.status(404).json({ error: 'Demo account not found. Please run seed.' });
      return;
    }

    const token = signToken({
      id: String(user.id),
      role: user.role as UserRole,
      name: String(user.name),
      phone: String(user.phone),
    });
    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('[AUTH DEMO]', err);
    res.status(500).json({ error: 'Demo login failed' });
  }
});

// GET /api/v1/auth/me
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const db = await getDb();
  const user = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [req.user!.id]);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

// PATCH /api/v1/auth/profile
router.patch('/profile', requireAuth, async (req: Request, res: Response) => {
  try {
    const db = await getDb();
    const fields = req.body || {};
    const updates: string[] = [];
    const params: (string | number | boolean | null)[] = [];
    let idx = 1;

    const allowed = [
      'name', 'email', 'company_name', 'gstin', 'pan', 'city', 'address',
      'language', 'is_online', 'bank_account_name', 'bank_account_no', 'bank_ifsc',
      'dl_number', 'dl_expiry', 'aadhaar_last4', 'current_lat', 'current_lng',
    ];

    for (const key of allowed) {
      if (fields[key] !== undefined) {
        updates.push(`${key} = $${idx++}`);
        params.push(fields[key]);
      }
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'No valid profile fields provided.' });
      return;
    }

    updates.push(`updated_at = $${idx++}`);
    params.push(nowIso());
    params.push(req.user!.id);

    await db.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = $${idx}`, params);
    const updated = await db.get<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [req.user!.id]);
    res.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('[PROFILE UPDATE]', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
