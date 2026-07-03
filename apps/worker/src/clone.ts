import git from 'isomorphic-git';
import http from 'isomorphic-git/http/node';
import { mkdir, readdir, readFile, rm, stat } from 'fs/promises';
import { join, relative } from 'path';
import { createHash } from 'crypto';
import { IGNORE_DIRS, IGNORE_FILES, SUPPORTED_EXTENSIONS } from '@codeatlas/shared';
import { shouldIndexFile } from './analytics.js';

export async function cloneRepository(
  githubUrl: string,
  targetDir: string,
  branch = 'main',
  accessToken?: string,
): Promise<{ commitHash: string; branch: string }> {
  await mkdir(targetDir, { recursive: true });

  const url = accessToken
    ? githubUrl.replace('https://', `https://${accessToken}@`)
    : githubUrl;

  await git.clone({
    fs: await import('fs'),
    http,
    dir: targetDir,
    url,
    singleBranch: true,
    depth: 1,
    ref: branch,
  });

  const commitHash = await git.resolveRef({ fs: await import('fs'), dir: targetDir, ref: 'HEAD' });
  return { commitHash, branch };
}

export interface RepoFile {
  path: string;
  absolutePath: string;
  content: string;
  lines: number;
  sizeBytes: number;
}

export async function walkRepository(repoRoot: string): Promise<RepoFile[]> {
  const files: RepoFile[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const relPath = relative(repoRoot, fullPath).replace(/\\/g, '/');
        const basename = relPath.split('/').pop() ?? '';
        if (IGNORE_FILES.has(basename)) continue;

        const ext = relPath.slice(relPath.lastIndexOf('.')).toLowerCase();
        if (!SUPPORTED_EXTENSIONS.includes(ext as typeof SUPPORTED_EXTENSIONS[number]) && basename !== 'Dockerfile') {
          continue;
        }

        const info = await stat(fullPath);
        if (info.size > 1024 * 1024) continue; // skip files > 1MB

        try {
          const content = await readFile(fullPath, 'utf-8');
          if (content.includes('\0')) continue; // skip binary
          files.push({
            path: relPath,
            absolutePath: fullPath,
            content,
            lines: content.split('\n').length,
            sizeBytes: info.size,
          });
        } catch {
          // skip unreadable files
        }
      }
    }
  }

  await walk(repoRoot);
  return files.filter((f) => shouldIndexFile(f.path));
}

export function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function cleanupRepo(dir: string): Promise<void> {
  try {
    await rm(dir, { recursive: true, force: true });
  } catch (error) {
    console.warn(`Failed to cleanup ${dir}:`, error);
  }
}
