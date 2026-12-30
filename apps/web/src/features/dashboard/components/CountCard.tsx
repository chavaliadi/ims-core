import { Link } from 'react-router';

export interface CountCardProps {
  label: string;
  ownDivision: number;
  total: number;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  to: string;
}

export function CountCard({ label, ownDivision, total, tone, to }: CountCardProps) {
  return (
    <Link to={to} className={`kpi-card tone-${tone}`} style={{ textDecoration: 'none' }}>
      <span className="kpi-label">{label}</span>
      <div className="kpi-numbers">
        <span className="kpi-total tabular">{total}</span>
        <span className="kpi-own tabular">Own division: {ownDivision}</span>
      </div>
    </Link>
  );
}
