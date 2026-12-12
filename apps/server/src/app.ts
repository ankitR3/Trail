import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import authRouter from './routes/routers/auth';
import v1 from './routes/routes';

// Env vars come from the root .env, loaded by `bun --env-file` in package.json scripts

const app = express();

// Middleware
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Auth routes live at /auth (not /api/auth) because GitHub OAuth callback is configured to /auth/github/callback
app.use('/auth', authRouter);

// All other API routes
app.use('/api', v1);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

export default app;
