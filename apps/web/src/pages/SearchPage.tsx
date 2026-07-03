import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Search, Loader2, Code2 } from 'lucide-react';
import { api } from '../lib/api';
import RepoNav from '../components/RepoNav';
import Button from '../components/Button';
import Card from '../components/Card';

const SUGGESTIONS = [
  'password hashing',
  'JWT validation',
  'database connection',
  'API routes',
  'authentication middleware',
  'error handling',
  'caching layer',
  'webhook handler',
];

export default function SearchPage() {
  const { id } = useParams<{ id: string }>();
  const [query, setQuery] = useState('');

  const searchMutation = useMutation({
    mutationFn: (q: string) => api.search(id!, q),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !id) return;
    searchMutation.mutate(query.trim());
  };

  return (
    <div>
      <RepoNav />

      <Card title="AI Repository Search" subtitle="Hybrid semantic + keyword search across indexed code">
        <form onSubmit={handleSearch} className="flex gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find where password hashing happens..."
              className="w-full pl-11 pr-4 py-3 bg-slate-950 border border-slate-700 rounded-lg focus:outline-none focus:border-brand-500"
            />
          </div>
          <Button type="submit" disabled={searchMutation.isPending}>
            {searchMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Search'}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2 mb-8">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => { setQuery(s); searchMutation.mutate(s); }}
              className="px-3 py-1 text-sm bg-slate-800 hover:bg-slate-700 rounded-full text-slate-300 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>

        {searchMutation.data && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Search className="w-4 h-4 text-brand-400" />
                Semantic Results ({searchMutation.data.semantic.length})
              </h3>
              <div className="space-y-3">
                {searchMutation.data.semantic.map((result, i) => (
                  <div key={i} className="p-4 bg-slate-950 border border-slate-800 rounded-lg">
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-mono text-sm text-brand-300">{result.filePath}</span>
                      <span className="text-xs text-slate-500">score: {result.score.toFixed(3)}</span>
                    </div>
                    <div className="text-sm text-slate-400 mb-2">
                      {result.nodeName} · lines {result.startLine}-{result.endLine}
                    </div>
                    <pre className="text-xs bg-slate-900 p-3 rounded overflow-x-auto text-slate-300 max-h-40">
                      {result.content.slice(0, 500)}
                    </pre>
                  </div>
                ))}
                {searchMutation.data.semantic.length === 0 && (
                  <p className="text-slate-500 text-sm">No semantic results (requires GEMINI_API_KEY)</p>
                )}
              </div>
            </div>

            <div>
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <Code2 className="w-4 h-4 text-emerald-400" />
                Keyword Results ({searchMutation.data.keyword.length})
              </h3>
              <div className="space-y-2">
                {searchMutation.data.keyword.map((result, i) => (
                  <div key={i} className="p-3 bg-slate-950 border border-slate-800 rounded-lg flex justify-between">
                    <div>
                      <div className="font-mono text-sm">{result.name}</div>
                      <div className="text-xs text-slate-500">{result.file_path}</div>
                    </div>
                    <span className="text-xs text-slate-500 capitalize">{result.node_type}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
