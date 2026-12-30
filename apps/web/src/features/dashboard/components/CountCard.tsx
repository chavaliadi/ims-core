import { Link } from 'react-router';

export type CountCardTone = 'indigo' | 'yellow' | 'cyan' | 'green';

export interface CountCardProps {
  label: string;
  ownDivision: number;
  total: number;
  tone: CountCardTone;
  to: string;
}

const WAVE_CONFIG: Record<CountCardTone, { color: string; path: string }> = {
  indigo: {
    color: 'var(--color-wave-indigo)',
    path: 'M0,36 C18,35 32,20 48,18 C64,16 74,23 88,18 C104,12 114,6 128,15 C140,22 152,22 164,28 C176,34 190,35 200,36 Z',
  },
  yellow: {
    color: 'var(--color-wave-yellow)',
    path: 'M0,36 C16,32 30,19 48,20 C68,21 78,24 98,17 C118,10 130,20 148,17 C168,14 182,25 200,36 Z',
  },
  cyan: {
    color: 'var(--color-wave-cyan)',
    path: 'M0,36 C14,22 26,18 42,24 C56,28 66,8 82,12 C98,16 110,24 128,20 C146,16 164,12 184,26 C192,31 196,34 200,36 Z',
  },
  green: {
    color: 'var(--color-wave-green)',
    path: 'M0,36 C16,28 30,16 48,19 C64,22 76,6 96,10 C114,14 126,20 144,17 C164,14 182,24 200,36 Z',
  },
};

function CardIcon({ tone }: { tone: CountCardTone }) {
  if (tone === 'indigo') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="1.5" y="2.5" width="13" height="2.2" rx="0.5" />
        <rect x="1.5" y="6.9" width="13" height="2.2" rx="0.5" />
        <rect x="1.5" y="11.3" width="13" height="2.2" rx="0.5" />
      </svg>
    );
  }
  if (tone === 'yellow') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M9.5 1.5L3.5 9H8l-1.5 5.5 6-7.5H8l1.5-5.5z" />
      </svg>
    );
  }
  if (tone === 'cyan') {
    return (
      <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="2" width="12" height="12" rx="1.5" />
        <rect x="4.5" y="8" width="1.6" height="4" fill="#ffffff" />
        <rect x="7.2" y="5" width="1.6" height="7" fill="#ffffff" />
        <rect x="9.9" y="7" width="1.6" height="5" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="8" cy="5.2" r="2.8" />
      <path d="M2.5 13.8c0-2.8 2.4-4.6 5.5-4.6s5.5 1.8 5.5 4.6" />
    </svg>
  );
}

export function CountCard({ label, ownDivision, total, tone, to }: CountCardProps) {
  const wave = WAVE_CONFIG[tone];

  return (
    <Link
      to={to}
      className="kpi-card"
      aria-label={`${label}: ${ownDivision} in own division, ${total} total`}
    >
      <div className="kpi-top">
        <span className="kpi-label-row">
          <CardIcon tone={tone} />
          <span>{label}</span>
        </span>
        <div className="kpi-counts">
          <span className="kpi-number tabular" title="Own division">
            {ownDivision}
          </span>
          <span className="kpi-number tabular" title="All divisions total">
            {total}
          </span>
        </div>
      </div>

      <svg
        className="kpi-wave"
        viewBox="0 0 200 36"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d={wave.path} fill={wave.color} />
      </svg>
    </Link>
  );
}
