import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

function requireEnv(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '3001', 10),
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  apiUrl: process.env.API_URL ?? 'http://localhost:3001',
  databaseUrl: requireEnv('DATABASE_URL', 'postgresql://codeatlas:codeatlas@localhost:5432/codeatlas'),
  redisUrl: requireEnv('REDIS_URL', 'redis://localhost:6379'),
  qdrantUrl: requireEnv('QDRANT_URL', 'http://localhost:6333'),
  qdrantCollection: process.env.QDRANT_COLLECTION ?? 'codeatlas_repositories',
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  jwtSecret: requireEnv('JWT_SECRET', 'dev-secret-change-in-production'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  githubClientId: process.env.GITHUB_CLIENT_ID ?? '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? '',
  githubCallbackUrl: process.env.GITHUB_CALLBACK_URL ?? 'http://localhost:3001/api/auth/github/callback',
  workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY ?? '2', 10),
};

export function isGeminiConfigured(): boolean {
  return Boolean(env.geminiApiKey && env.geminiApiKey !== 'your_gemini_api_key_here');
}

export function isGithubOAuthConfigured(): boolean {
  return Boolean(env.githubClientId && env.githubClientSecret);
}
