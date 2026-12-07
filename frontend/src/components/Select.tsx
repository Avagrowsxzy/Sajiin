import { SelectHTMLAttributes, ReactNode, useId } from 'react';
import { cn } from '../lib/utils';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  children: ReactNode;
}

export function Select({ label, error, id, className, children, ...props }: SelectProps) {
  const generatedId = useId();
  const selectId = id || `select-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` || generatedId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className="form-group ui-field">
      <label htmlFor={selectId} className="form-label">
        {label}
      </label>
      <select
        id={selectId}
        className={cn('form-select', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        {...props}
      >
        {children}
      </select>
      {error && (
        <span className="form-error" id={errorId}>
          {error}
        </span>
      )}
    </div>
  );
}
