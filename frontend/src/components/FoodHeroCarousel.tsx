import { useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../lib/api-client';
import { useCart } from '../hooks/useCart';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import type { MenuItem, PaginatedResponse } from '../types';
import { formatCurrency } from '../utils/format';

const PASTEL_COLORS = [
  '#FFD9A8',
  '#FFB8A8',
  '#F5C9A0',
  '#FFE7A0',
  '#F8D6B5',
  '#C9E8B5',
  '#E6CDB5',
  '#FFEDA0',
  '#D4E8B5',
  '#B5E8E0',
  '#E8D4B5',
  '#E8B5D4',
];

function getMenuColor(name: string) {
  const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return PASTEL_COLORS[hash % PASTEL_COLORS.length];
}

export function FoodHeroCarousel() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { updateItemQuantity } = useCart();
  const { user } = useAuth();
  const toast = useToast();

  useEffect(() => {
    let active = true;
    apiClient
      .get<PaginatedResponse<MenuItem>>('/menu?page=1&limit=8', { skipAuth: true })
      .then((response) => {
        if (response.data.length > 0) {
          return response;
        }
        return apiClient.get<PaginatedResponse<MenuItem>>('/menu?page=1&limit=8', { skipAuth: true });
      })
      .then((response) => {
        if (active) setItems(response.data);
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToIndex = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track || items.length === 0) return;

      const nextIndex = (index + items.length) % items.length;
      const slide = track.children[nextIndex] as HTMLElement | undefined;
      if (slide) {
        track.scrollTo({
          left: slide.offsetLeft - track.offsetLeft,
          behavior: reduceMotion ? 'auto' : 'smooth',
        });
        setActiveIndex(nextIndex);
      }
    },
    [items.length, reduceMotion]
  );

  const handleAddToCart = async (item: MenuItem) => {
    if (!user) {
      toast.info('Silakan login terlebih dahulu untuk memesan');
      return;
    }

    if (item.stock < 1) {
      toast.warning('Stok menu tidak mencukupi');
      return;
    }

    try {
      setAddingId(item.id);
      await updateItemQuantity(item.id, 1);
      toast.success(`"${item.name}" ditambahkan ke keranjang`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambahkan ke keranjang');
    } finally {
      setAddingId(null);
    }
  };

  useEffect(() => {
    if (reduceMotion || paused || items.length < 2) return undefined;
    const timer = window.setInterval(() => {
      scrollToIndex(activeIndex + 1);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeIndex, items.length, paused, reduceMotion, scrollToIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;

    let scrollTimeout: ReturnType<typeof setTimeout>;

    const onScroll = () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        const slideWidth = track.children[0]?.clientWidth ?? 0;
        const gap = 16;
        const scrollLeft = track.scrollLeft;
        const index = Math.round(scrollLeft / (slideWidth + gap));
        setActiveIndex(Math.min(Math.max(0, index), items.length - 1));
      }, 60);
    };

    track.addEventListener('scroll', onScroll);
    return () => {
      track.removeEventListener('scroll', onScroll);
      clearTimeout(scrollTimeout);
    };
  }, [items.length]);

  if (items.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      className="spotlight-section"
      aria-roledescription="carousel"
      aria-label="Menu pilihan"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!sectionRef.current?.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <div className="spotlight-header">
        <h2>Menu pilihan</h2>
        <div className="spotlight-arrows">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            aria-label="Menu sebelumnya"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            aria-label="Menu berikutnya"
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        className="spotlight-track"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            scrollToIndex(activeIndex + 1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            scrollToIndex(activeIndex - 1);
          }
        }}
      >
        {items.map((item, index) => (
          <article
            key={item.id}
            className="spotlight-slide"
            style={{ background: getMenuColor(item.name) }}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} dari ${items.length}`}
          >
            <span className="spotlight-slide-media" aria-hidden="true">
              {item.image_url ? (
                <img src={item.image_url} alt="" width="190" height="190" />
              ) : (
                item.name.charAt(0).toUpperCase()
              )}
            </span>
            <div className="spotlight-slide-content">
              <span className="spotlight-badge">Stok: {item.stock}</span>
              <h3>{item.name}</h3>
              <p>{item.description ? item.description.slice(0, 72) + (item.description.length > 72 ? '...' : '') : 'Siap dipesan hari ini.'}</p>
              <p className="spotlight-price">{formatCurrency(item.price)}</p>
              <button
                type="button"
                className="spotlight-add-btn"
                onClick={() => handleAddToCart(item)}
                disabled={item.stock <= 0 || addingId === item.id}
                aria-label={`Tambah ${item.name} ke keranjang`}
              >
                Tambah ke keranjang
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="spotlight-dots" role="group" aria-label="Pilih slide">
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className="spotlight-dot"
            aria-current={index === activeIndex ? 'true' : undefined}
            aria-label={`Slide ${index + 1}`}
            onClick={() => scrollToIndex(index)}
          />
        ))}
      </div>
    </section>
  );
}
