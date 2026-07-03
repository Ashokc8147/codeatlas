import { readFileSync, existsSync } from 'fs';
import { join, relative } from 'path';
import type { SecurityIssue } from '@codeatlas/shared';
import { detectLanguage } from '@codeatlas/shared';

const SECURITY_PATTERNS: Array<{
  pattern: RegExp;
  severity: SecurityIssue['severity'];
  title: string;
  category: string;
}> = [
  { pattern: /password\s*=\s*['"][^'"]+['"]/i, severity: 'critical', title: 'Hardcoded password', category: 'secrets' },
  { pattern: /api[_-]?key\s*=\s*['"][^'"]+['"]/i, severity: 'critical', title: 'Hardcoded API key', category: 'secrets' },
  { pattern: /secret\s*=\s*['"][^'"]+['"]/i, severity: 'critical', title: 'Hardcoded secret', category: 'secrets' },
  { pattern: /BEGIN (RSA |EC )?PRIVATE KEY/i, severity: 'critical', title: 'Private key in source', category: 'secrets' },
  { pattern: /eval\s*\(/, severity: 'high', title: 'Use of eval()', category: 'injection' },
  { pattern: /innerHTML\s*=/, severity: 'high', title: 'Potential XSS via innerHTML', category: 'xss' },
  { pattern: /dangerouslySetInnerHTML/, severity: 'medium', title: 'React dangerouslySetInnerHTML', category: 'xss' },
  { pattern: /\$\{.*\}.*(?:SELECT|INSERT|UPDATE|DELETE|DROP)/i, severity: 'high', title: 'Possible SQL injection', category: 'injection' },
  { pattern: /jwt\.sign\([^)]*,\s*['"][^'"]{1,20}['"]/, severity: 'high', title: 'Weak JWT secret', category: 'auth' },
  { pattern: /md5\s*\(/i, severity: 'medium', title: 'Weak MD5 hashing', category: 'crypto' },
  { pattern: /sha1\s*\(/i, severity: 'medium', title: 'Weak SHA1 hashing', category: 'crypto' },
  { pattern: /cors\s*\(\s*\{[^}]*origin\s*:\s*['"]?\*['"]?/i, severity: 'medium', title: 'Permissive CORS (*)', category: 'config' },
  { pattern: /disable.*ssl|rejectUnauthorized\s*:\s*false/i, severity: 'high', title: 'SSL verification disabled', category: 'config' },
];

const DEPENDENCY_FILES: Record<string, { type: string; parser: (content: string) => Array<{ name: string; version: string }> }> = {
  'package.json': {
    type: 'npm',
    parser: (content) => {
      try {
        const pkg = JSON.parse(content) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
        return [
          ...Object.entries(pkg.dependencies ?? {}).map(([name, version]) => ({ name, version })),
          ...Object.entries(pkg.devDependencies ?? {}).map(([name, version]) => ({ name, version: `${version} (dev)` })),
        ];
      } catch { return []; }
    },
  },
  'requirements.txt': {
    type: 'pip',
    parser: (content) =>
      content.split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
        .map((l) => {
          const [name, version] = l.split(/[=<>!~]/);
          return { name: name.trim(), version: (version ?? '').trim() || '*' };
        }),
  },
  'pyproject.toml': {
    type: 'pip',
    parser: (content) => {
      const deps: Array<{ name: string; version: string }> = [];
      const regex = /['"]([\w-]+)['"]\s*,?\s*(?:version\s*=\s*['"]([^'"]+)['"])?/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        deps.push({ name: match[1], version: match[2] ?? '*' });
      }
      return deps;
    },
  },
  'Cargo.toml': {
    type: 'cargo',
    parser: (content) => {
      const deps: Array<{ name: string; version: string }> = [];
      const section = content.match(/\[dependencies\]([\s\S]*?)(?:\[|$)/);
      if (!section) return deps;
      for (const line of section[1].split('\n')) {
        const match = line.match(/^([\w-]+)\s*=\s*['"]?([^'"\n]+)/);
        if (match) deps.push({ name: match[1], version: match[2].replace(/['"]/g, '') });
      }
      return deps;
    },
  },
  'go.mod': {
    type: 'go',
    parser: (content) =>
      content.split('\n')
        .filter((l) => l.trim().startsWith('require'))
        .flatMap((l) => {
          const parts = l.replace('require', '').trim().split(/\s+/);
          return parts.length >= 2 ? [{ name: parts[0], version: parts[1] }] : [];
        }),
  },
};

export function scanFileForSecurityIssues(
  filePath: string,
  content: string,
): SecurityIssue[] {
  const issues: SecurityIssue[] = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    for (const rule of SECURITY_PATTERNS) {
      if (rule.pattern.test(lines[i])) {
        issues.push({
          severity: rule.severity,
          title: rule.title,
          description: `Pattern matched: ${rule.title}`,
          filePath,
          line: i + 1,
          category: rule.category,
        });
      }
    }
  }
  return issues;
}

export function parseDependencies(
  repoRoot: string,
  fileList: string[],
): Array<{ name: string; version: string; type: string }> {
  const deps: Array<{ name: string; version: string; type: string }> = [];

  for (const [filename, config] of Object.entries(DEPENDENCY_FILES)) {
    const fullPath = join(repoRoot, filename);
    if (!existsSync(fullPath)) continue;
    try {
      const content = readFileSync(fullPath, 'utf-8');
      const parsed = config.parser(content);
      deps.push(...parsed.map((d) => ({ ...d, type: config.type })));
    } catch {
      // skip unreadable dependency files
    }
  }

  return deps;
}

export function buildFolderTree(filePaths: string[]): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const fp of filePaths) {
    const parts = fp.split('/');
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === parts.length - 1) {
        current[part] = 'file';
      } else {
        if (!current[part] || current[part] === 'file') {
          current[part] = {};
        }
        current = current[part] as Record<string, unknown>;
      }
    }
  }
  return root;
}

export function computeAnalytics(
  repoRoot: string,
  files: Array<{ path: string; content: string; lines: number; sizeBytes: number }>,
) {
  const languageDistribution: Record<string, number> = {};
  const securityIssues: SecurityIssue[] = [];
  const connectionCounts: Record<string, number> = {};

  for (const file of files) {
    const lang = detectLanguage(file.path);
    languageDistribution[lang] = (languageDistribution[lang] ?? 0) + file.lines;
    securityIssues.push(...scanFileForSecurityIssues(file.path, file.content));

    const importCount = (file.content.match(/^import |^from |require\s*\(/gm) ?? []).length;
    connectionCounts[file.path] = importCount;
  }

  const largestFiles = [...files]
    .sort((a, b) => b.lines - a.lines)
    .slice(0, 10)
    .map((f) => ({ path: f.path, lines: f.lines, sizeBytes: f.sizeBytes }));

  const hotspots = Object.entries(connectionCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([path, connections]) => ({ path, connections }));

  const dependencies = parseDependencies(repoRoot, files.map((f) => f.path));
  const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
  const avgFileSize = files.length ? totalLines / files.length : 0;

  const docFiles = files.filter((f) =>
    f.path.endsWith('.md') || f.path.toLowerCase().includes('readme'),
  ).length;
  const documentationScore = Math.min(100, Math.round((docFiles / Math.max(files.length, 1)) * 500));

  const complexityScore = Math.min(100, Math.round(avgFileSize / 3));
  const criticalCount = securityIssues.filter((i) => i.severity === 'critical').length;
  const highCount = securityIssues.filter((i) => i.severity === 'high').length;
  const securityScore = Math.max(0, 100 - criticalCount * 25 - highCount * 10 - securityIssues.length * 2);

  return {
    languageDistribution,
    dependencyCount: dependencies.length,
    dependencies: dependencies.slice(0, 100),
    securityIssues: securityIssues.slice(0, 100),
    securityScore,
    documentationScore,
    complexityScore,
    largestFiles,
    hotspots,
    folderTree: buildFolderTree(files.map((f) => f.path)),
    gitStats: { totalFiles: files.length, totalLines },
  };
}

export function shouldIndexFile(relativePath: string): boolean {
  const basename = relativePath.split('/').pop() ?? '';
  if (basename.startsWith('.')) return false;
  const ext = relativePath.slice(relativePath.lastIndexOf('.')).toLowerCase();
  const codeExts = ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.java', '.rb', '.php', '.cs', '.vue', '.md', '.json', '.yaml', '.yml', '.sql', '.sh'];
  return codeExts.includes(ext) || basename === 'Dockerfile' || basename.startsWith('README');
}
