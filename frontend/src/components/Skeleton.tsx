/**
 * Placeholder saat memuat. Lebih baik dari spinner full-page karena
 * tidak menimbulkan layout shift saat data datang.
 */
export function Skeleton({ rows = 5, variant = 'row' }: { rows?: number; variant?: 'row' | 'card' }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className={`skeleton ${variant === 'card' ? 'skeleton-card' : 'skeleton-row'}`} />
      ))}
    </div>
  );
}
