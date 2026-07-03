import { Router } from 'express';
import { z } from 'zod';
import type { ChatMode } from '@codeatlas/shared';
import {
  createChatSession,
  getChatMessages,
  getChatSession,
  getRepository,
  insertChatMessage,
  listChatSessions,
  searchNodesByName,
} from '../db/queries.js';
import {
  generateChatResponse,
  generateDocumentation,
  generateRecruiterSummary,
  streamChatResponse,
} from '../services/llm.js';
import { searchSimilarChunks } from '../services/vector.js';
import { isGeminiConfigured } from '../config.js';

const router = Router();

const chatSchema = z.object({
  question: z.string().min(1).max(8000),
  repositoryId: z.string().uuid(),
  sessionId: z.string().uuid().optional(),
  mode: z.enum(['default', 'interview', 'recruiter', 'security', 'documentation', 'refactor', 'agent']).optional(),
  stream: z.boolean().optional(),
});

router.post('/chat', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'AI features require GEMINI_API_KEY. Add it to your .env file.',
      });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const { question, repositoryId, mode = 'default', stream } = parsed.data;
    const repo = await getRepository(repositoryId);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    if (repo.status !== 'ready') {
      res.status(409).json({ error: 'Repository is still indexing. Please wait.' });
      return;
    }

    let sessionId: string;
    if (parsed.data.sessionId) {
      const existing = await getChatSession(parsed.data.sessionId);
      if (!existing) {
        res.status(404).json({ error: 'Chat session not found' });
        return;
      }
      sessionId = parsed.data.sessionId;
    } else {
      const session = await createChatSession(repositoryId, mode as ChatMode, question.slice(0, 80));
      sessionId = session.id;
    }

    await insertChatMessage({ sessionId, role: 'user', content: question });

    if (stream) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Transfer-Encoding', 'chunked');
      res.setHeader('X-Session-Id', sessionId);

      let fullResponse = '';
      for await (const chunk of streamChatResponse(
        repositoryId,
        question,
        mode as ChatMode,
        repo.name,
      )) {
        fullResponse += chunk;
        res.write(chunk);
      }

      await insertChatMessage({
        sessionId,
        role: 'assistant',
        content: fullResponse,
      });
      res.end();
      return;
    }

    const response = await generateChatResponse(
      repositoryId,
      question,
      mode as ChatMode,
      repo.name,
    );

    await insertChatMessage({
      sessionId,
      role: 'assistant',
      content: response.content,
      citations: response.citations,
    });

    res.json({
      sessionId,
      answer: response.content,
      citations: response.citations,
      sources: response.chunks,
    });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to process chat request' });
    }
  }
});

router.get('/sessions/:repositoryId', async (req, res) => {
  try {
    const sessions = await listChatSessions(req.params.repositoryId);
    res.json({ sessions });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to list sessions' });
  }
});

router.get('/sessions/:repositoryId/:sessionId', async (req, res) => {
  try {
    const messages = await getChatMessages(req.params.sessionId);
    res.json({ messages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to get messages' });
  }
});

router.post('/search', async (req, res) => {
  try {
    const schema = z.object({
      repositoryId: z.string().uuid(),
      query: z.string().min(1),
      limit: z.number().int().min(1).max(50).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const { repositoryId, query, limit = 10 } = parsed.data;
    const repo = await getRepository(repositoryId);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const [semantic, keyword] = await Promise.all([
      isGeminiConfigured()
        ? searchSimilarChunks(repositoryId, query, limit)
        : Promise.resolve([]),
      searchNodesByName(repositoryId, query, limit),
    ]);

    res.json({ semantic, keyword });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Search failed' });
  }
});

router.post('/documentation', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY required' });
      return;
    }
    const schema = z.object({ repositoryId: z.string().uuid() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const repo = await getRepository(parsed.data.repositoryId);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const doc = await generateDocumentation(
      repo.id,
      repo.name,
      JSON.stringify({ language: repo.language, files: repo.file_count, lines: repo.line_count }),
    );
    res.json({ documentation: doc });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Documentation generation failed' });
  }
});

router.post('/recruiter-summary', async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY required' });
      return;
    }
    const schema = z.object({ repositoryId: z.string().uuid() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const repo = await getRepository(parsed.data.repositoryId);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const summary = await generateRecruiterSummary(
      repo.id,
      repo.name,
      JSON.stringify({ language: repo.language, description: repo.description }),
    );
    res.json({ summary });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Recruiter summary generation failed' });
  }
});

export default router;
