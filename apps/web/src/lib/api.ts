const API_BASE = import.meta.env.VITE_API_URL ?? '';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('codeatlas_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? 'Request failed');
  }
  return res.json();
}

export interface Repository {
  id: string;
  name: string;
  github_url: string;
  owner: string;
  repo_name: string;
  status: 'pending' | 'indexing' | 'ready' | 'failed';
  error_message?: string;
  stars: number;
  language?: string;
  description?: string;
  file_count: number;
  line_count: number;
  last_indexed_at?: string;
}

export interface Analytics {
  language_distribution: Record<string, number>;
  dependency_count: number;
  dependencies: Array<{ name: string; version: string; type: string }>;
  security_issues: Array<{
    severity: string;
    title: string;
    description: string;
    file_path: string;
    line?: number;
    category: string;
  }>;
  security_score: number;
  documentation_score: number;
  complexity_score: number;
  largest_files: Array<{ path: string; lines: number; sizeBytes: number }>;
  hotspots: Array<{ path: string; connections: number }>;
  folder_tree: Record<string, unknown>;
  git_stats: Record<string, unknown>;
}

export const api = {
  health: () => request<{ status: string; gemini: boolean }>('/health'),

  listRepositories: () =>
    request<{ repositories: Repository[] }>('/api/repositories'),

  addRepository: (githubUrl: string, branch?: string) =>
    request<{ repository: Repository }>('/api/repositories', {
      method: 'POST',
      body: JSON.stringify({ githubUrl, branch }),
    }),

  getRepository: (id: string) =>
    request<{ repository: Repository; indexingJob?: { state: string; progress: number } }>(
      `/api/repositories/${id}`,
    ),

  deleteRepository: (id: string) =>
    request<{ message: string }>(`/api/repositories/${id}`, { method: 'DELETE' }),

  reindexRepository: (id: string) =>
    request<{ message: string }>(`/api/repositories/${id}/reindex`, { method: 'POST' }),

  getAnalytics: (id: string) =>
    request<{ repository: Repository; analytics: Analytics | null }>(
      `/api/repositories/${id}/analytics`,
    ),

  getGraph: (id: string) =>
    request<{
      graph: {
        nodes: Array<{
          id: string;
          name: string;
          node_type: string;
          file_path: string;
          start_line: number;
          end_line: number;
        }>;
        edges: Array<{
          id: string;
          edge_type: string;
          source_name: string;
          source_file: string;
          target_name: string;
          target_file: string;
        }>;
      };
    }>(`/api/repositories/${id}/graph`),

  chat: (data: {
    question: string;
    repositoryId: string;
    sessionId?: string;
    mode?: string;
  }) =>
    request<{
      sessionId: string;
      answer: string;
      citations: Array<{ filePath: string; startLine: number; endLine: number }>;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  chatStream: async function* (
    question: string,
    repositoryId: string,
    mode?: string,
    sessionId?: string,
  ): AsyncGenerator<string, string | undefined> {
    const token = localStorage.getItem('codeatlas_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/ai/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ question, repositoryId, mode, sessionId, stream: true }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error ?? 'Chat failed');
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('No response stream');

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      yield decoder.decode(value, { stream: true });
    }

    return res.headers.get('X-Session-Id') ?? undefined;
  },

  search: (repositoryId: string, query: string) =>
    request<{
      semantic: Array<{
        content: string;
        filePath: string;
        nodeName: string;
        score: number;
        startLine: number;
        endLine: number;
      }>;
      keyword: Array<{ name: string; file_path: string; node_type: string }>;
    }>('/api/ai/search', {
      method: 'POST',
      body: JSON.stringify({ repositoryId, query }),
    }),

  generateDocumentation: (repositoryId: string) =>
    request<{ documentation: string }>('/api/ai/documentation', {
      method: 'POST',
      body: JSON.stringify({ repositoryId }),
    }),

  generateRecruiterSummary: (repositoryId: string) =>
    request<{ summary: string }>('/api/ai/recruiter-summary', {
      method: 'POST',
      body: JSON.stringify({ repositoryId }),
    }),
};
