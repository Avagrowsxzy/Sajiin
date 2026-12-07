interface SpinnerProps {
  size?: 'sm' | 'lg';
  center?: boolean;
  label?: string;
}

export function Spinner({ size, center = false, label = 'Memuat data' }: SpinnerProps) {
  const sizeClass = size === 'lg' ? 'spinner-lg' : '';

  if (center) {
    return (
      <div className="loading-center">
        <div className={`spinner ${sizeClass}`} role="status" aria-label={label} />
      </div>
    );
  }

  return <div className={`spinner ${sizeClass}`} role="status" aria-label={label} />;
}
