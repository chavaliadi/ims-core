import type { PyramidBucketDto } from '@ims/shared';

interface TierGeometry {
  level: number;
  points: string;
  color: string;
  lineStartX: number;
  lineY: number;
  displayLabel: string;
  secondLine?: string;
}

const PYRAMID_TIERS: TierGeometry[] = [
  {
    level: 1,
    points: '110,16 130,52 90,52',
    color: '#b88cc8',
    lineStartX: 121,
    lineY: 36,
    displayLabel: 'IMS - Apex Manual',
  },
  {
    level: 2,
    points: '88,56 132,56 154,96 66,96',
    color: '#d62849',
    lineStartX: 143,
    lineY: 76,
    displayLabel: 'Policies',
  },
  {
    level: 3,
    points: '64,100 156,100 180,144 40,144',
    color: '#98bc3f',
    lineStartX: 168,
    lineY: 122,
    displayLabel: 'Procedures',
  },
  {
    level: 4,
    points: '38,148 182,148 208,196 12,196',
    color: '#ffd13b',
    lineStartX: 195,
    lineY: 172,
    displayLabel: 'Work Instruction & Operational',
    secondLine: 'Control Procedures',
  },
  {
    level: 5,
    points: '10,200 210,200 236,248 -16,248',
    color: '#62b3d8',
    lineStartX: 223,
    lineY: 224,
    displayLabel: 'Formats & Records',
  },
];

export function ImsPyramid({ buckets }: { buckets: PyramidBucketDto[] }) {
  const countsByLevel = new Map(buckets.map((bucket) => [bucket.level, bucket.count]));

  return (
    <div className="pyramid-svg-wrap">
      <svg
        className="pyramid-svg"
        viewBox="-24 0 470 262"
        role="img"
        aria-label="IMS Document Pyramid showing five tiers from Apex Manual down to Formats and Records"
      >
        {PYRAMID_TIERS.map((tier) => {
          const count = countsByLevel.get(tier.level) ?? 0;
          return (
            <g key={tier.level}>
              <polygon points={tier.points} fill={tier.color} />
              <line
                x1={tier.lineStartX}
                y1={tier.lineY}
                x2="254"
                y2={tier.lineY}
                stroke="#6b7280"
                strokeWidth="0.9"
              />
              {tier.secondLine ? (
                <text
                  x="260"
                  y={tier.lineY - 4}
                  fill="#4b5563"
                  fontSize="11"
                  fontWeight="400"
                >
                  <tspan x="260" dy="0">
                    {tier.displayLabel}
                  </tspan>
                  <tspan x="260" dy="14">
                    {tier.secondLine} ({count})
                  </tspan>
                </text>
              ) : (
                <text
                  x="260"
                  y={tier.lineY + 4}
                  fill="#4b5563"
                  fontSize="11"
                  fontWeight="400"
                >
                  {tier.displayLabel} ({count})
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
