import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Shield, AlertTriangle, FileText, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { api } from '../lib/api';
import RepoNav from '../components/RepoNav';
import Card, { StatCard } from '../components/Card';
import Button from '../components/Button';

const severityColors: Record<string, string> = {
  critical: 'bg-red-950 border-red-800 text-red-300',
  high: 'bg-orange-950 border-orange-800 text-orange-300',
  medium: 'bg-amber-950 border-amber-800 text-amber-300',
  low: 'bg-slate-800 border-slate-700 text-slate-300',
};

export default function SecurityPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', id],
    queryFn: () => api.getAnalytics(id!),
    enabled: !!id,
  });

  const docMutation = useMutation({
    mutationFn: () => api.generateDocumentation(id!),
  });

  const recruiterMutation = useMutation({
    mutationFn: () => api.generateRecruiterSummary(id!),
  });

  const analytics = data?.analytics;
  const issues = analytics?.security_issues ?? [];

  const severityCounts = issues.reduce<Record<string, number>>((acc, issue) => {
    acc[issue.severity] = (acc[issue.severity] ?? 0) + 1;
    return acc;
  }, {});

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
      </div>
    );
  }

  return (
    <div>
      <RepoNav />

      <div className="grid sm:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Security Score"
          value={analytics?.security_score ?? '—'}
          color={analytics && analytics.security_score < 70 ? 'red' : 'emerald'}
        />
        <StatCard label="Critical" value={severityCounts.critical ?? 0} color="red" />
        <StatCard label="High" value={severityCounts.high ?? 0} color="amber" />
        <StatCard label="Total Issues" value={issues.length} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-8">
        <Card title="Security Audit" subtitle="Automated pattern-based vulnerability scanning">
          {issues.length === 0 ? (
            <div className="text-center py-8">
              <Shield className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
              <p className="text-emerald-400 font-medium">No security issues detected</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto">
              {issues.map((issue, i) => (
                <div
                  key={i}
                  className={`p-4 border rounded-lg ${severityColors[issue.severity] ?? severityColors.low}`}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-medium">{issue.title}</div>
                      <div className="text-sm opacity-80 mt-1">{issue.description}</div>
                      <div className="text-xs font-mono mt-2 opacity-70">
                        {issue.file_path}{issue.line ? `:${issue.line}` : ''}
                        <span className="ml-2 capitalize">({issue.category})</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="AI Reports" subtitle="Generate documentation and recruiter summaries">
          <div className="space-y-4">
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => docMutation.mutate()}
              disabled={docMutation.isPending}
            >
              {docMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              Generate Documentation
            </Button>

            <Button
              variant="secondary"
              className="w-full"
              onClick={() => recruiterMutation.mutate()}
              disabled={recruiterMutation.isPending}
            >
              {recruiterMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Shield className="w-4 h-4" />
              )}
              Generate Recruiter Summary
            </Button>

            {docMutation.data && (
              <div className="mt-4 p-4 bg-slate-950 rounded-lg max-h-64 overflow-y-auto markdown-body text-sm">
                <ReactMarkdown>{docMutation.data.documentation}</ReactMarkdown>
              </div>
            )}

            {recruiterMutation.data && (
              <div className="mt-4 p-4 bg-slate-950 rounded-lg max-h-64 overflow-y-auto markdown-body text-sm">
                <ReactMarkdown>{recruiterMutation.data.summary}</ReactMarkdown>
              </div>
            )}

            {docMutation.error && (
              <p className="text-red-400 text-sm">{(docMutation.error as Error).message}</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
