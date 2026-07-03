import { Router } from 'express';
import { z } from 'zod';
import { parseGitHubUrl } from '@codeatlas/shared';
import {
  createRepository,
  deleteRepository,
  ensureDefaultWorkspace,
  getAnalytics,
  getGraphData,
  getRepository,
  listRepositories,
} from '../db/queries.js';
import { enqueueIndexJob, getIndexJobStatus } from '../services/queue.js';
import { deleteRepositoryVectors } from '../services/vector.js';

const router = Router();

const addRepoSchema = z.object({
  githubUrl: z.string().min(1),
  branch: z.string().optional(),
});

router.get('/', async (_req, res) => {
  try {
    const workspaceId = await ensureDefaultWorkspace();
    const repos = await listRepositories(workspaceId);
    res.json({ repositories: repos });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to list repositories' });
  }
});

router.post('/', async (req, res) => {
  try {
    const parsed = addRepoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const github = parseGitHubUrl(parsed.data.githubUrl);
    if (!github) {
      res.status(400).json({ error: 'Invalid GitHub URL. Use https://github.com/owner/repo' });
      return;
    }

    const workspaceId = await ensureDefaultWorkspace();
    const githubUrl = `https://github.com/${github.owner}/${github.repo}`;

    let metadata: { description?: string; stars?: number; language?: string; defaultBranch?: string } = {};
    try {
      const ghRes = await fetch(`https://api.github.com/repos/${github.owner}/${github.repo}`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CodeAtlas-AI' },
      });
      if (ghRes.ok) {
        const data = await ghRes.json() as {
          description?: string; stargazers_count?: number; language?: string; default_branch?: string;
        };
        metadata = {
          description: data.description ?? undefined,
          stars: data.stargazers_count ?? 0,
          language: data.language ?? undefined,
          defaultBranch: data.default_branch ?? 'main',
        };
      }
    } catch {
      // continue without metadata
    }

    const repo = await createRepository({
      workspaceId,
      name: github.repo,
      githubUrl,
      owner: github.owner,
      repoName: github.repo,
      defaultBranch: parsed.data.branch ?? metadata.defaultBranch ?? 'main',
      description: metadata.description,
      stars: metadata.stars,
      language: metadata.language,
    });

    await enqueueIndexJob({
      repositoryId: repo.id,
      githubUrl,
      branch: parsed.data.branch ?? metadata.defaultBranch ?? 'main',
    });

    res.status(201).json({ repository: repo });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to add repository' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const repo = await getRepository(req.params.id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    const job = await getIndexJobStatus(req.params.id);
    res.json({ repository: repo, indexingJob: job });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get repository' });
  }
});

router.get('/:id/analytics', async (req, res) => {
  try {
    const repo = await getRepository(req.params.id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    const analytics = await getAnalytics(req.params.id);
    res.json({ repository: repo, analytics: analytics ?? null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get analytics' });
  }
});

router.get('/:id/graph', async (req, res) => {
  try {
    const repo = await getRepository(req.params.id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    const graph = await getGraphData(req.params.id);
    res.json({ graph });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get graph data' });
  }
});

router.post('/:id/reindex', async (req, res) => {
  try {
    const repo = await getRepository(req.params.id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    await enqueueIndexJob({
      repositoryId: repo.id,
      githubUrl: repo.github_url,
      branch: repo.default_branch,
    });
    res.json({ message: 'Re-indexing queued' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to queue re-index' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const repo = await getRepository(req.params.id);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    await deleteRepositoryVectors(req.params.id);
    await deleteRepository(req.params.id);
    res.json({ message: 'Repository deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete repository' });
  }
});

export default router;
