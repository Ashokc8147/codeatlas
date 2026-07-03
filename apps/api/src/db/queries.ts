import type { ChatMode, RepositoryStatus } from '@codeatlas/shared';
import { query } from './pool.js';

export async function ensureDefaultWorkspace(): Promise<string> {
  const existing = await query<{ id: string }>(
    `SELECT id FROM workspaces LIMIT 1`,
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const user = await query<{ id: string }>(
    `INSERT INTO users (name, email) VALUES ($1, $2)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    ['Default User', 'default@codeatlas.local'],
  );

  let userId = user.rows[0]?.id;
  if (!userId) {
    const fallback = await query<{ id: string }>(`SELECT id FROM users LIMIT 1`);
    userId = fallback.rows[0].id;
  }

  const workspace = await query<{ id: string }>(
    `INSERT INTO workspaces (user_id, name) VALUES ($1, $2) RETURNING id`,
    [userId, 'My Workspace'],
  );
  return workspace.rows[0].id;
}

export async function createRepository(data: {
  workspaceId: string;
  name: string;
  githubUrl: string;
  owner: string;
  repoName: string;
  defaultBranch?: string;
  description?: string;
  stars?: number;
  language?: string;
}) {
  const result = await query(
    `INSERT INTO repositories
      (workspace_id, name, github_url, owner, repo_name, default_branch, description, stars, language)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      data.workspaceId,
      data.name,
      data.githubUrl,
      data.owner,
      data.repoName,
      data.defaultBranch ?? 'main',
      data.description ?? null,
      data.stars ?? 0,
      data.language ?? null,
    ],
  );
  return result.rows[0];
}

export async function getRepository(id: string) {
  const result = await query(`SELECT * FROM repositories WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function listRepositories(workspaceId: string) {
  const result = await query(
    `SELECT * FROM repositories WHERE workspace_id = $1 ORDER BY created_at DESC`,
    [workspaceId],
  );
  return result.rows;
}

export async function updateRepositoryStatus(
  id: string,
  status: RepositoryStatus,
  extra?: {
    errorMessage?: string;
    commitHash?: string;
    fileCount?: number;
    lineCount?: number;
  },
) {
  const sets = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
  const params: unknown[] = [id, status];
  let idx = 3;

  if (extra?.errorMessage !== undefined) {
    sets.push(`error_message = $${idx++}`);
    params.push(extra.errorMessage);
  }
  if (extra?.commitHash) {
    sets.push(`commit_hash = $${idx++}`, `last_indexed_at = CURRENT_TIMESTAMP`);
    params.push(extra.commitHash);
  }
  if (extra?.fileCount !== undefined) {
    sets.push(`file_count = $${idx++}`);
    params.push(extra.fileCount);
  }
  if (extra?.lineCount !== undefined) {
    sets.push(`line_count = $${idx++}`);
    params.push(extra.lineCount);
  }

  await query(`UPDATE repositories SET ${sets.join(', ')} WHERE id = $1`, params);
}

export async function upsertFile(data: {
  repositoryId: string;
  filePath: string;
  language?: string;
  lineCount?: number;
  sizeBytes?: number;
  commitHash?: string;
}) {
  const result = await query(
    `INSERT INTO files (repository_id, file_path, language, line_count, size_bytes, commit_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (repository_id, file_path)
     DO UPDATE SET language = EXCLUDED.language, line_count = EXCLUDED.line_count,
                   size_bytes = EXCLUDED.size_bytes, commit_hash = EXCLUDED.commit_hash
     RETURNING *`,
    [
      data.repositoryId,
      data.filePath,
      data.language ?? null,
      data.lineCount ?? 0,
      data.sizeBytes ?? 0,
      data.commitHash ?? null,
    ],
  );
  return result.rows[0];
}

export async function insertCodeNode(data: {
  fileId: string;
  repositoryId: string;
  nodeType: string;
  name: string;
  startLine: number;
  endLine: number;
  contentHash: string;
  vectorId: string;
}) {
  await query(
    `INSERT INTO code_nodes
      (file_id, repository_id, node_type, name, start_line, end_line, content_hash, vector_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      data.fileId,
      data.repositoryId,
      data.nodeType,
      data.name,
      data.startLine,
      data.endLine,
      data.contentHash,
      data.vectorId,
    ],
  );
}

export async function insertCodeEdge(data: {
  repositoryId: string;
  sourceNodeId: string;
  targetNodeId: string;
  edgeType: string;
}) {
  await query(
    `INSERT INTO code_edges (repository_id, source_node_id, target_node_id, edge_type)
     VALUES ($1, $2, $3, $4)`,
    [data.repositoryId, data.sourceNodeId, data.targetNodeId, data.edgeType],
  );
}

export async function deleteRepositoryData(repositoryId: string) {
  await query(`DELETE FROM code_edges WHERE repository_id = $1`, [repositoryId]);
  await query(`DELETE FROM code_nodes WHERE repository_id = $1`, [repositoryId]);
  await query(`DELETE FROM files WHERE repository_id = $1`, [repositoryId]);
  await query(`DELETE FROM repo_analytics WHERE repository_id = $1`, [repositoryId]);
}

export async function upsertAnalytics(repositoryId: string, analytics: Record<string, unknown>) {
  await query(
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
      JSON.stringify(analytics.languageDistribution ?? {}),
      analytics.dependencyCount ?? 0,
      JSON.stringify(analytics.dependencies ?? []),
      JSON.stringify(analytics.securityIssues ?? []),
      analytics.securityScore ?? 100,
      analytics.documentationScore ?? 0,
      analytics.complexityScore ?? 0,
      JSON.stringify(analytics.largestFiles ?? []),
      JSON.stringify(analytics.hotspots ?? []),
      JSON.stringify(analytics.folderTree ?? {}),
      JSON.stringify(analytics.gitStats ?? {}),
    ],
  );
}

export async function getAnalytics(repositoryId: string) {
  const result = await query(
    `SELECT * FROM repo_analytics WHERE repository_id = $1`,
    [repositoryId],
  );
  return result.rows[0] ?? null;
}

export async function getGraphData(repositoryId: string) {
  const nodes = await query(
    `SELECT cn.id, cn.name, cn.node_type, cn.start_line, cn.end_line, f.file_path
     FROM code_nodes cn
     JOIN files f ON f.id = cn.file_id
     WHERE cn.repository_id = $1
     ORDER BY f.file_path, cn.start_line
     LIMIT 500`,
    [repositoryId],
  );

  const edges = await query(
    `SELECT ce.id, ce.edge_type,
            sn.name AS source_name, sf.file_path AS source_file,
            tn.name AS target_name, tf.file_path AS target_file
     FROM code_edges ce
     JOIN code_nodes sn ON sn.id = ce.source_node_id
     JOIN code_nodes tn ON tn.id = ce.target_node_id
     JOIN files sf ON sf.id = sn.file_id
     JOIN files tf ON tf.id = tn.file_id
     WHERE ce.repository_id = $1
     LIMIT 1000`,
    [repositoryId],
  );

  return { nodes: nodes.rows, edges: edges.rows };
}

export async function createChatSession(repositoryId: string, mode: ChatMode, title?: string) {
  const result = await query(
    `INSERT INTO chat_sessions (repository_id, mode, title)
     VALUES ($1, $2, $3) RETURNING *`,
    [repositoryId, mode, title ?? 'New Chat'],
  );
  return result.rows[0];
}

export async function getChatSession(id: string) {
  const result = await query(`SELECT * FROM chat_sessions WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

export async function listChatSessions(repositoryId: string) {
  const result = await query(
    `SELECT * FROM chat_sessions WHERE repository_id = $1 ORDER BY created_at DESC`,
    [repositoryId],
  );
  return result.rows;
}

export async function insertChatMessage(data: {
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations?: unknown[];
}) {
  const result = await query(
    `INSERT INTO chat_messages (session_id, role, content, citations)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [data.sessionId, data.role, data.content, JSON.stringify(data.citations ?? [])],
  );
  return result.rows[0];
}

export async function getChatMessages(sessionId: string) {
  const result = await query(
    `SELECT * FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC`,
    [sessionId],
  );
  return result.rows;
}

export async function findUserByGithubId(githubId: string) {
  const result = await query(`SELECT * FROM users WHERE github_id = $1`, [githubId]);
  return result.rows[0] ?? null;
}

export async function upsertGithubUser(data: {
  githubId: string;
  email?: string;
  name?: string;
  avatarUrl?: string;
  accessToken?: string;
}) {
  const result = await query(
    `INSERT INTO users (github_id, email, name, avatar_url, access_token)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (github_id) DO UPDATE SET
       email = COALESCE(EXCLUDED.email, users.email),
       name = COALESCE(EXCLUDED.name, users.name),
       avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
       access_token = EXCLUDED.access_token,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [data.githubId, data.email ?? null, data.name ?? null, data.avatarUrl ?? null, data.accessToken ?? null],
  );
  return result.rows[0];
}

export async function deleteRepository(id: string) {
  await query(`DELETE FROM repositories WHERE id = $1`, [id]);
}

export async function searchNodesByName(repositoryId: string, searchTerm: string, limit = 20) {
  const result = await query(
    `SELECT cn.*, f.file_path
     FROM code_nodes cn
     JOIN files f ON f.id = cn.file_id
     WHERE cn.repository_id = $1
       AND (cn.name ILIKE $2 OR f.file_path ILIKE $2 OR cn.node_type ILIKE $2)
     ORDER BY cn.name
     LIMIT $3`,
    [repositoryId, `%${searchTerm}%`, limit],
  );
  return result.rows;
}
