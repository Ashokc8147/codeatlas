import clsx from 'clsx';

interface CardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}

export default function Card({ title, subtitle, children, className }: CardProps) {
  return (
    <div className={clsx('bg-slate-900/50 border border-slate-800 rounded-xl p-6', className)}>
      {(title || subtitle) && (
        <div className="mb-4">
          {title && <h3 className="font-semibold text-lg">{title}</h3>}
          {subtitle && <p className="text-sm text-slate-400 mt-1">{subtitle}</p>}
        </div>
      )}
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  color = 'brand',
}: {
  label: string;
  value: string | number;
  sub?: string;
  color?: 'brand' | 'emerald' | 'amber' | 'red';
}) {
  const colors = {
    brand: 'text-brand-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    red: 'text-red-400',
  };

  return (
    <Card>
      <div className="text-sm text-slate-400">{label}</div>
      <div className={clsx('text-3xl font-bold mt-1', colors[color])}>{value}</div>
      {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
    </Card>
  );
}
