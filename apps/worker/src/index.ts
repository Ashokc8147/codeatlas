import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './config.js';
import { startWorker } from './processor.js';

async function ensureQdrantCollection() {
  const client = new QdrantClient({ url: env.qdrantUrl });
  const collections = await client.getCollections();
  const exists = collections.collections.some((c) => c.name === env.qdrantCollection);

  if (!exists) {
    await client.createCollection(env.qdrantCollection, {
      vectors: { size: 768, distance: 'Cosine' },
    });
    await client.createPayloadIndex(env.qdrantCollection, {
      field_name: 'repository_id',
      field_schema: 'keyword',
    });
    console.log(`Created Qdrant collection: ${env.qdrantCollection}`);
  }
}

async function main() {
  await ensureQdrantCollection();
  startWorker();
}

main().catch((err) => {
  console.error('Worker failed to start:', err);
  process.exit(1);
});
