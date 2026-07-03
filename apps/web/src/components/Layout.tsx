import { Outlet, Link, useLocation } from 'react-router-dom';
import { Brain, Github, Sparkles } from 'lucide-react';
import clsx from 'clsx';

export default function Layout() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-lg shadow-brand-500/20">
              <Brain className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight group-hover:text-brand-300 transition-colors">
                CodeAtlas AI
              </div>
              <div className="text-xs text-slate-500 hidden sm:block">
                Software Intelligence Platform
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-white transition-colors"
            >
              <Github className="w-5 h-5" />
            </a>
          </div>
        </div>
      </header>

      <main className={clsx('flex-1', isHome ? '' : 'max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8')}>
        <Outlet />
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-sm text-slate-500">
        <div className="flex items-center justify-center gap-2">
          <Sparkles className="w-4 h-4 text-brand-400" />
          Built with AST-aware indexing, hybrid search, and knowledge graphs
        </div>
      </footer>
    </div>
  );
}
