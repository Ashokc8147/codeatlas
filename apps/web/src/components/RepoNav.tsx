import { Link, useParams, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, MessageSquare, GitBranch, Search, Shield,
  Loader2, AlertCircle, CheckCircle2, Clock,
} from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';

const tabs = [
  { path: '', label: 'Dashboard', icon: LayoutDashboard },
  { path: 'chat', label: 'AI Chat', icon: MessageSquare },
  { path: 'graph', label: 'Architecture', icon: GitBranch },
  { path: 'search', label: 'Search', icon: Search },
  { path: 'security', label: 'Security', icon: Shield },
];

export default function RepoNav() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();

  const { data } = useQuery({
    queryKey: ['repository', id],
    queryFn: () => api.getRepository(id!),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.repository.status === 'indexing' ? 3000 : false,
  });

  const repo = data?.repository;
  const basePath = `/repo/${id}`;

  const statusIcon = {
    pending: <Clock className="w-4 h-4 text-yellow-400" />,
    indexing: <Loader2 className="w-4 h-4 text-brand-400 animate-spin" />,
    ready: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
    failed: <AlertCircle className="w-4 h-4 text-red-400" />,
  };

  return (
    <div className="mb-8">
      {repo && (
        <div className="mb-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">{repo.owner}/{repo.name}</h1>
              {repo.description && (
                <p className="text-slate-400 mt-1 max-w-2xl">{repo.description}</p>
              )}
              <div className="flex items-center gap-4 mt-3 text-sm text-slate-400">
                <span className="flex items-center gap-1.5">
                  {statusIcon[repo.status]}
                  {repo.status.charAt(0).toUpperCase() + repo.status.slice(1)}
                </span>
                {repo.language && <span>{repo.language}</span>}
                {repo.file_count > 0 && <span>{repo.file_count} files</span>}
                {repo.line_count > 0 && <span>{repo.line_count.toLocaleString()} lines</span>}
              </div>
              {repo.status === 'failed' && repo.error_message && (
                <div className="mt-3 p-3 bg-red-950/50 border border-red-800 rounded-lg text-red-300 text-sm">
                  {repo.error_message}
                </div>
              )}
            </div>
            <a
              href={repo.github_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-brand-400 hover:text-brand-300 shrink-0"
            >
              View on GitHub →
            </a>
          </div>
        </div>
      )}

      <nav className="flex gap-1 border-b border-slate-800 overflow-x-auto">
        {tabs.map(({ path, label, icon: Icon }) => {
          const href = path ? `${basePath}/${path}` : basePath;
          const active = path
            ? location.pathname.startsWith(href)
            : location.pathname === basePath;
          return (
            <Link
              key={path}
              to={href}
              className={clsx(
                'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
                active
                  ? 'border-brand-500 text-brand-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200',
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
