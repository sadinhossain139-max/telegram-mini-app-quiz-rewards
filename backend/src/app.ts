import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { env } from './config/env';
import authRoutes from './routes/auth';
import userRoutes from './routes/user';
import quizRoutes from './routes/quiz';
import spinRoutes from './routes/spin';
import adsRoutes from './routes/ads';
import friendsRoutes from './routes/friends';
import leaderboardRoutes from './routes/leaderboard';
import walletRoutes from './routes/wallet';
import adminRoutes from './routes/admin';

export const app = express();

const rawCorsOrigin = process.env.CORS_ORIGIN?.trim();
const corsOriginOption: boolean | string[] =
  !rawCorsOrigin || rawCorsOrigin === '*'
    ? true
    : rawCorsOrigin
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);

app.use(
  cors({
    origin: corsOriginOption,
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    env: env.nodeEnv,
    devMockUser: env.devMockUser,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api/spin', spinRoutes);
app.use('/api/ads', adsRoutes);
app.use('/api/friends', friendsRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

// Global error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  res.status(500).json({
    error: 'Internal Server Error',
    message: env.isProduction ? 'Something went wrong' : err.message,
  });
});
