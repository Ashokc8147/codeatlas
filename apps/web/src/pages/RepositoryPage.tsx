import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { RefreshCw, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import RepoNav from '../components/RepoNav';
import Card, { StatCard } from '../components/Card';
import Button from '../components/Button';

const COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#34d399', '#fbbf24', '#f87171', '#94a3b8'];

export default function RepositoryPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', id],
    queryFn: () => api.getAnalytics(id!),
    enabled: !!id,
    refetchInterval: (q) =>
      q.state.data?.repository.status === 'indexing' ? 3000 : false,
  });

  const reindexMutation = useMutation({
    mutationFn: () => api.reindexRepository(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['analytics', id] });
      queryClient.invalidateQueries({ queryKey: ['repository', id] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
      </div>
    );
  }

  const repo = data?.repository;
  const analytics = data?.analytics;

  const langData = analytics
    ? Object.entries(analytics.language_distribution)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, value]) => ({ name, value }))
    : [];

  return (
    <div>
      <RepoNav />

      {repo?.status === 'indexing' && (
        <Card className="mb-6 border-brand-800 bg-brand-950/30">
          <div className="flex items-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-brand-400" />
            <div>
              <div className="font-medium">Indexing in progress...</div>
              <div className="text-sm text-slate-400">
                Cloning, parsing AST, generating embeddings, and building knowledge graph
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="flex justify-end mb-6">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => reindexMutation.mutate()}
          disabled={reindexMutation.isPending || repo?.status === 'indexing'}
        >
          <RefreshCw className={`w-4 h-4 ${reindexMutation.isPending ? 'animate-spin' : ''}`} />
          Re-index
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Files" value={repo?.file_count ?? 0} />
        <StatCard label="Lines of Code" value={(repo?.line_count ?? 0).toLocaleString()} color="emerald" />
        <StatCard
          label="Security Score"
          value={analytics?.security_score ?? '—'}
          color={analytics && analytics.security_score < 70 ? 'red' : 'emerald'}
        />
        <StatCard label="Dependencies" value={analytics?.dependency_count ?? 0} color="amber" />
      </div>

      {analytics && (
        <div className="grid lg:grid-cols-2 gap-6">
          <Card title="Language Distribution">
            {langData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={langData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {langData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-slate-400 text-sm">No language data yet</p>
            )}
          </Card>

          <Card title="Quality Scores">
            <div className="space-y-4">
              {[
                { label: 'Documentation', score: analytics.documentation_score, color: 'bg-emerald-500' },
                { label: 'Complexity', score: analytics.complexity_score, color: 'bg-amber-500' },
                { label: 'Security', score: analytics.security_score, color: 'bg-brand-500' },
              ].map(({ label, score, color }) => (
                <div key={label}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-400">{label}</span>
                    <span>{score}/100</span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${score}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Largest Files">
            <div className="space-y-2">
              {analytics.largest_files.slice(0, 8).map((f) => (
                <div key={f.path} className="flex justify-between text-sm">
                  <span className="text-slate-300 truncate mr-4 font-mono">{f.path}</span>
                  <span className="text-slate-500 shrink-0">{f.lines} lines</span>
                </div>
              ))}
              {analytics.largest_files.length === 0 && (
                <p className="text-slate-400 text-sm">No file data</p>
              )}
            </div>
          </Card>

          <Card title="Hotspots (Most Connected)">
            <div className="space-y-2">
              {analytics.hotspots.slice(0, 8).map((h) => (
                <div key={h.path} className="flex justify-between text-sm">
                  <span className="text-slate-300 truncate mr-4 font-mono">{h.path}</span>
                  <span className="text-slate-500 shrink-0">{h.connections} imports</span>
                </div>
              ))}
            </div>
          </Card>

          {analytics.dependencies.length > 0 && (
            <Card title="Dependencies" className="lg:col-span-2">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                {analytics.dependencies.slice(0, 30).map((dep) => (
                  <div key={`${dep.name}-${dep.version}`} className="text-sm p-2 bg-slate-800/50 rounded-lg">
                    <span className="font-mono text-brand-300">{dep.name}</span>
                    <span className="text-slate-500 ml-2">{dep.version}</span>
                    <span className="text-xs text-slate-600 ml-2">{dep.type}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {!analytics && repo?.status === 'ready' && (
        <Card className="text-center py-8 text-slate-400">
          Analytics data not available. Try re-indexing the repository.
        </Card>
      )}
    </div>
  );
}
