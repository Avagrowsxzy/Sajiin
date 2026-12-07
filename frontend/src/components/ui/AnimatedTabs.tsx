import { KeyboardEvent, ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface TabItem {
  id: string;
  label: ReactNode;
}

interface AnimatedTabsProps {
  items: TabItem[];
  active: string;
  onChange: (id: string) => void;
  /** Label untuk screen reader, mis. "Menu dan kategori". */
  label: string;
}

/**
 * Tab dengan indikator geser (framer-motion layoutId) + navigasi panah keyboard
 * sesuai pola ARIA tabs. Sebelumnya tombol tab polos tanpa role, aria-selected,
 * maupun dukungan panah.
 */
export function AnimatedTabs({ items, active, onChange, label }: AnimatedTabsProps) {
  const reduceMotion = useReducedMotion();

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = items.length - 1;
    onChange(items[next].id);
    document.getElementById(`tab-${items[next].id}`)?.focus();
  };

  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map((item, index) => {
        const isActive = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={isActive}
            aria-controls={`panel-${item.id}`}
            tabIndex={isActive ? 0 : -1}
            className={`tab-btn ${isActive ? 'active' : ''}`}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.label}
            {isActive &&
              (reduceMotion ? (
                <span className="tab-indicator" aria-hidden="true" />
              ) : (
                <motion.span
                  className="tab-indicator"
                  layoutId="tab-indicator"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              ))}
          </button>
        );
      })}
    </div>
  );
}
