import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Github, Sparkles, Brain, Shield, GitBranch,
  Search, FileText, Loader2, Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import Button from '../components/Button';
import Card from '../components/Card';

const features = [
  { icon: Brain, title: 'AST-Aware Indexing', desc: 'Tree-sitter parsing chunks by functions & classes, not character count' },
  { icon: Search, title: 'Hybrid Search', desc: 'Semantic vector search + keyword matching across your codebase' },
  { icon: GitBranch, title: 'Knowledge Graph', desc: 'Visualize imports, calls, and architecture relationships' },
  { icon: Shield, title: 'Security Audit', desc: 'Automated scanning for secrets, XSS, SQL injection, and more' },
  { icon: FileText, title: 'AI Documentation', desc: 'Generate README, architecture docs, and onboarding guides' },
  { icon: Sparkles, title: 'Multiple AI Modes', desc: 'Interview, Recruiter, Security, Refactor, and Agent modes' },
];

export default function HomePage() {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['repositories'],
    queryFn: api.listRepositories,
  });

  const addMutation = useMutation({
    mutationFn: (githubUrl: string) => api.addRepository(githubUrl),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      setUrl('');
      setError('');
      navigate(`/repo/${result.repository.id}`);
    },
    onError: (err: Error) => setError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteRepository(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['repositories'] }),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    addMutation.mutate(url.trim());
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/20 via-transparent to-transparent" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 relative">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-300 text-sm mb-6">
              <Sparkles className="w-4 h-4" />
              AI Developer Platform
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight">
              Understand any codebase
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-brand-600">
                in minutes, not days
              </span>
            </h1>
            <p className="text-lg text-slate-400 mt-6 max-w-2xl mx-auto">
              CodeAtlas AI indexes GitHub repositories with AST-aware chunking, builds knowledge graphs,
              and powers semantic search, security audits, and AI-assisted documentation.
            </p>

            {!health?.gemini && (
              <div className="mt-6 p-3 bg-amber-950/50 border border-amber-800 rounded-lg text-amber-300 text-sm max-w-lg mx-auto">
                Add <code className="bg-slate-800 px-1 rounded">GEMINI_API_KEY</code> to your .env for AI chat features
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-10 flex flex-col sm:flex-row gap-3 max-w-xl mx-auto">
              <div className="relative flex-1">
                <Github className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full pl-11 pr-4 py-3 bg-slate-900 border border-slate-700 rounded-lg focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 text-white placeholder:text-slate-500"
                />
              </div>
              <Button type="submit" size="lg" disabled={addMutation.isPending}>
                {addMutation.isPending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Plus className="w-5 h-5" />
                )}
                Index Repository
              </Button>
            </form>
            {error && <p className="text-red-400 text-sm mt-3">{error}</p>}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map(({ icon: Icon, title, desc }) => (
            <Card key={title}>
              <Icon className="w-8 h-8 text-brand-400 mb-3" />
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-slate-400 mt-2">{desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Repositories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <h2 className="text-2xl font-bold mb-6">Your Repositories</h2>
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
          </div>
        ) : data?.repositories.length === 0 ? (
          <Card className="text-center py-12">
            <Github className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">No repositories indexed yet. Paste a GitHub URL above to get started.</p>
          </Card>
        ) : (
          <div className="grid gap-4">
            {data?.repositories.map((repo) => (
              <div
                key={repo.id}
                className="flex items-center justify-between p-4 bg-slate-900/50 border border-slate-800 rounded-xl hover:border-slate-700 transition-colors"
              >
                <button
                  onClick={() => navigate(`/repo/${repo.id}`)}
                  className="flex-1 text-left"
                >
                  <div className="font-semibold">{repo.owner}/{repo.name}</div>
                  <div className="text-sm text-slate-400 mt-1 flex items-center gap-3">
                    <span className={
                      repo.status === 'ready' ? 'text-emerald-400' :
                      repo.status === 'failed' ? 'text-red-400' :
                      repo.status === 'indexing' ? 'text-brand-400' : 'text-yellow-400'
                    }>
                      {repo.status}
                    </span>
                    {repo.language && <span>{repo.language}</span>}
                    {repo.file_count > 0 && <span>{repo.file_count} files</span>}
                  </div>
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(`/repo/${repo.id}`)}
                  >
                    Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => deleteMutation.mutate(repo.id)}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="w-4 h-4 text-red-400" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
