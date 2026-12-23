import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  jwtSecret: process.env.JWT_SECRET || 'truckbharat_dev_jwt_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  dbClient: (process.env.DB_CLIENT || (process.env.DATABASE_URL?.startsWith('postgres') ? 'pg' : 'sqlite')) as
    | 'pg'
    | 'sqlite',
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath: path.resolve(process.cwd(), process.env.SQLITE_PATH || './data/truckbharat.sqlite'),
  demoOtpEnabled: process.env.DEMO_OTP_ENABLED !== 'false',
  demoOtpCode: process.env.DEMO_OTP_CODE || '123456',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  smsProvider: process.env.SMS_PROVIDER || 'demo',
  uploadsDir: path.resolve(process.cwd(), './uploads'),
};
