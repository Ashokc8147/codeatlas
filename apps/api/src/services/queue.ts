import { Queue } from 'bullmq';
import type { IndexJobData } from '@codeatlas/shared';
import { env } from '../config.js';

const redisConnection = {
  url: env.redisUrl,
  maxRetriesPerRequest: null as null,
};

export const indexQueue = new Queue<IndexJobData>('repository-indexing', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
});

export async function enqueueIndexJob(data: IndexJobData) {
  return indexQueue.add('index-repository', data, {
    jobId: `index-${data.repositoryId}` as never,
  });
}

export async function getIndexJobStatus(repositoryId: string) {
  const job = await indexQueue.getJob(`index-${repositoryId}`);
  if (!job) return null;
  const state = await job.getState();
  return { id: job.id, state, progress: job.progress, failedReason: job.failedReason };
}
