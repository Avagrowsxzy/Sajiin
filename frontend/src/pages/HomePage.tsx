import { useEffect, useRef } from 'react';
import { MenuPage } from './user/MenuPage';
import { HeroCrowd } from '../components/HeroCrowd';
import HalftoneWordmarkFooter from '../components/ui/halftone-wordmark-footer';

/**
 * Zoom kamera ke kata "Rasa enak" saat scroll, lalu katalog muncul.
 * Hero di-pin (sticky) selama track di-scroll. Titik fokus diambil dari baseline
 * rect kata (diukur saat transform identity), jadi skala tidak self-referential.
 * Hook juga men-set `--hero-dark` (0/1) di <html> untuk membuat navbar berubah
 * gelap saat menyelam ke tinta dan saat katalog gelap berada di bawah bar.
 */
function useHeroZoom() {
  const trackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const pin = pinRef.current;
    if (!track || !pin) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacer = track.querySelector<HTMLElement>('.hero-zoom-spacer');
    // Zoom hanya kata "Rasa enak" (bukan koma di sebelahnya, yang di-fade terpisah).
    const wrap = pin.querySelector<HTMLElement>('.hero-zoom-word');
    const letter = pin.querySelector<HTMLElement>('.hero-zoom-letter');
    const catalog = document.getElementById('catalog');
    const root = document.documentElement;

    let raf = 0;
    let base: { w: number; h: number; cx: number; cy: number; ox: number; oy: number } | null = null;

    // Baseline: ukuran huruf target, pusatnya di viewport, dan pusat lokal di dalam wrapper.
    const measure = (w: HTMLElement, l: HTMLElement) => {
      w.style.transform = '';
      w.style.transformOrigin = '';
      const wr = w.getBoundingClientRect();
      const lr = l.getBoundingClientRect();
      return {
        w: Math.max(lr.width, 1),
        h: Math.max(lr.height, 1),
        cx: lr.left + lr.width / 2,
        cy: lr.top + lr.height / 2,
        ox: lr.left + lr.width / 2 - wr.left,
        oy: lr.top + lr.height / 2 - wr.top,
      };
    };

    const apply = () => {
      raf = 0;

      // --hero-dark: 0 = bar terang (hero atas), 1 = bar gelap (tinta dive / katalog
      // gelap). Sengaja di-step, bukan di-fade: teks dan bar berganti serentak,
      // jadi tidak ada keadaan teks abu-abu di atas bar abu-abu (kontras aman).
      const catTop = catalog ? catalog.getBoundingClientRect().top : Number.POSITIVE_INFINITY;
      const catInk = Math.min(1, Math.max(0, (72 - catTop) / 90));

      let diveInk = 0;
      if (!reduced && spacer && wrap && letter) {
        const span = spacer.offsetHeight || 1;
        const trackTop = track.getBoundingClientRect().top + window.scrollY;
        // 0.85: zoom penuh sedikit sebelum pin lepas, beri jeda menatap kata.
        const p = Math.min(1, Math.max(0, (window.scrollY - trackTop) / (span * 0.85)));

        if (p <= 0.001) {
          wrap.style.transform = '';
          wrap.style.transformOrigin = '';
          pin.style.setProperty('--zoom-fade', '0');
          pin.style.setProperty('--zoom-hide', '0');
          pin.style.setProperty('--zoom-ink', '0');
        } else {
          if (!base) base = measure(wrap, letter);

          const vw = window.innerWidth;
          const vh = window.innerHeight;
          // Kamera menyelam ke huruf target: huruf itu membesar sampai jauh melewati
          // viewport, jadi rasanya benar-benar masuk ke dalam hurufnya.
          const focus = Math.min((vw * 1.8) / base.w, (vh * 1.8) / base.h);
          const eased = p ** 3; // easeIn: menyelam makin cepat, bukan mengerem di akhir
          const scale = 1 + (focus - 1) * eased;

          // Pan di-ease bersama skala: kamera mengarah ke huruf lalu menukik, tidak melompat.
          const tx = (vw / 2 - base.cx) * eased;
          const ty = (vh / 2 - base.cy) * eased;

          wrap.style.transformOrigin = `${base.ox}px ${base.oy}px`;
          wrap.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;

          // Crowd dan bilah ajakan meredup lebih dulu; teks pendukung meredup paling awal.
          const fade = Math.min(1, Math.max(0, (p - 0.08) / 0.5));
          const hide = Math.min(1, Math.max(0, p / 0.3));
          // Tinta huruf menutup layar penuh di ujung dive: jaminan warna seragam
          // walau tepi huruf di-zoom sampai keluar viewport.
          const ink = Math.min(1, Math.max(0, (p - 0.6) / 0.4));
          pin.style.setProperty('--zoom-fade', fade.toFixed(3));
          pin.style.setProperty('--zoom-hide', hide.toFixed(3));
          pin.style.setProperty('--zoom-ink', ink.toFixed(3));
          diveInk = ink;
        }
      }

      root.style.setProperty('--hero-dark', Math.max(diveInk, catInk) >= 0.65 ? '1' : '0');
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    const resize = () => {
      base = null;
      schedule();
    };

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', resize);
      if (raf) window.cancelAnimationFrame(raf);
      root.style.removeProperty('--hero-dark');
    };
  }, []);

  return { trackRef, pinRef };
}

export function HomePage() {
  const { trackRef, pinRef } = useHeroZoom();

  return (
    <div className="home-page">
      <div className="home-decoration home-decoration-left" aria-hidden="true" />
      <div className="home-decoration home-decoration-right" aria-hidden="true" />
      <div className="home-decoration home-decoration-bottom" aria-hidden="true" />

      <div className="hero-zoom" ref={trackRef}>
        <div className="hero-zoom-pin" ref={pinRef}>
          <HeroCrowd />
          <div className="hero-zoom-ink" aria-hidden="true" />
        </div>
        <div className="hero-zoom-spacer" aria-hidden="true" />
      </div>

      <section className="home-catalog" id="catalog">
        <MenuPage embedded />
      </section>

      <HalftoneWordmarkFooter />
    </div>
  );
}
