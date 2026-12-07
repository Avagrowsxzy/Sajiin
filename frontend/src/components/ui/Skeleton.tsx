interface SkeletonProps {
  variant?: 'text' | 'card' | 'stat' | 'queue';
  count?: number;
}

export function Skeleton({ variant = 'text', count = 1 }: SkeletonProps) {
  if (variant === 'stat') {
    return (
      <div className="ksr-stat-skeleton">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="ksr-stat-skeleton-item">
            <div className="ksr-skeleton-icon" />
            <div className="ksr-skeleton-body">
              <div className="ksr-skeleton-label" />
              <div className="ksr-skeleton-value" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'queue') {
    return (
      <div className="ksr-queue-skeleton">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="ksr-queue-skeleton-item">
            <div className="ksr-skeleton-row">
              <div className="ksr-skeleton-code" />
              <div className="ksr-skeleton-badge" />
            </div>
            <div className="ksr-skeleton-row">
              <div className="ksr-skeleton-avatar" />
              <div className="ksr-skeleton-customer">
                <div className="ksr-skeleton-name" />
                <div className="ksr-skeleton-handle" />
              </div>
            </div>
            <div className="ksr-skeleton-items" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className="ksr-panel-skeleton">
        <div className="ksr-skeleton-heading" />
        <div className="ksr-skeleton-text" />
        <div className="ksr-skeleton-text ksr-skeleton-text--short" />
      </div>
    );
  }

  return (
    <div
      className="ksr-skeleton-text"
      style={{ width: '100%', height: '1rem' }}
    />
  );
}
