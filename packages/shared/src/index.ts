export type RepositoryStatus = 'pending' | 'indexing' | 'ready' | 'failed';

export type ChatMode =
  | 'default'
  | 'interview'
  | 'recruiter'
  | 'security'
  | 'documentation'
  | 'refactor'
  | 'agent';

export type NodeType =
  | 'class'
  | 'function'
  | 'method'
  | 'interface'
  | 'api_route'
  | 'file'
  | 'module';

export type EdgeType = 'imports' | 'calls' | 'extends' | 'implements' | 'uses';

export interface User {
  id: string;
  githubId?: string;
  email?: string;
  name?: string;
  avatarUrl?: string;
}

export interface Repository {
  id: string;
  workspaceId: string;
  name: string;
  githubUrl: string;
  owner: string;
  repoName: string;
  defaultBranch: string;
  isPrivate: boolean;
  status: RepositoryStatus;
  errorMessage?: string;
  stars: number;
  language?: string;
  description?: string;
  commitHash?: string;
  fileCount: number;
  lineCount: number;
  lastIndexedAt?: string;
  createdAt: string;
}

export interface CodeChunk {
  vectorId: string;
  repositoryId: string;
  filePath: string;
  nodeType: NodeType;
  nodeName: string;
  content: string;
  startLine: number;
  endLine: number;
  language?: string;
}

export interface CodeEdge {
  sourceName: string;
  targetName: string;
  edgeType: EdgeType;
  sourceFile: string;
  targetFile?: string;
}

export interface SecurityIssue {
  severity: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  description: string;
  filePath: string;
  line?: number;
  category: string;
}

export interface RepoAnalytics {
  languageDistribution: Record<string, number>;
  dependencyCount: number;
  dependencies: Array<{ name: string; version: string; type: string }>;
  securityIssues: SecurityIssue[];
  securityScore: number;
  documentationScore: number;
  complexityScore: number;
  largestFiles: Array<{ path: string; lines: number; sizeBytes: number }>;
  hotspots: Array<{ path: string; connections: number }>;
  folderTree: Record<string, unknown>;
  gitStats: Record<string, unknown>;
}

export interface ChatCitation {
  filePath: string;
  startLine: number;
  endLine: number;
  nodeName?: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: NodeType | 'file' | 'package';
  filePath?: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
}

export interface IndexJobData {
  repositoryId: string;
  githubUrl: string;
  branch: string;
  accessToken?: string;
}

export const SUPPORTED_EXTENSIONS = [
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.java', '.kt', '.rb',
  '.php', '.cs', '.cpp', '.c', '.h', '.swift',
  '.vue', '.svelte', '.sql', '.sh', '.yaml', '.yml',
  '.json', '.md',
] as const;

export const IGNORE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', 'coverage',
  '__pycache__', '.venv', 'venv', 'target', 'vendor', '.cache',
  '.turbo', '.idea', '.vscode', 'bin', 'obj', '.gradle',
]);

export const IGNORE_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'Cargo.lock',
  'composer.lock', 'Gemfile.lock', 'poetry.lock',
]);

export const CHAT_MODE_PROMPTS: Record<ChatMode, string> = {
  default: `You are CodeAtlas AI, an expert Staff Software Engineer analyzing a codebase.
Answer using ONLY the provided context. Cite sources as [file_path:start-end].
If the answer is not in context, say: "I cannot find this in the indexed repository."`,

  interview: `You are conducting a technical interview based on this repository.
Ask insightful questions about architecture, design decisions, and trade-offs.
After each answer, provide constructive feedback. Cite code as [file_path:start-end].`,

  recruiter: `Generate a professional project summary for recruiters and hiring managers.
Include: business problem, tech stack, architecture, challenges, achievements,
and 5 resume bullet points in STAR format. Ground everything in the codebase.`,

  security: `You are a senior application security engineer auditing this repository.
Identify vulnerabilities, insecure patterns, and compliance risks.
Rate severity and suggest fixes. Cite evidence as [file_path:start-end].`,

  documentation: `Generate clear technical documentation from the codebase.
Structure output with headings: Overview, Architecture, Key Components, API Surface,
Data Flow, and Getting Started. Cite sources as [file_path:start-end].`,

  refactor: `Suggest concrete refactoring improvements grounded in the codebase.
For each suggestion: explain why, show before/after code, and estimate impact.
Cite sources as [file_path:start-end].`,

  agent: `You are an autonomous code intelligence agent. Break down the user's task,
search the provided context systematically, and deliver actionable findings.
Cite every claim as [file_path:start-end].`,
};

export function parseGitHubUrl(url: string): { owner: string; repo: string } | null {
  const patterns = [
    /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/,
    /^([\w.-]+)\/([\w.-]+)$/,
  ];
  for (const pattern of patterns) {
    const match = url.trim().match(pattern);
    if (match) {
      return { owner: match[1], repo: match[2].replace(/\.git$/, '') };
    }
  }
  return null;
}

export function detectLanguage(filePath: string): string {
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const map: Record<string, string> = {
    '.ts': 'TypeScript', '.tsx': 'TypeScript', '.js': 'JavaScript', '.jsx': 'JavaScript',
    '.py': 'Python', '.go': 'Go', '.rs': 'Rust', '.java': 'Java', '.kt': 'Kotlin',
    '.rb': 'Ruby', '.php': 'PHP', '.cs': 'C#', '.cpp': 'C++', '.c': 'C', '.swift': 'Swift',
    '.vue': 'Vue', '.svelte': 'Svelte', '.sql': 'SQL', '.md': 'Markdown', '.json': 'JSON',
  };
  return map[ext] || 'Other';
}
