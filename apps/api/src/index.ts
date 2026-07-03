import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, isGeminiConfigured } from './config.js';
import { pool } from './db/pool.js';
import { ensureQdrantCollection } from './services/vector.js';
import repositoryRoutes from './routes/repositories.js';
import aiRoutes from './routes/ai.js';
import authRoutes from './routes/auth.js';
import { optionalAuth } from './middleware/auth.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: [env.appUrl, 'http://localhost:5173', 'http://localhost:3000'], credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(optionalAuth);

app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
}));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      gemini: isGeminiConfigured(),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ status: 'degraded', error: 'Database unavailable' });
  }
});

app.use('/api/repositories', repositoryRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/auth', authRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function bootstrap() {
  try {
    await pool.query('SELECT 1');
    console.log('PostgreSQL connected');
  } catch (error) {
    console.warn('PostgreSQL not available yet. Start with: npm run docker:up');
  }

  try {
    await ensureQdrantCollection();
    console.log('Qdrant collection ready');
  } catch (error) {
    console.warn('Qdrant not available yet. Start with: npm run docker:up');
  }

  app.listen(env.port, () => {
    console.log(`CodeAtlas API running on http://localhost:${env.port}`);
    console.log(`Gemini AI: ${isGeminiConfigured() ? 'configured' : 'NOT configured (add GEMINI_API_KEY)'}`);
  });
}

bootstrap();
