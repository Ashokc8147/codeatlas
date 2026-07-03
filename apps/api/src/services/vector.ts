import { QdrantClient } from '@qdrant/js-client-rest';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { env, isGeminiConfigured } from '../config.js';

let qdrantClient: QdrantClient | null = null;
let embeddings: GoogleGenerativeAIEmbeddings | null = null;

export function getQdrantClient(): QdrantClient {
  if (!qdrantClient) {
    qdrantClient = new QdrantClient({ url: env.qdrantUrl });
  }
  return qdrantClient;
}

export function getEmbeddings(): GoogleGenerativeAIEmbeddings {
  if (!embeddings) {
    if (!isGeminiConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    embeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: env.geminiApiKey,
      modelName: 'text-embedding-004',
    });
  }
  return embeddings;
}

export async function ensureQdrantCollection(): Promise<void> {
  const client = getQdrantClient();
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
    await client.createPayloadIndex(env.qdrantCollection, {
      field_name: 'file_path',
      field_schema: 'keyword',
    });
    console.log(`Created Qdrant collection: ${env.qdrantCollection}`);
  }
}

export async function deleteRepositoryVectors(repositoryId: string): Promise<void> {
  const client = getQdrantClient();
  await client.delete(env.qdrantCollection, {
    filter: {
      must: [{ key: 'repository_id', match: { value: repositoryId } }],
    },
  });
}

export interface RetrievedChunk {
  content: string;
  filePath: string;
  nodeName: string;
  nodeType: string;
  startLine: number;
  endLine: number;
  score: number;
}

export async function searchSimilarChunks(
  repositoryId: string,
  queryText: string,
  limit = 8,
): Promise<RetrievedChunk[]> {
  const embedder = getEmbeddings();
  const queryVector = await embedder.embedQuery(queryText);
  const client = getQdrantClient();

  const results = await client.search(env.qdrantCollection, {
    vector: queryVector,
    limit,
    filter: {
      must: [{ key: 'repository_id', match: { value: repositoryId } }],
    },
    with_payload: true,
  });

  return results.map((hit) => ({
    content: String(hit.payload?.content ?? ''),
    filePath: String(hit.payload?.file_path ?? ''),
    nodeName: String(hit.payload?.node_name ?? ''),
    nodeType: String(hit.payload?.node_type ?? ''),
    startLine: Number(hit.payload?.start_line ?? 0),
    endLine: Number(hit.payload?.end_line ?? 0),
    score: hit.score ?? 0,
  }));
}

export async function upsertVectors(
  points: Array<{
    id: string;
    vector: number[];
    payload: Record<string, unknown>;
  }>,
): Promise<void> {
  const client = getQdrantClient();
  await client.upsert(env.qdrantCollection, {
    wait: true,
    points: points.map((p) => ({
      id: p.id,
      vector: p.vector,
      payload: p.payload,
    })),
  });
}

export function formatContext(chunks: RetrievedChunk[]): string {
  return chunks
    .map(
      (c) =>
        `--- FILE: ${c.filePath} (${c.nodeName}, lines ${c.startLine}-${c.endLine}) ---\n${c.content}`,
    )
    .join('\n\n');
}
