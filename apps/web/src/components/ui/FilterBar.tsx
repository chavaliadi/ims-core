import type { ReactNode } from 'react';

export interface FilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export interface FilterBarProps {
  chips?: FilterChip[];
  onClearAll?: () => void;
  left?: ReactNode;
  right?: ReactNode;
}

export function FilterBar({ chips = [], onClearAll, left, right }: FilterBarProps) {
  return (
    <div className="filter-bar">
      <div className="filter-group">
        {left}
        {chips.map((chip) => (
          <span key={chip.key} className="filter-chip">
            {chip.label}
            <button
              type="button"
              onClick={chip.onRemove}
              aria-label={`Remove filter ${chip.label}`}
            >
              ×
            </button>
          </span>
        ))}
        {chips.length > 0 && onClearAll ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClearAll}>
            Clear all
          </button>
        ) : null}
      </div>
      {right ? <div className="filter-group">{right}</div> : null}
    </div>
  );
}
