// Halftone wordmark footer: wordmark raksasa dibentuk titik halftone, dipotong
// tepi bawah. Titik bergeser menjauh saat kursor mendekat dan menghangat saat
// tergeser; klik memicu gelombang kejut. Di atasnya ada baris studio, kolom tautan,
// dan tombol kembali ke atas, dipisah garis rambut, semua di atas butiran cetak.
//
// Satu berkas, React saja. Canvas 2D untuk titik dan butiran, tautan berupa <a> asli.

import * as React from 'react';

export interface HalftonePalette {
  /** Latar footer. */
  background: string;
  /** Titik saat diam, dan warna teks. */
  ink: string;
  /** Warna yang dituju titik saat tergeser dari tempatnya. */
  warm: string;
}

export type HalftonePreset = 'night' | 'paper' | 'ember' | 'cobalt' | 'sajiin';

export interface FooterLink {
  label: string;
  href?: string;
}

export interface FooterColumn {
  title: string;
  links: FooterLink[];
}

export interface HalftoneWordmarkFooterProps {
  /** Kata raksasa yang dicetak jadi titik. Huruf kecil terbaca paling baik. */
  wordmark?: string;
  /** Baris studio kiri atas. */
  label?: string;
  /** Baris redup di bawahnya. */
  meta?: string;
  /** Kolom tautan di bagian atas. */
  columns?: FooterColumn[];
  /** Tampilkan tautan kembali ke atas. Menggulir jendela ke 0. Default true. */
  backToTop?: boolean;
  /** Warna awal. Default "sajiin". */
  preset?: HalftonePreset;
  /** Override warna, digabung di atas preset. */
  palette?: { background?: string; ink?: string; warm?: string };
  /** Jarak antar-pusat titik, dalam px CSS. Default 6. */
  dotGap?: number;
  /** Sejauh apa kursor mendorong, dalam px CSS. Default 80. */
  radius?: number;
  /** Seberapa banyak tinggi huruf menggantung di bawah tepi, 0-0.6. Default 0.2. */
  crop?: number;
  /** Butiran cetak di atas semuanya, 0-1. Default 0.5. */
  grain?: number;
  /** Respons kursor dan klik. Default true. */
  interactive?: boolean;
  /** Rupa huruf wordmark. Grotesk tebal paling cocok. */
  fontFamily?: string;
  /** Ketebalan wordmark. Default 800. */
  fontWeight?: number;
  /** Rupa huruf teks kecil. */
  monoFamily?: string;
  /** Tinggi akar. Nilai pasti, bukan persentase. */
  height?: string;
  /** Kelas akar tambahan. */
  className?: string;
}

const PRESETS: { [K in HalftonePreset]: HalftonePalette } = {
  night: { background: '#0c0c0b', ink: '#e9e4da', warm: '#e9762b' },
  paper: { background: '#efebe3', ink: '#17150f', warm: '#c2361c' },
  ember: { background: '#160a06', ink: '#f2c48c', warm: '#ff5a1f' },
  cobalt: { background: '#0d1b4d', ink: '#dfe7ff', warm: '#ffcd3c' },
  // Tinta hangat landing Sajiin: latar = warna huruf hero, titik = krem, aksen = oranye.
  sajiin: { background: '#241b16', ink: '#f7ede2', warm: '#e85d04' },
};

const DEFAULT_COLUMNS: FooterColumn[] = [
  {
    title: 'Halaman',
    links: [
      { label: 'Katalog', href: '#catalog' },
      { label: 'Masuk', href: '/login' },
    ],
  },
];

const SANS_STACK = '"Inter", "Inter Tight", "Helvetica Neue", Arial, system-ui, sans-serif';
const MONO_STACK = '"JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace';

// #region halftone

/** Hex → [r, g, b] 0-255, atau null untuk selain #rgb / #rrggbb. */
function hwfHex(hex: string) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/** Radius titik untuk coverage sel di [0, 1]: area-true, jadi tone tetap rata. */
function hwfRadius(coverage: number, gap: number) {
  const c = coverage < 0 ? 0 : coverage > 1 ? 1 : coverage;
  return Math.sqrt(c) * gap * 0.56;
}

/**
 * Satu langkah pegas titik kembali ke rumah, plus dorongan dari kursor di
 * (px, py) dalam radius r. Mengembalikan [x, y, vx, vy]. Di luar jangkauan
 * kursor, titik yang tergeser selalu menuju rumah dan berhenti.
 */
function hwfStep(
  x: number, y: number, vx: number, vy: number,
  hx: number, hy: number, px: number, py: number, r: number,
) {
  const dx = x - px;
  const dy = y - py;
  const d2 = dx * dx + dy * dy;
  if (r > 0 && d2 < r * r) {
    const d = Math.sqrt(d2) + 0.001;
    const f = (1 - d / r) * 2.6;
    vx += (dx / d) * f;
    vy += (dy / d) * f;
  }
  vx = (vx + (hx - x) * 0.05) * 0.84;
  vy = (vy + (hy - y) * 0.05) * 0.84;
  return [x + vx, y + vy, vx, vy];
}

/** Seberapa hangat titik digambar: 0 di rumah, 1 setelah `span` px atau lebih. */
function hwfWarmth(x: number, y: number, hx: number, hy: number, span: number) {
  const d = Math.hypot(x - hx, y - hy);
  return span > 0 ? Math.min(1, d / span) : 0;
}

/** Ukuran font yang membuat `measured` (lebar di 100px) mengisi `width` pas. */
function hwfFitSize(measured: number, width: number) {
  return measured > 0 ? (width / measured) * 100 : 0;
}
// #endregion

const HWF_CSS = `
.hwf-root {
  position: relative; width: 100%; overflow: hidden; isolation: isolate;
  background: var(--hwf-bg); color: var(--hwf-ink); -webkit-font-smoothing: antialiased;
}
.hwf-root canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; max-width: none; }
.hwf-top {
  position: relative; z-index: 1; display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(auto-fit, minmax(120px, 1fr));
  gap: 24px; padding: clamp(22px, 3.4vw, 40px) clamp(20px, 3.4vw, 44px) 0;
  font-family: var(--hwf-mono); font-size: 10.5px; letter-spacing: .18em; text-transform: uppercase; line-height: 1.75;
}
.hwf-brand strong { display: block; font-weight: 500; }
.hwf-brand span { opacity: .45; }
.hwf-col h3 { margin: 0; font: inherit; opacity: .4; font-weight: 500; }
.hwf-col ul { list-style: none; margin: 0; padding: 0; }
/* Underline lewat text-decoration, bukan background di dasar kotak: garis tetap
   menempel teks walau padding diperbesar untuk target sentuh. */
.hwf-col a, .hwf-up {
  display: inline-block; color: inherit; opacity: .78; background: none; border: 0; padding: 0;
  text-decoration: underline; text-decoration-color: transparent;
  text-underline-offset: 3px; text-decoration-thickness: 1px;
  font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer;
  transition: opacity .25s ease, text-decoration-color .25s ease;
}
.hwf-col a:hover, .hwf-up:hover { opacity: 1; text-decoration-color: currentColor; }
.hwf-col a:focus-visible, .hwf-up:focus-visible { outline: 1px solid currentColor; outline-offset: 3px; opacity: 1; text-decoration-color: currentColor; }
/* Target sentuh >= 44px tanpa menggeser desktop (mouse tetap rapat). */
@media (hover: none), (pointer: coarse) {
  .hwf-col a, .hwf-up { padding: 13px 0; min-height: 44px; }
}
.hwf-rule {
  position: relative; z-index: 1; display: flex; justify-content: flex-end; align-items: center; gap: 16px;
  margin: clamp(18px, 2.6vw, 30px) clamp(20px, 3.4vw, 44px) 0; padding-top: 12px;
  border-top: 0.5px solid color-mix(in srgb, var(--hwf-ink) 16%, transparent);
  font-family: var(--hwf-mono); font-size: 10.5px; letter-spacing: .18em; text-transform: uppercase;
}
.hwf-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 720px) {
  .hwf-top { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); row-gap: 18px; }
  .hwf-brand { grid-column: 1 / -1; }
}
@media (prefers-reduced-motion: reduce) {
  .hwf-col a, .hwf-up { transition: none; }
}
`;

export default function HalftoneWordmarkFooter({
  wordmark = 'sajiin',
  label = 'Sajiin',
  meta = 'Pesan, ambil, santap.',
  columns = DEFAULT_COLUMNS,
  backToTop = true,
  preset = 'sajiin',
  palette,
  dotGap = 6,
  radius = 80,
  crop = 0.2,
  grain = 0.5,
  interactive = true,
  fontFamily = SANS_STACK,
  fontWeight = 800,
  monoFamily = MONO_STACK,
  height = 'clamp(360px, 58vw, 560px)',
  className = '',
}: HalftoneWordmarkFooterProps) {
  const colors = { ...(PRESETS[preset] || PRESETS.night), ...(palette || {}) };
  const rootRef = React.useRef(null as HTMLElement | null);
  const canvasRef = React.useRef(null as HTMLCanvasElement | null);
  const opts = React.useRef({ colors, dotGap, radius, crop, grain, interactive, fontFamily, fontWeight, wordmark });
  opts.current = { colors, dotGap, radius, crop, grain, interactive, fontFamily, fontWeight, wordmark };
  const key = [wordmark, dotGap, crop, grain, fontFamily, fontWeight, colors.background, colors.ink, colors.warm].join('|');

  React.useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let px = -1e5;
    let py = -1e5;
    let raf = 0;
    let visible = true;
    let awake = true;
    let ring = { x: 0, y: 0, t: -1 };
    // Array datar: x, y, vx, vy, hx, hy, r per titik.
    let dots = new Float32Array(0);
    let count = 0;
    let grainTile = null as HTMLCanvasElement | null;
    const ink = hwfHex(opts.current.colors.ink) || [233, 228, 218];
    const warm = hwfHex(opts.current.colors.warm) || [233, 118, 43];

    const layout = () => {
      const o = opts.current;
      const rect = root.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      // Set kata sekali, pada ukuran yang mengisi lebar, di mask 1x.
      const mask = document.createElement('canvas');
      mask.width = w;
      mask.height = h;
      const m = mask.getContext('2d', { willReadFrequently: true });
      if (!m) return;
      const face = o.fontWeight + ' 100px ' + o.fontFamily;
      m.font = face;
      const word = o.wordmark || ' ';
      const fit = hwfFitSize(m.measureText(word).width, w * 1.02);
      m.font = o.fontWeight + ' ' + fit + 'px ' + o.fontFamily;
      const box = m.measureText(word);
      const cap = box.actualBoundingBoxAscent || fit * 0.72;
      const c = Math.max(0, Math.min(0.6, o.crop));
      m.fillStyle = '#000';
      m.textBaseline = 'alphabetic';
      m.fillText(word, (w - box.width) / 2, h + cap * c);
      const img = m.getImageData(0, 0, w, h).data;

      const gap = Math.max(3, o.dotGap);
      const cols = Math.ceil(w / gap);
      const rows = Math.ceil(h / gap);
      const tmp = [];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          // Coverage: rata-rata alpha pada sampel 3x3 dari sel.
          let sum = 0;
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 3; sx++) {
              const x = Math.min(w - 1, Math.floor(gx * gap + ((sx + 0.5) * gap) / 3));
              const y = Math.min(h - 1, Math.floor(gy * gap + ((sy + 0.5) * gap) / 3));
              sum += img[(y * w + x) * 4 + 3];
            }
          }
          const cov = sum / (9 * 255);
          if (cov < 0.06) continue;
          const hx = gx * gap + gap / 2;
          const hy = gy * gap + gap / 2;
          tmp.push(hx, hy, 0, 0, hx, hy, hwfRadius(cov, gap));
        }
      }
      dots = new Float32Array(tmp);
      count = tmp.length / 7;

      // Petak butiran cetak tetap, digambar sekali lalu ditimpa setiap frame.
      grainTile = document.createElement('canvas');
      grainTile.width = 256;
      grainTile.height = 256;
      const g = grainTile.getContext('2d');
      if (g) {
        const id = g.createImageData(256, 256);
        for (let i = 0; i < id.data.length; i += 4) {
          const v = Math.random() * 255;
          id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
          id.data[i + 3] = Math.random() < 0.5 ? 0 : 255;
        }
        g.putImageData(id, 0, 0);
      }
      awake = true;
    };

    const draw = (now: number) => {
      const o = opts.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = o.colors.background;
      ctx.fillRect(0, 0, w, h);

      const r = o.interactive && !reduced ? Math.max(0, o.radius) : 0;
      const ringAge = ring.t < 0 ? 1e9 : now - ring.t;
      const ringR = ringAge * 0.9;
      let moving = false;
      for (let i = 0; i < count; i++) {
        const j = i * 7;
        let x = dots[j];
        let y = dots[j + 1];
        let vx = dots[j + 2];
        let vy = dots[j + 3];
        const hx = dots[j + 4];
        const hy = dots[j + 5];
        if (!reduced) {
          if (ringAge < 900) {
            const dx = hx - ring.x;
            const dy = hy - ring.y;
            const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
            const band = 1 - Math.min(1, Math.abs(d - ringR) / 26);
            if (band > 0) {
              const f = band * 3.2 * (1 - ringAge / 900);
              vx += (dx / d) * f;
              vy += (dy / d) * f;
            }
          }
          const s = hwfStep(x, y, vx, vy, hx, hy, px, py, r);
          x = s[0];
          y = s[1];
          vx = s[2];
          vy = s[3];
          if (Math.abs(vx) + Math.abs(vy) > 0.02 || Math.abs(x - hx) + Math.abs(y - hy) > 0.05) moving = true;
          else {
            x = hx;
            y = hy;
            vx = 0;
            vy = 0;
          }
          dots[j] = x;
          dots[j + 1] = y;
          dots[j + 2] = vx;
          dots[j + 3] = vy;
        }
        const k = hwfWarmth(x, y, hx, hy, 28);
        ctx.fillStyle =
          k > 0.02
            ? 'rgb(' +
              Math.round(ink[0] + (warm[0] - ink[0]) * k) + ',' +
              Math.round(ink[1] + (warm[1] - ink[1]) * k) + ',' +
              Math.round(ink[2] + (warm[2] - ink[2]) * k) + ')'
            : o.colors.ink;
        ctx.beginPath();
        ctx.arc(x, y, dots[j + 6], 0, 6.2832);
        ctx.fill();
      }

      if (grainTile && o.grain > 0) {
        ctx.globalAlpha = Math.min(1, o.grain) * 0.09;
        ctx.globalCompositeOperation = 'overlay';
        const pattern = ctx.createPattern(grainTile, 'repeat');
        if (pattern) {
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, w, h);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      // Tidur setelah semua kembali ke rumah dan tak ada yang mendorong.
      awake = moving || ringAge < 900 || px > -1e4;
    };

    const loop = (now: number) => {
      raf = 0;
      if (!visible) return;
      draw(now);
      if (awake) raf = requestAnimationFrame(loop);
    };
    const wake = () => {
      awake = true;
      if (!raf && visible) raf = requestAnimationFrame(loop);
    };

    const toLocal = (e: PointerEv) => {
      const b = canvas.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    const onMove = (e: PointerEv) => {
      if (!opts.current.interactive) return;
      const p = toLocal(e);
      px = p[0];
      py = p[1];
      wake();
    };
    const onLeave = () => {
      px = -1e5;
      py = -1e5;
      wake();
    };
    const onDown = (e: PointerEv) => {
      if (!opts.current.interactive || reduced) return;
      if ((e.target as HTMLElement).closest('a,button')) return;
      const p = toLocal(e);
      ring = { x: p[0], y: p[1], t: performance.now() };
      wake();
    };

    layout();
    draw(performance.now());
    wake();

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointerdown', onDown);
    const ro = new ResizeObserver(() => {
      layout();
      wake();
    });
    ro.observe(root);
    const io = new IntersectionObserver((entries) => {
      visible = entries[0] ? entries[0].isIntersecting : true;
      if (visible) wake();
    });
    io.observe(root);
    // Font web yang mendarat telat menyetel ulang kata dalam rupa aslinya.
    let alive = true;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!alive) return;
        layout();
        wake();
      });
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown);
    };
  }, [key]);

  const toTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      ref={rootRef}
      className={'hwf-root ' + className}
      style={
        {
          height,
          '--hwf-bg': colors.background,
          '--hwf-ink': colors.ink,
          '--hwf-mono': monoFamily,
        } as React.CSSProperties
      }
    >
      <style>{HWF_CSS}</style>
      <canvas ref={canvasRef} aria-hidden="true" />
      <span className="hwf-sr">{wordmark}</span>
      <div className="hwf-top">
        <div className="hwf-brand">
          <strong>{label}</strong>
          <span>{meta}</span>
        </div>
        {columns.map((col) => (
          <nav className="hwf-col" key={col.title} aria-label={col.title}>
            <h3>{col.title}</h3>
            <ul>
              {col.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href || '#'}>{l.label}</a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="hwf-rule">
        {backToTop ? (
          <button type="button" className="hwf-up" onClick={toTop}>
            Kembali ke atas ↑
          </button>
        ) : null}
      </div>
    </footer>
  );
}

type PointerEv = PointerEvent;
