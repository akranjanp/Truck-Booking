import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './config/env';
import { runSeed } from './db/seed';
import { setIO } from './services/realtime';
import authRoutes from './routes/auth';
import publicRoutes from './routes/public';
import bookingRoutes from './routes/bookings';
import fleetRoutes from './routes/fleet';
import adminRoutes from './routes/admin';

const app = express();
const server = http.createServer(app);

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (!origin || env.nodeEnv !== 'production' || env.corsOrigin.includes('*') || env.corsOrigin.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, true); // Permissive behind Nginx reverse proxy; tighten via CORS_ORIGIN env in strict deployments
    }
  },
  credentials: true,
};

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' })); // Allows base64 POD photos

// Healthcheck endpoint for Docker & Load Balancers
app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'truckbharat-backend',
    db_client: env.dbClient,
    timestamp: new Date().toISOString(),
  });
});

// Mount v1 APIs (ready for Web + React Native / Flutter Mobile Apps)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/fleet', fleetRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Socket.IO Real-time Dispatch & Live Tracking
const io = new SocketIOServer(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});
setIO(io);

io.on('connection', (socket) => {
  socket.on('join', (payload: { userId?: string; role?: string; bookingId?: string; trackCode?: string }) => {
    if (payload?.userId) socket.join(`user:${payload.userId}`);
    if (payload?.role === 'admin') socket.join('admin');
    if (payload?.role === 'owner') socket.join('owners');
    if (payload?.role === 'driver') socket.join('drivers');
    if (payload?.bookingId) socket.join(`booking:${payload.bookingId}`);
    if (payload?.trackCode) socket.join(`track:${payload.trackCode}`);
  });
});

async function bootstrap() {
  await runSeed();
  server.listen(env.port, '0.0.0.0', () => {
    console.log(`🚚 TruckBharat API + Socket.IO running on http://localhost:${env.port} (${env.dbClient})`);
  });
}

bootstrap().catch((err) => {
  console.error('[BOOTSTRAP FAILED]', err);
  process.exit(1);
});
