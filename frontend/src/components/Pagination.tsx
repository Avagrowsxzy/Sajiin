interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  label?: string;
}

export function Pagination({ currentPage, totalPages, onPageChange, label = 'halaman' }: PaginationProps) {
  const pages: number[] = [];
  const maxVisible = 5;

  let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  const endPage = Math.min(totalPages, startPage + maxVisible - 1);

  if (endPage - startPage < maxVisible - 1) {
    startPage = Math.max(1, endPage - maxVisible + 1);
  }

  for (let i = startPage; i <= endPage; i++) pages.push(i);

  return (
    <nav className="pagination" aria-label={`Navigasi ${label}`}>
      <button type="button" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1}>
        <span aria-hidden="true">‹</span> Sebelumnya
      </button>

      {startPage > 1 && (
        <>
          <button type="button" onClick={() => onPageChange(1)} aria-label="Halaman 1">
            1
          </button>
          {startPage > 2 && (
            <span style={{ padding: '0 8px' }} aria-hidden="true">
              ...
            </span>
          )}
        </>
      )}

      {pages.map((page) => (
        <button
          type="button"
          key={page}
          onClick={() => onPageChange(page)}
          className={currentPage === page ? 'active' : ''}
          aria-label={`Halaman ${page}`}
          aria-current={currentPage === page ? 'page' : undefined}
        >
          {page}
        </button>
      ))}

      {endPage < totalPages && (
        <>
          {endPage < totalPages - 1 && (
            <span style={{ padding: '0 8px' }} aria-hidden="true">
              ...
            </span>
          )}
          <button type="button" onClick={() => onPageChange(totalPages)} aria-label={`Halaman ${totalPages}`}>
            {totalPages}
          </button>
        </>
      )}

      <button type="button" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages}>
        Selanjutnya <span aria-hidden="true">›</span>
      </button>
    </nav>
  );
}
