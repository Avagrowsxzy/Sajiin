import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, Check, ClipboardCheck, Clock3, CookingPot, ShoppingBag } from 'lucide-react';

const heroText = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const } },
};

const orderStages = [
  { label: 'Pesanan masuk', detail: 'Diterima dapur Sajiin', time: '00:08', icon: ShoppingBag },
  { label: 'Sedang dimasak', detail: 'Diracik hangat, penuh rasa', time: '02:16', icon: CookingPot },
  { label: 'Siap diambil', detail: 'Pesananmu sudah siap', time: '04:32', icon: ClipboardCheck },
];

// Progres dihitung dari tahap aktif, supaya garis dan kartu tidak saling bertentangan.
const progressFor = (index: number) => ((index + 0.5) / orderStages.length) * 100;

const liveStatus = [
  'Menunggu konfirmasi pesanan…',
  'Dapur mulai mengolah pesananmu…',
  'Pesanan siap, silakan diambil…',
];

export function HeroMarquee() {
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState(0);

  // Siklus status pesanan berjalan terus: masuk -> dimasak -> siap -> ulang.
  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => setStep((prev) => (prev + 1) % orderStages.length), 2200);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const activeIndex = step;

  return (
    <section className="sajiin-hero">
      <div className="sajiin-hero-glow sajiin-hero-glow-one" aria-hidden="true" />
      <div className="sajiin-hero-glow sajiin-hero-glow-two" aria-hidden="true" />
      <motion.div
        className="sajiin-hero-copy"
        variants={heroText}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
      >
        <span className="home-eyebrow"><span className="sajiin-live-dot" /> PESAN. BAYAR. AMBIL.</span>
        <h1>Rasa enak,<br /><em>tinggal ambil.</em></h1>
        <p>Pesan makanan favoritmu dari Sajiin. Kami siapkan, kamu datang saat sudah siap.</p>
        <div className="home-actions">
          <a href="#catalog" className="btn btn-primary home-primary-action inline-flex items-center gap-1.5">
            Lihat Daftar Menu <ArrowDown size={16} />
          </a>
        </div>
      </motion.div>

      <div className="sajiin-order-demo" aria-label="Simulasi status pesanan Sajiin">
        <div className="sajiin-demo-topline">
          <span className="sajiin-demo-live"><i /> PESANAN #SJ-2048</span>
          <span className="sajiin-demo-note">Dari pesan sampai siap diambil</span>
        </div>

        <div className="sajiin-demo-rail" aria-hidden="true">
          <span className="sajiin-demo-rail-fill" style={{ width: `${progressFor(activeIndex)}%` }} />
          <motion.span
            className="sajiin-demo-rail-dot"
            animate={{ left: `${progressFor(activeIndex)}%` }}
            transition={{ type: 'spring', stiffness: 190, damping: 24 }}
          />
        </div>

        <div className="sajiin-demo-stages">
          {orderStages.map((stage, index) => {
            const StageIcon = stage.icon;
            const state = index < activeIndex ? 'done' : index === activeIndex ? 'active' : 'pending';
            return (
              <div className={`sajiin-stage is-${state}`} key={stage.label}>
                <span className="sajiin-stage-icon"><StageIcon size={20} strokeWidth={1.8} /></span>
                <span className="sajiin-stage-copy">
                  <strong>{stage.label}</strong>
                  <small>{stage.detail}</small>
                </span>
                <span className="sajiin-stage-meta">
                  {state === 'done' ? <Check size={14} /> : state === 'active' ? <Clock3 size={14} /> : null}
                  {stage.time}
                </span>
              </div>
            );
          })}
        </div>

        <p className="sajiin-demo-status" aria-live="polite">
          <span className="sajiin-demo-typing">{liveStatus[activeIndex]}</span>
        </p>
      </div>
    </section>
  );
}
