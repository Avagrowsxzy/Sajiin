import { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { fadeUp, staggerContainer, staggerItem } from '../lib/motion';

/**
 * Reveal saat masuk viewport (scroll reveal).
 *
 * Kalau pengguna memilih "kurangi animasi" di OS (`prefers-reduced-motion`),
 * komponen ini langsung render anaknya tanpa animasi sama sekali — bukan
 * sekadar durasi 0, tapi tidak ada motion yang dijalankan.
 */
export function Reveal({
  children,
  delay = 0,
  className,
  once = true,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  once?: boolean;
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      variants={fadeUp}
      initial="hidden"
      whileInView="show"
      viewport={{ once, margin: '-60px' }}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Grup yang anak-anaknya muncul berurutan (stagger).
 * Pakai `<StaggerItem>` untuk setiap anak.
 */
export function Stagger({
  children,
  className,
  stagger = 0.06,
  delayChildren = 0,
  once = true,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  delayChildren?: number;
  once?: boolean;
}) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      variants={staggerContainer(stagger, delayChildren)}
      initial="hidden"
      whileInView="show"
      viewport={{ once, margin: '-40px' }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div className={className} variants={staggerItem}>
      {children}
    </motion.div>
  );
}
