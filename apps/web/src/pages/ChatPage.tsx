import { useState, useRef, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Send, Loader2, Bot, User } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { api } from '../lib/api';
import RepoNav from '../components/RepoNav';
import Button from '../components/Button';
import Card from '../components/Card';

const MODES = [
  { id: 'default', label: 'Default' },
  { id: 'interview', label: 'Interview' },
  { id: 'recruiter', label: 'Recruiter' },
  { id: 'security', label: 'Security' },
  { id: 'documentation', label: 'Docs' },
  { id: 'refactor', label: 'Refactor' },
  { id: 'agent', label: 'Agent' },
];

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('default');
  const [streaming, setStreaming] = useState(false);
  const [sessionId, setSessionId] = useState<string>();
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: repoData } = useQuery({
    queryKey: ['repository', id],
    queryFn: () => api.getRepository(id!),
    enabled: !!id,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !id || streaming) return;

    const question = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: question }]);
    setStreaming(true);

    try {
      let assistantContent = '';
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

      for await (const chunk of api.chatStream(question, id, mode, sessionId)) {
        assistantContent += chunk;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: 'assistant', content: assistantContent };
          return updated;
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chat failed';
      setMessages((prev) => {
        const updated = [...prev];
        if (updated[updated.length - 1]?.role === 'assistant' && !updated[updated.length - 1].content) {
          updated[updated.length - 1] = { role: 'assistant', content: `Error: ${msg}` };
        } else {
          updated.push({ role: 'assistant', content: `Error: ${msg}` });
        }
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  };

  const repo = repoData?.repository;
  const isReady = repo?.status === 'ready';

  return (
    <div>
      <RepoNav />

      {!isReady && (
        <Card className="mb-6 border-amber-800 bg-amber-950/30 text-amber-300">
          Repository must finish indexing before chat is available.
        </Card>
      )}

      <div className="flex flex-wrap gap-2 mb-4">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
              mode === m.id
                ? 'bg-brand-600 border-brand-500 text-white'
                : 'border-slate-700 text-slate-400 hover:border-slate-600'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col h-[calc(100vh-320px)] min-h-[400px]">
        <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
          {messages.length === 0 && (
            <Card className="text-center py-12">
              <Bot className="w-12 h-12 text-brand-400 mx-auto mb-4" />
              <h3 className="font-semibold text-lg">Ask anything about this codebase</h3>
              <p className="text-slate-400 mt-2 text-sm max-w-md mx-auto">
                Try: &quot;How does authentication work?&quot; or &quot;Explain the main entry point&quot;
              </p>
            </Card>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}
              <div
                className={`max-w-[80%] rounded-xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-900 border border-slate-800'
                }`}
              >
                {msg.role === 'assistant' ? (
                  <div className="markdown-body text-sm">
                    <ReactMarkdown>{msg.content || '...'}</ReactMarkdown>
                  </div>
                ) : (
                  <p className="text-sm">{msg.content}</p>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isReady ? 'Ask about the codebase...' : 'Waiting for indexing...'}
            disabled={!isReady || streaming}
            className="flex-1 px-4 py-3 bg-slate-900 border border-slate-700 rounded-xl focus:outline-none focus:border-brand-500 disabled:opacity-50"
          />
          <Button type="submit" disabled={!isReady || streaming || !input.trim()}>
            {streaming ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </Button>
        </form>
      </div>
    </div>
  );
}
