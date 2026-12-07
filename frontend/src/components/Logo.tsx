interface LogoProps {
  /** Sisi persegi dalam px. Default 38 (ukuran brand mark sidebar). */
  size?: number;
  className?: string;
}

/**
 * Logo resmi Sajiin (`public/logo-sajiin.svg`).
 *
 * Selalu dirender sebagai gambar dekoratif (alt kosong + aria-hidden) karena
 * di setiap pemakaiannya selalu berdampingan dengan teks "Sajiin" yang sudah
 * memberi nama. Dengan begitu screen reader tidak membacanya dua kali.
 */
export function Logo({ size = 38, className }: LogoProps) {
  return (
    <img
      src="/logo-sajiin.svg"
      alt=""
      width={size}
      height={size}
      className={className}
      decoding="async"
      draggable={false}
      aria-hidden="true"
    />
  );
}
