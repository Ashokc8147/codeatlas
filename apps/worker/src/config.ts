import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://codeatlas:codeatlas@localhost:5432/codeatlas',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  qdrantUrl: process.env.QDRANT_URL ?? 'http://localhost:6333',
  qdrantCollection: process.env.QDRANT_COLLECTION ?? 'codeatlas_repositories',
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY ?? '2', 10),
  maxRepoSizeMb: parseInt(process.env.MAX_REPO_SIZE_MB ?? '500', 10),
};

export function isGeminiConfigured(): boolean {
  return Boolean(env.geminiApiKey && env.geminiApiKey !== 'your_gemini_api_key_here');
}
