import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type ExpandingSearchDockProps = {
  onSearch?: (query: string) => void;
  placeholder?: string;
  resetKey?: number;
};

export function ExpandingSearchDock({
  onSearch,
  placeholder = 'Cari menu...',
  resetKey = 0,
}: ExpandingSearchDockProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const reduceMotion = useReducedMotion();
  const lastQueryRef = useRef('');
  const onSearchRef = useRef(onSearch);
  const timerRef = useRef<number | null>(null);

  onSearchRef.current = onSearch;

  const emitSearch = (next: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (next !== lastQueryRef.current) {
      lastQueryRef.current = next;
      onSearchRef.current?.(next);
    }
  };

  useEffect(() => {
    if (resetKey === 0) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    lastQueryRef.current = '';
    setQuery('');
  }, [resetKey]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === lastQueryRef.current) return undefined;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (trimmed !== lastQueryRef.current) {
        lastQueryRef.current = trimmed;
        onSearchRef.current?.(trimmed);
      }
    }, 250);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [query]);

  const handleExpand = () => setIsExpanded(true);

  const handleCollapse = () => {
    setIsExpanded(false);
    setQuery('');
    emitSearch('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    emitSearch(query.trim());
  };

  return (
    <div className="expanding-search-dock">
      <AnimatePresence mode="wait">
        {!isExpanded ? (
          <motion.button
            key="icon"
            type="button"
            initial={reduceMotion ? false : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={reduceMotion ? undefined : { scale: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : undefined}
            onClick={handleExpand}
            className="search-dock-trigger"
            aria-label="Buka pencarian"
          >
            <Search size={20} aria-hidden="true" />
          </motion.button>
        ) : (
          <motion.form
            key="input"
            initial={reduceMotion ? false : { width: 48, opacity: 0 }}
            animate={{ width: 'min(320px, 100%)', opacity: 1 }}
            exit={reduceMotion ? undefined : { width: 48, opacity: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: 'spring', stiffness: 300, damping: 30 }
            }
            onSubmit={handleSubmit}
            className="search-dock-form"
          >
            <div className="search-dock-input-wrap">
              <Search size={18} className="search-dock-icon" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    handleCollapse();
                  }
                }}
                placeholder={placeholder}
                autoFocus
                className="search-dock-input"
                aria-label="Cari menu"
              />
              <motion.button
                type="button"
                onClick={handleCollapse}
                initial={reduceMotion ? false : { scale: 0 }}
                animate={{ scale: 1 }}
                whileHover={reduceMotion ? undefined : { scale: 1.08 }}
                whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                className="search-dock-close"
                aria-label="Tutup pencarian"
              >
                <X size={16} aria-hidden="true" />
              </motion.button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
