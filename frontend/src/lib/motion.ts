import type { Transition, Variants } from 'framer-motion';

/**
 * Kurva easing standar Sajiin.
 * Dipakai di semua animasi supaya gerak terasa satu keluarga (bukan campur-campur).
 */
export const EASE = [0.22, 1, 0.36, 1] as const;

export const springSoft: Transition = { type: 'spring', stiffness: 260, damping: 28 };
export const springSnappy: Transition = { type: 'spring', stiffness: 420, damping: 32 };

/** Elemen masuk: naik sedikit + fade. Basis dari hampir semua reveal. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.4, ease: EASE } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.35, ease: EASE } },
};

/** Container yang mengurutkan anak-anaknya (stagger). */
export const staggerContainer = (stagger = 0.06, delayChildren = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren } },
});

/** Item di dalam staggerContainer. */
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
};

/** Transisi antar halaman di dalam RoleShell. */
export const pageTransition: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.18, ease: EASE } },
};

/** Baris tabel: masuk berurutan, tapi dibatasi supaya tabel besar tidak berat. */
export const rowStagger = (index: number): Variants => ({
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.32, ease: EASE, delay: Math.min(index, 12) * 0.03 },
  },
});
