import { Worker, Job } from 'bullmq';
import { join } from 'path';
import { mkdir } from 'fs/promises';
import { tmpdir } from 'os';
import type { IndexJobData } from '@codeatlas/shared';
import { detectLanguage } from '@codeatlas/shared';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { QdrantClient } from '@qdrant/js-client-rest';
import pg from 'pg';
import { env, isGeminiConfigured } from './config.js';
import { cloneRepository, walkRepository, cleanupRepo, hashContent } from './clone.js';
import { chunkFile, chunkLargeFile } from './chunker.js';
import { computeAnalytics } from './analytics.js';

const redisConnection = {
  url: env.redisUrl,
  maxRetriesPerRequest: null as null,
};

const pool = new pg.Pool({ connectionString: env.databaseUrl });

async function updateStatus(
  repositoryId: string,
  status: string,
  extra?: Record<string, unknown>,
) {
  const sets = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
  const params: unknown[] = [repositoryId, status];
  let idx = 3;

  for (const [key, value] of Object.entries(extra ?? {})) {
    sets.push(`${key} = $${idx++}`);
    params.push(value);
  }

  await pool.query(`UPDATE repositories SET ${sets.join(', ')} WHERE id = $1`, params);
}

async function deleteExistingData(repositoryId: string) {
  await pool.query(`DELETE FROM code_edges WHERE repository_id = $1`, [repositoryId]);
  await pool.query(`DELETE FROM code_nodes WHERE repository_id = $1`, [repositoryId]);
  await pool.query(`DELETE FROM files WHERE repository_id = $1`, [repositoryId]);
  await pool.query(`DELETE FROM repo_analytics WHERE repository_id = $1`, [repositoryId]);

  try {
    const client = new QdrantClient({ url: env.qdrantUrl });
    await client.delete(env.qdrantCollection, {
      filter: { must: [{ key: 'repository_id', match: { value: repositoryId } }] },
    });
  } catch {
    // collection may not exist yet
  }
}

async function embedAndStore(
  chunks: Array<{
    vectorId: string;
    repositoryId: string;
    filePath: string;
    nodeType: string;
    nodeName: string;
    content: string;
    startLine: number;
    endLine: number;
  }>,
  embedder: GoogleGenerativeAIEmbeddings,
) {
  const client = new QdrantClient({ url: env.qdrantUrl });
  const batchSize = 20;

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);
    const texts = batch.map((c) =>
      `File: ${c.filePath}\nType: ${c.nodeType}\nName: ${c.nodeName}\n\n${c.content}`,
    );
    const vectors = await embedder.embedDocuments(texts);

    await client.upsert(env.qdrantCollection, {
      wait: true,
      points: batch.map((chunk, idx) => ({
        id: chunk.vectorId,
        vector: vectors[idx],
        payload: {
          repository_id: chunk.repositoryId,
          file_path: chunk.filePath,
          node_type: chunk.nodeType,
          node_name: chunk.nodeName,
          content: chunk.content.slice(0, 8000),
          start_line: chunk.startLine,
          end_line: chunk.endLine,
        },
      })),
    });

    await jobProgress(i + batch.length, chunks.length);
  }
}

let progressCallback: ((done: number, total: number) => Promise<void>) | null = null;

async function jobProgress(done: number, total: number) {
  if (progressCallback) await progressCallback(done, total);
}

async function processIndexJob(job: Job<IndexJobData>): Promise<void> {
  const { repositoryId, githubUrl, branch, accessToken } = job.data;
  const repoDir = join(tmpdir(), 'codeatlas-repos', repositoryId);

  progressCallback = async (done, total) => {
    await job.updateProgress(Math.round((done / total) * 100));
  };

  console.log(`[Worker] Indexing ${githubUrl} (${repositoryId})`);

  await updateStatus(repositoryId, 'indexing');
  await deleteExistingData(repositoryId);

  try {
    await mkdir(repoDir, { recursive: true });
    const { commitHash } = await cloneRepository(githubUrl, repoDir, branch, accessToken);
    const files = await walkRepository(repoDir);

    if (files.length === 0) {
      throw new Error('No indexable files found in repository');
    }

    const allChunks: Array<{
      vectorId: string;
      repositoryId: string;
      filePath: string;
      nodeType: string;
      nodeName: string;
      content: string;
      startLine: number;
      endLine: number;
      fileId?: string;
    }> = [];

    const nodeIdMap = new Map<string, string>();

    for (const file of files) {
      const fileRow = await pool.query(
        `INSERT INTO files (repository_id, file_path, language, line_count, size_bytes, commit_hash)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (repository_id, file_path) DO UPDATE SET
           line_count = EXCLUDED.line_count, size_bytes = EXCLUDED.size_bytes
         RETURNING id`,
        [repositoryId, file.path, detectLanguage(file.path), file.lines, file.sizeBytes, commitHash],
      );
      const fileId = fileRow.rows[0].id as string;

      const { chunks, edges } = file.lines > 500
        ? { chunks: chunkLargeFile(file.content, file.path, repositoryId), edges: [] }
        : chunkFile(file.content, file.path, repositoryId);

      for (const chunk of chunks) {
        allChunks.push({ ...chunk, fileId });

        await pool.query(
          `INSERT INTO code_nodes
            (file_id, repository_id, node_type, name, start_line, end_line, content_hash, vector_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            fileId,
            repositoryId,
            chunk.nodeType,
            chunk.nodeName,
            chunk.startLine,
            chunk.endLine,
            hashContent(chunk.content),
            chunk.vectorId,
          ],
        );

        nodeIdMap.set(`${file.path}:${chunk.nodeName}`, chunk.vectorId);
      }

      for (const edge of edges) {
        const sourceId = nodeIdMap.get(`${edge.sourceFile}:${edge.sourceName}`);
        const targetId = nodeIdMap.get(`${edge.targetFile ?? edge.targetName}:${edge.targetName}`);
        if (sourceId && targetId) {
          const sourceNode = await pool.query(
            `SELECT id FROM code_nodes WHERE vector_id = $1`,
            [sourceId],
          );
          const targetNode = await pool.query(
            `SELECT id FROM code_nodes WHERE vector_id = $1`,
            [targetId],
          );
          if (sourceNode.rows[0] && targetNode.rows[0]) {
            await pool.query(
              `INSERT INTO code_edges (repository_id, source_node_id, target_node_id, edge_type)
               VALUES ($1, $2, $3, $4)`,
              [repositoryId, sourceNode.rows[0].id, targetNode.rows[0].id, edge.edgeType],
            );
          }
        }
      }
    }

    if (isGeminiConfigured() && allChunks.length > 0) {
      const embedder = new GoogleGenerativeAIEmbeddings({
        apiKey: env.geminiApiKey,
        modelName: 'text-embedding-004',
      });
      await embedAndStore(allChunks, embedder);
    } else if (!isGeminiConfigured()) {
      console.warn('[Worker] GEMINI_API_KEY not set — skipping embeddings. Chat search will be limited.');
    }

    const analytics = computeAnalytics(repoDir, files);
    await pool.query(
      `INSERT INTO repo_analytics
        (repository_id, language_distribution, dependency_count, dependencies,
         security_issues, security_score, documentation_score, complexity_score,
         largest_files, hotspots, folder_tree, git_stats)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (repository_id) DO UPDATE SET
         language_distribution = EXCLUDED.language_distribution,
         dependency_count = EXCLUDED.dependency_count,
         dependencies = EXCLUDED.dependencies,
         security_issues = EXCLUDED.security_issues,
         security_score = EXCLUDED.security_score,
         documentation_score = EXCLUDED.documentation_score,
         complexity_score = EXCLUDED.complexity_score,
         largest_files = EXCLUDED.largest_files,
         hotspots = EXCLUDED.hotspots,
         folder_tree = EXCLUDED.folder_tree,
         git_stats = EXCLUDED.git_stats,
         updated_at = CURRENT_TIMESTAMP`,
      [
        repositoryId,
        JSON.stringify(analytics.languageDistribution),
        analytics.dependencyCount,
        JSON.stringify(analytics.dependencies),
        JSON.stringify(analytics.securityIssues),
        analytics.securityScore,
        analytics.documentationScore,
        analytics.complexityScore,
        JSON.stringify(analytics.largestFiles),
        JSON.stringify(analytics.hotspots),
        JSON.stringify(analytics.folderTree),
        JSON.stringify(analytics.gitStats),
      ],
    );

    const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
    await updateStatus(repositoryId, 'ready', {
      commit_hash: commitHash,
      file_count: files.length,
      line_count: totalLines,
      last_indexed_at: new Date().toISOString(),
      error_message: null,
    });

    console.log(`[Worker] Completed indexing ${githubUrl}: ${files.length} files, ${allChunks.length} chunks`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown indexing error';
    console.error(`[Worker] Failed indexing ${githubUrl}:`, message);
    await updateStatus(repositoryId, 'failed', { error_message: message });
    throw error;
  } finally {
    await cleanupRepo(repoDir);
    progressCallback = null;
  }
}

export function startWorker(): Worker<IndexJobData> {
  const worker = new Worker<IndexJobData>('repository-indexing', processIndexJob, {
    connection: redisConnection,
    concurrency: env.workerConcurrency,
  });

  worker.on('completed', (job) => {
    console.log(`[Worker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Worker] Job ${job?.id} failed:`, err.message);
  });

  console.log(`CodeAtlas Worker started (concurrency: ${env.workerConcurrency})`);
  return worker;
}
