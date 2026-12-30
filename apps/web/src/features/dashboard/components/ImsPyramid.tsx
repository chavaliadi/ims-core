import type { PyramidBucketDto } from '@ims/shared';

export function ImsPyramid({ buckets }: { buckets: PyramidBucketDto[] }) {
  return (
    <div className="pyramid-stack" role="list" aria-label="IMS Document Pyramid">
      {buckets.map((bucket) => (
        <div
          key={bucket.level}
          role="listitem"
          className={`pyramid-tier pyramid-tier-${bucket.level}`}
        >
          <span>
            L{bucket.level}. {bucket.label}
          </span>
          <span className="tabular">{bucket.count}</span>
        </div>
      ))}
    </div>
  );
}
