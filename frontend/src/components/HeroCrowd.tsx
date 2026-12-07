import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';

const heroText = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } },
};

type HairStyle =
  | 'short'
  | 'parted'
  | 'spiky'
  | 'sidecut'
  | 'bun'
  | 'curly'
  | 'bald'
  | 'hijab'
  | 'beanie';

type Outfit = 'shirt' | 'striped' | 'hoodie' | 'jacket' | 'apron';
type Accessory = 'none' | 'glasses' | 'shades' | 'beard' | 'mustache' | 'patch';
type Expression = 'smile' | 'grin' | 'calm' | 'smirk';
type Gaze = 'left' | 'center' | 'right';

interface Person {
  hair: HairStyle;
  outfit: Outfit;
  accessory: Accessory;
  expr: Expression;
  gaze: Gaze;
  hand?: boolean;
}

const INK = '#241b16';
const SKIN = '#fffdf9';
const HALO = '#fffaf3';
const APRON = '#e85d04';

// Daftar pemeran disusun deterministik supaya kerumunan padat dan beragam
// seperti referensi, dengan celemek Sajiin sebagai aksen identitas dapur.
const CAST: Person[] = [
  { hair: 'sidecut', outfit: 'jacket', accessory: 'patch', expr: 'calm', gaze: 'right', hand: true },
  { hair: 'short', outfit: 'hoodie', accessory: 'beard', expr: 'smile', gaze: 'right' },
  { hair: 'bald', outfit: 'jacket', accessory: 'patch', expr: 'grin', gaze: 'center' },
  { hair: 'parted', outfit: 'shirt', accessory: 'none', expr: 'smile', gaze: 'left' },
  { hair: 'parted', outfit: 'shirt', accessory: 'none', expr: 'calm', gaze: 'right' },
  { hair: 'curly', outfit: 'striped', accessory: 'shades', expr: 'smirk', gaze: 'center' },
  { hair: 'bald', outfit: 'striped', accessory: 'mustache', expr: 'calm', gaze: 'left' },
  { hair: 'hijab', outfit: 'shirt', accessory: 'glasses', expr: 'smile', gaze: 'left' },
  { hair: 'spiky', outfit: 'apron', accessory: 'none', expr: 'grin', gaze: 'center' },
  { hair: 'bun', outfit: 'shirt', accessory: 'glasses', expr: 'smile', gaze: 'right' },
  { hair: 'beanie', outfit: 'hoodie', accessory: 'beard', expr: 'calm', gaze: 'left' },
  { hair: 'short', outfit: 'apron', accessory: 'mustache', expr: 'smile', gaze: 'center' },
  { hair: 'curly', outfit: 'jacket', accessory: 'none', expr: 'grin', gaze: 'right' },
  { hair: 'hijab', outfit: 'apron', accessory: 'none', expr: 'smile', gaze: 'center' },
  { hair: 'spiky', outfit: 'striped', accessory: 'glasses', expr: 'smirk', gaze: 'left' },
  { hair: 'parted', outfit: 'hoodie', accessory: 'none', expr: 'smile', gaze: 'center', hand: true },
  { hair: 'bald', outfit: 'shirt', accessory: 'glasses', expr: 'calm', gaze: 'right' },
  { hair: 'bun', outfit: 'jacket', accessory: 'shades', expr: 'smirk', gaze: 'center' },
  { hair: 'sidecut', outfit: 'striped', accessory: 'none', expr: 'grin', gaze: 'left' },
  { hair: 'short', outfit: 'shirt', accessory: 'beard', expr: 'smile', gaze: 'center' },
  { hair: 'beanie', outfit: 'apron', accessory: 'none', expr: 'smile', gaze: 'right' },
  { hair: 'curly', outfit: 'hoodie', accessory: 'mustache', expr: 'calm', gaze: 'left' },
];

function HairBack({ hair }: { hair: HairStyle }) {
  switch (hair) {
    case 'parted':
      return (
        <path
          d="M24 62c0-23 15-38 36-38s36 15 36 38v40c0 7-4 11-10 11H34c-6 0-10-4-10-11z"
          fill={INK}
        />
      );
    case 'hijab':
      return (
        <path
          d="M60 18c-22 0-36 16-36 38v44c0 9 7 15 16 15h40c9 0 16-6 16-15V56c0-22-14-38-36-38z"
          fill={INK}
        />
      );
    case 'bun':
      return (
        <>
          <circle cx="60" cy="21" r="13" fill={INK} />
          <path d="M27 60c0-20 14-34 33-34s33 14 33 34v18H27z" fill={INK} />
        </>
      );
    case 'curly':
      return (
        <g fill={INK}>
          <circle cx="30" cy="48" r="12" />
          <circle cx="42" cy="33" r="13" />
          <circle cx="60" cy="26" r="14" />
          <circle cx="78" cy="33" r="13" />
          <circle cx="90" cy="48" r="12" />
          <circle cx="28" cy="64" r="9" />
          <circle cx="92" cy="64" r="9" />
        </g>
      );
    case 'spiky':
      return (
        <path
          d="M27 58l-4-14 11 4-2-17 13 7 6-16 11 11 12-12 5 16 14-5-3 15 9-1-6 14z"
          fill={INK}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
    case 'sidecut':
      return (
        <path
          d="M32 52c-2-18 8-30 28-30 16 0 28 8 30 24l2 14H31z"
          fill={INK}
        />
      );
    case 'beanie':
      return (
        <path
          d="M27 54c0-21 14-34 33-34s33 13 33 34z"
          fill={INK}
        />
      );
    case 'bald':
      return (
        <g fill={INK}>
          <circle cx="29" cy="54" r="7" />
          <circle cx="91" cy="54" r="7" />
        </g>
      );
    default: // short
      return (
        <path
          d="M28 58c0-20 13-33 32-33s32 13 32 33v12H28z"
          fill={INK}
        />
      );
  }
}

function HairFront({ hair }: { hair: HairStyle }) {
  switch (hair) {
    case 'parted':
      return (
        <path
          d="M30 56c2-18 14-28 30-28s28 10 30 28c-9-4-20-12-30-22-10 10-21 18-30 22z"
          fill={INK}
        />
      );
    case 'hijab':
      return (
        <path
          d="M28 56c0-19 14-32 32-32s32 13 32 32v34c0 9-4 15-10 18H38c-6-3-10-9-10-18z"
          fill="none"
          stroke={INK}
          strokeWidth="4"
        />
      );
    case 'beanie':
      return (
        <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
          <rect x="26" y="42" width="68" height="14" rx="7" fill={SKIN} />
          <path d="M40 43v12M53 43v12M67 43v12M80 43v12" strokeWidth="2.5" />
        </g>
      );
    case 'bun':
    case 'short':
      return (
        <path
          d="M30 55c3-16 14-25 30-25s27 9 30 25c-8-7-18-10-30-10s-22 3-30 10z"
          fill={INK}
        />
      );
    case 'sidecut':
      return (
        <path
          d="M31 48c6-12 18-16 32-16 12 0 22 4 27 12-9-3-20-5-31-4-11 1-20 4-28 8z"
          fill={INK}
        />
      );
    case 'bald':
      return (
        <path
          d="M44 37c4-3 10-5 16-5"
          fill="none"
          stroke={INK}
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.45"
        />
      );
    default:
      return null;
  }
}

function OutfitShape({ outfit, clipId }: { outfit: Outfit; clipId: string }) {
  const torso = 'M6 164c0-32 16-49 54-49s54 17 54 49z';
  switch (outfit) {
    case 'striped':
      return (
        <g>
          <defs>
            <clipPath id={clipId}>
              <path d={torso} />
            </clipPath>
          </defs>
          <path d={torso} fill={SKIN} />
          <g clipPath={`url(#${clipId})`} stroke={INK} strokeWidth="5.5">
            <path d="M4 126h112M4 139h112M4 152h112" />
          </g>
          <path d={torso} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        </g>
      );
    case 'hoodie':
      return (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
          <path d={torso} fill={SKIN} />
          <path d="M35 116c5 8 15 13 25 13s20-5 25-13c-6-6-15-9-25-9s-19 3-25 9z" fill={SKIN} />
          <path d="M51 129v20M69 129v20" fill="none" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'jacket':
      return (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
          <path d={torso} fill={INK} />
          <path d="M45 115l15 49 15-49z" fill={SKIN} />
          <path d="M40 116l9 18-6 6 8 24M80 116l-9 18 6 6-8 24" fill="none" stroke={SKIN} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      );
    case 'apron':
      return (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
          <path d={torso} fill={SKIN} />
          <path d="M38 122c-3 14-3 28 0 42h44c3-14 3-28 0-42-7 4-15 6-22 6s-15-2-22-6z" fill={APRON} />
          <path d="M42 122c-2-6 0-11 4-13M78 122c2-6 0-11-4-13" fill="none" strokeLinecap="round" />
        </g>
      );
    default: // open-collar shirt berkancing seperti referensi
      return (
        <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
          <path d={torso} fill={SKIN} />
          <path d="M44 115l10 15 6-6 6 6 10-15" fill="none" strokeLinecap="round" />
          <path d="M60 124v40" fill="none" strokeWidth="3" strokeLinecap="round" />
          <circle cx="55" cy="136" r="2.2" fill={INK} stroke="none" />
          <circle cx="55" cy="149" r="2.2" fill={INK} stroke="none" />
        </g>
      );
  }
}

function MouthShape({ expr }: { expr: Expression }) {
  switch (expr) {
    case 'grin':
      return (
        <g stroke={INK} strokeWidth="2.8" strokeLinejoin="round">
          <path d="M46 72c4 10 24 10 28 0-9-2-19-2-28 0z" fill={SKIN} />
          <path d="M54 72v6M60 71v8M66 72v6" strokeWidth="2.2" />
        </g>
      );
    case 'smirk':
      return <path d="M53 75c5 2 11 0 14-4" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />;
    case 'calm':
      return <path d="M53 75c4 1.5 10 1 14 0" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />;
    default:
      return <path d="M51 73c4 4.5 14 4.5 18 0" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />;
  }
}

function Bust({ person, idIndex }: { person: Person; idIndex: number }) {
  const { hair, outfit, accessory, expr, gaze, hand } = person;
  const eyeShift = gaze === 'left' ? -2.2 : gaze === 'right' ? 2.2 : 0;
  const noseDir = gaze === 'left' ? -2 : 2;
  const clipId = `crowd-stripe-${idIndex}`;

  return (
    <svg viewBox="0 0 120 164" className="crowd-bust" aria-hidden="true" preserveAspectRatio="xMidYMax meet">
      {/* Lapisan halo krem luar agar tiap karakter terpisah tegas saat menumpuk rapat */}
      <g
        fill={HALO}
        stroke={HALO}
        strokeWidth="12"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M6 164c0-32 16-49 54-49s54 17 54 49z" />
        <ellipse cx="60" cy="64" rx="30" ry="34" />
        <HairBack hair={hair} />
      </g>

      {/* Rambut belakang */}
      <HairBack hair={hair} />

      {/* Telinga, leher, dan wajah */}
      <g stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <circle cx="30" cy="66" r="6" fill={SKIN} />
        <circle cx="90" cy="66" r="6" fill={SKIN} />
        <path d="M50 96h20v23H50z" fill={SKIN} />
        <ellipse cx="60" cy="64" rx="29" ry="33" fill={SKIN} />
      </g>

      {/* Poni / penutup kepala depan */}
      <HairFront hair={hair} />

      {/* Alis, mata, hidung, ekspresi mulut */}
      <g stroke={INK} strokeLinecap="round" fill="none">
        <path d="M43 50q5-3 10 0" strokeWidth="2.8" />
        <path d="M67 50q5-3 10 0" strokeWidth="2.8" />
        <circle cx={49 + eyeShift} cy="60" r="2.6" fill={INK} stroke="none" />
        <circle cx={71 + eyeShift} cy="60" r="2.6" fill={INK} stroke="none" />
        <path d={`M${60 + eyeShift * 0.4} 58v9l${noseDir} 1`} strokeWidth="2.8" strokeLinejoin="round" />
      </g>

      <MouthShape expr={expr} />

      {/* Aksesoris */}
      {accessory === 'glasses' && (
        <g fill="none" stroke={INK} strokeWidth="3">
          <circle cx="49" cy="60" r="9.5" />
          <circle cx="71" cy="60" r="9.5" />
          <path d="M58.5 60h3M39.5 58l-8-3M80.5 58l8-3" />
        </g>
      )}
      {accessory === 'shades' && (
        <g stroke={INK} strokeWidth="3">
          <rect x="38" y="52" width="19" height="14" rx="4" fill={INK} />
          <rect x="63" y="52" width="19" height="14" rx="4" fill={INK} />
          <path d="M57 57h6M38 56l-7-3M82 56l7-3" fill="none" />
        </g>
      )}
      {accessory === 'beard' && (
        <path
          d="M34 66c0 20 12 32 26 32s26-12 26-32c-4 13-13 19-26 19s-22-6-26-19z"
          fill={INK}
        />
      )}
      {accessory === 'mustache' && (
        <path
          d="M47 71c4-5 8-3 13 0 5-3 9-5 13 0-4 3-8 4-13 3-5 1-9 0-13-3z"
          fill={INK}
        />
      )}
      {accessory === 'patch' && (
        <>
          <circle cx="71" cy="60" r="8.5" fill={INK} />
          <path d="M71 52l5-15M79 60h10" stroke={INK} strokeWidth="3" />
        </>
      )}

      {/* Baju / bahu */}
      <OutfitShape outfit={outfit} clipId={clipId} />

      {/* Tangan kecil menyapa pada sebagian karakter */}
      {hand && (
        <g stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 152l-6-22c-1-4 4-6 6-2l4 10" fill={SKIN} />
          <path d="M10 130l4-9c1-3 5-2 4 2l-2 9" fill={SKIN} />
        </g>
      )}
    </svg>
  );
}

// Engine kerumunan: kedalaman 0 (jauh) -> 1 (dekat).
// Karakter jauh lebih kecil, berada lebih tinggi (bottom besar), dan bergerak lambat;
// karakter dekat lebih besar, berada di garis bawah, dan z-index lebih tinggi.
interface CrowdMember extends Person {
  depth: number; // 0..1
  baseX: number; // posisi vw relatif pusat (-56..+56)
}

const BUILD_CROWD = (count: number): CrowdMember[] => {
  // Bangun 3 lapisan kedalaman yang masing-masing tersebar merata dari kiri ke kanan
  // supaya tidak membentuk antrean diagonal seperti PRNG linier.
  const bands = [
    { share: 0.36, dMin: 0.08, dMax: 0.34 }, // baris belakang (kecil, atas)
    { share: 0.34, dMin: 0.38, dMax: 0.68 }, // baris tengah
    { share: 0.30, dMin: 0.72, dMax: 1.00 }, // baris depan (besar, bawah)
  ];

  // LCG berantai agar angka pseudo-acak tidak berkorelasi dengan indeks x.
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const members: CrowdMember[] = [];
  let castCursor = 0;

  bands.forEach((band, bIdx) => {
    const n = bIdx === bands.length - 1
      ? count - members.length
      : Math.round(count * band.share);
    for (let j = 0; j < n; j++) {
      const rDepth = nextRand();
      const rJitter = nextRand();
      const rCast = Math.floor(nextRand() * CAST.length);
      const cast = CAST[(castCursor + rCast) % CAST.length];
      castCursor += 3;

      const spanStep = n > 1 ? j / (n - 1) : 0.5;
      // Geser sedikit fase antar lapisan agar tidak sejajar vertikal satu sama lain.
      const phaseOffset = (bIdx - 1) * 3.5;
      const baseX = -56 + spanStep * 112 + phaseOffset + (rJitter - 0.5) * 7;

      members.push({
        ...cast,
        depth: band.dMin + rDepth * (band.dMax - band.dMin),
        baseX: Math.max(-59, Math.min(59, baseX)),
      });
    }
  });

  return members.sort((a, b) => a.depth - b.depth);
};

const MENU_WORDS = ['Nasi Goreng', 'Ayam Bakar', 'Es Teh Manis', 'Mie Ayam', 'Risol Mayo'];

export function HeroCrowd() {
  const reduceMotion = useReducedMotion();
  const wallRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const tRef = useRef(0);
  const [typed, setTyped] = useState('');

  const crowd = useMemo(() => BUILD_CROWD(44), []);

  // Cycling menu word + caret blink di bilah ajakan.
  useEffect(() => {
    if (reduceMotion) {
      setTyped(MENU_WORDS[0]);
      return;
    }
    let w = 0;
    let c = 0;
    let deleting = false;
    const id = window.setInterval(() => {
      const word = MENU_WORDS[w];
      if (!deleting) {
        c++;
        setTyped(word.slice(0, c));
        if (c >= word.length) {
          deleting = true;
        }
      } else {
        c--;
        setTyped(word.slice(0, c));
        if (c <= 0) {
          deleting = false;
          w = (w + 1) % MENU_WORDS.length;
        }
      }
    }, 110);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  // Walk engine: translasi horizontal per karakter berbasis rAF dengan wrap-around halus.
  useEffect(() => {
    if (reduceMotion) return;
    const wall = wallRef.current;
    if (!wall) return;

    const cells = Array.from(wall.querySelectorAll<HTMLDivElement>('.crowd-member'));
    const speeds = cells.map((el) => parseFloat(el.dataset.speed || '0'));
    const baseXs = cells.map((el) => parseFloat(el.dataset.baseX || '0'));

    const tick = () => {
      tRef.current += 1;
      const t = tRef.current;
      const vw = (window.innerWidth || 1) / 100;
      const span = 124 * vw; // [-62vw, +62vw]
      cells.forEach((el, i) => {
        const speed = speeds[i];
        const dir = i % 2 === 0 ? 1 : -1;
        const shifted = baseXs[i] * vw + span / 2 + t * speed * dir;
        const x = (((shifted % span) + span) % span) - span / 2;
        const bob = Math.sin(t * 0.06 + i) * 2.2 * speed;
        el.style.transform = `translate3d(calc(-50% + ${x}px), ${bob}px, 0)`;
      });
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [reduceMotion, crowd]);

  return (
    <section className="sajiin-hero crowd-hero">
      <div className="sajiin-hero-glow sajiin-hero-glow-one" aria-hidden="true" />
      <div className="sajiin-hero-glow sajiin-hero-glow-two" aria-hidden="true" />
      <div className="crowd-dome" aria-hidden="true" />

      <div className="crowd-copy-zoom">
        <motion.div
          className="sajiin-hero-copy crowd-copy"
          variants={heroText}
          initial={reduceMotion ? false : 'hidden'}
          animate="show"
        >
          <h1>
            <span className="hero-zoom-word">Rasa <span className="hero-zoom-letter">e</span>nak</span><span className="hero-zoom-comma">,</span>
            <br />
            <span className="crowd-underline-wrap">
              <em>tinggal ambil.</em>
              <svg
                className="crowd-underline"
                viewBox="0 0 520 22"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="sajiin-underline" x1="0" x2="1">
                    <stop stopColor="#e85d04" />
                    <stop offset="0.55" stopColor="#f48c06" />
                    <stop offset="1" stopColor="#fb8500" />
                  </linearGradient>
                </defs>
                <path
                  pathLength={1}
                  d="M6 14C120 4 300 3 514 12"
                  className="crowd-underline-path"
                />
              </svg>
            </span>
          </h1>
          <p>Pesan makanan favoritmu dari Sajiin. Kami siapkan, kamu datang saat sudah siap.</p>
        </motion.div>
      </div>

      <a href="#catalog" className="crowd-ask">
        <span className="crowd-ask-prompt">
          <span className="crowd-ask-label">Mau makan apa hari ini?</span>
          <span className="crowd-ask-input">
            <span className="crowd-ask-typed" aria-live="polite">{typed}</span>
            <span className="crowd-ask-caret" aria-hidden="true" />
          </span>
        </span>
        <span className="crowd-ask-go">
          Lihat menu <ArrowRight size={14} aria-hidden="true" />
        </span>
      </a>

      <div className="crowd-wall" ref={wallRef} aria-hidden="true">
        {crowd.map((member, i) => {
          // Kedalaman: belakang kecil & tinggi (bottom 138px), depan besar & rendah (bottom -58px).
          const widthPx = 116 + member.depth * 118; // 116..234px
          const heightPx = widthPx * 1.32; // 153..309px
          const bottomPx = 138 - member.depth * 196; // +138px (jauh) -> -58px (dekat)
          const z = 10 + Math.round(member.depth * 90); // 10..100
          const speed = 0.35 + member.depth * 0.75;
          const facingLeft = i % 2 !== 0;

          return (
            <div
              className={`crowd-member${facingLeft ? ' is-facing-left' : ''}`}
              key={i}
              data-speed={speed.toFixed(3)}
              data-base-x={member.baseX.toFixed(2)}
              style={{
                '--member-w': `${widthPx.toFixed(1)}px`,
                '--member-h': `${heightPx.toFixed(1)}px`,
                '--member-bottom': `${bottomPx.toFixed(1)}px`,
                zIndex: z,
                opacity: 0.86 + member.depth * 0.14,
                transform: `translate3d(calc(-50% + ${member.baseX.toFixed(2)}vw), 0, 0)`,
              } as React.CSSProperties}
            >
              <Bust person={member} idIndex={i} />
            </div>
          );
        })}
        <div className="crowd-fade" />
      </div>
    </section>
  );
}
