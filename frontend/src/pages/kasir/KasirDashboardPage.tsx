import { ReactNode, useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { apiClient } from '../../lib/api-client';
import { useToast } from '../../hooks/useToast';
import { formatCurrency, formatDate } from '../../utils/format';
import { Badge } from '../../components/Badge';
import { ErrorState } from '../../components/ErrorState';
import { EmptyState } from '../../components/EmptyState';
import type { DashboardSummary, Order, OrderStatus, PaginatedResponse, Payment } from '../../types';
import { SectionHeading } from '../../components/ui/SectionHeading';
import { Skeleton } from '../../components/ui/Skeleton';
import { staggerContainer, staggerItem } from '../../lib/motion';
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  CircleOff,
  ExternalLink,
  ArrowRight,
  ImageIcon,
  X,
} from 'lucide-react';

function getTodayRangeWib() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const start = `${values.year}-${values.month}-${values.day} 00:00:00`;
  const next = new Date(`${values.year}-${values.month}-${values.day}T00:00:00+07:00`);
  next.setDate(next.getDate() + 1);
  const nextParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(next);
  const nextValues = Object.fromEntries(nextParts.map(({ type, value }) => [type, value]));
  return { dateFrom: start, dateTo: `${nextValues.year}-${nextValues.month}-${nextValues.day} 00:00:00` };
}

/** "3 menit lalu" — dipakai di kartu antrian supaya kasir cepat menilai urgensi. */
function relativeTime(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return formatDate(iso);
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'baru saja';
  if (min < 60) return `${min} menit lalu`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return formatDate(iso);
}

/** Angka yang naik pelan saat pertama kali muncul (count-up ringan). */
function CountUp({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(reduceMotion ? value : 0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (reduceMotion) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const duration = 620;
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
      else fromRef.current = value;
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return <>{display}</>;
}

type StatTone = 'blue' | 'amber' | 'red';

const STAT_TONES: Record<StatTone, { bg: string; ink: string }> = {
  blue: { bg: 'rgba(28, 126, 214, 0.12)', ink: '#1c7ed6' },
  amber: { bg: 'rgba(240, 140, 0, 0.14)', ink: '#b35c00' },
  red: { bg: 'rgba(224, 49, 49, 0.12)', ink: '#c92a2a' },
};

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  tone: StatTone;
  hint?: string;
}

function StatCard({ label, value, icon, tone, hint }: StatCardProps) {
  const { bg, ink } = STAT_TONES[tone];
  return (
    <motion.article className="ksr-stat" variants={staggerItem}>
      <div className="ksr-stat-icon" style={{ background: bg, color: ink }} aria-hidden="true">
        {icon}
      </div>
      <div className="ksr-stat-body">
        <span className="ksr-stat-label">{label}</span>
        <span className="ksr-stat-value">
          <CountUp value={value} />
        </span>
        {hint && <span className="ksr-stat-hint">{hint}</span>}
      </div>
    </motion.article>
  );
}

const STATUS_ORDER: OrderStatus[] = [
  'pending',
  'awaiting_confirmation',
  'paid',
  'preparing',
  'ready',
  'completed',
  'cancelled',
];

export function KasirDashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingOrderId, setConfirmingOrderId] = useState<string | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const fetchDashboard = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const { dateFrom, dateTo } = getTodayRangeWib();
      const orderParams = new URLSearchParams({
        page: '1',
        limit: '10',
        date_from: dateFrom,
        date_to: dateTo,
      });
      const summaryParams = new URLSearchParams({ date_from: dateFrom, date_to: dateTo });

      const [summaryRes, ordersRes, paymentsRes] = await Promise.all([
        apiClient.get<{ data: DashboardSummary }>(`/admin/dashboard/summary?${summaryParams.toString()}`),
        apiClient.get<PaginatedResponse<Order>>(`/admin/orders?${orderParams.toString()}`),
        apiClient.get<PaginatedResponse<Payment>>('/admin/payments?page=1&limit=100'),
      ]);

      setSummary(summaryRes.data);
      const paymentByOrder = new Map(paymentsRes.data.map((payment) => [payment.order_id, payment]));
      setRecentOrders(ordersRes.data.map((order) => ({
        ...order,
        payment_id: paymentByOrder.get(order.id)?.id,
        proof_path: paymentByOrder.get(order.id)?.proof_path,
      })));
      setLastSync(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard kasir');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleConfirmPayment = async (orderId: string) => {
    try {
      setConfirmingOrderId(orderId);
      await apiClient.patch(`/admin/orders/${orderId}/confirm-payment`);
      toast.success('Pembayaran berhasil dikonfirmasi');
      await fetchDashboard(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengonfirmasi pembayaran');
    } finally {
      setConfirmingOrderId(null);
    }
  };

  const handleViewProof = async (paymentId: string) => {
    const response = await fetch(`${import.meta.env.VITE_API_URL || '/api/v1'}/payments/${paymentId}/proof`, {
      headers: { Authorization: `Bearer ${apiClient.getAccessToken() || ''}` },
    });
    if (!response.ok) { toast.error('Bukti transfer tidak dapat dibuka'); return; }
    setProofUrl(URL.createObjectURL(await response.blob()));
  };

  useEffect(() => {
    fetchDashboard();
    const timer = window.setInterval(() => fetchDashboard(true), 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchDashboard(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchDashboard]);

  useEffect(() => {
    if (!proofUrl) return;
    return () => URL.revokeObjectURL(proofUrl);
  }, [proofUrl]);

  useEffect(() => {
    if (!proofUrl) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProofUrl(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [proofUrl]);

  if (loading) {
    return (
      <div className="ksr-dashboard" aria-busy="true" aria-label="Memuat dashboard kasir">
        <SectionHeading
          eyebrow="OPERASIONAL"
          title="Dashboard Kasir"
          description="Memuat antrian pesanan hari ini."
        />
        <Skeleton variant="stat" count={3} />
        <Skeleton variant="card" />
        <Skeleton variant="queue" count={3} />
      </div>
    );
  }
  if (error || !summary) return <ErrorState message={error || 'Data tidak tersedia'} retry={fetchDashboard} />;

  const awaiting = summary.orders_by_status.awaiting_confirmation;

  return (
    <div className="ksr-dashboard">
      <SectionHeading
        eyebrow="OPERASIONAL"
        title="Dashboard Kasir"
        description="Pantau antrian pesanan dan kesiapan takeaway tanpa membuka data omzet."
        action={
          <span
            className="ksr-live-status"
            title={
              lastSync
                ? `Sinkron terakhir ${lastSync.toLocaleTimeString('id-ID', { hour12: false })}`
                : undefined
            }
          >
            <span className="ksr-live-dot" aria-hidden="true" />
            Diperbarui otomatis
          </span>
        }
      />

      {awaiting > 0 && (
        <motion.div
          className="ksr-alert"
          role="status"
          initial={reduceMotion ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Clock3 size={18} aria-hidden="true" />
          <span>
            <strong>{awaiting} pembayaran</strong> menunggu konfirmasi kasir.
          </span>
          <button type="button" onClick={() => navigate('/kasir/orders')}>
            Tinjau <ArrowRight size={14} aria-hidden="true" />
          </button>
        </motion.div>
      )}

      <motion.div
        className="ksr-stat-grid"
        variants={staggerContainer(0.07)}
        initial={reduceMotion ? false : 'hidden'}
        animate="show"
      >
        <StatCard
          label="Total Pesanan"
          value={summary.total_orders}
          icon={<ClipboardList size={24} />}
          tone="blue"
          hint="Pesanan hari ini"
        />
        <StatCard
          label="Pesanan Menunggu"
          value={summary.pending_orders}
          icon={<Clock3 size={24} />}
          tone="amber"
          hint="Perlu diproses"
        />
        <StatCard
          label="Menu Habis"
          value={summary.out_of_stock_menu}
          icon={<CircleOff size={24} />}
          tone="red"
          hint="Tandai ketersediaan"
        />
      </motion.div>

      <section className="ksr-panel ksr-status-panel" aria-labelledby="status-summary-title">
        <header className="ksr-panel-head">
          <div>
            <h2 id="status-summary-title">Alur Pesanan</h2>
            <span className="ksr-panel-sub">Ringkasan seluruh pesanan hari ini.</span>
          </div>
          <button type="button" className="ksr-link-button" onClick={() => navigate('/kasir/orders')}>
            Buka pesanan <ArrowRight size={14} aria-hidden="true" />
          </button>
        </header>
        <motion.div
          className="ksr-status-chips"
          variants={staggerContainer(0.045)}
          initial={reduceMotion ? false : 'hidden'}
          animate="show"
        >
          {STATUS_ORDER.map((status) => {
            const count = summary.orders_by_status[status] ?? 0;
            return (
              <motion.div
                key={status}
                className={`ksr-status-chip${count === 0 ? ' is-empty' : ''}`}
                variants={staggerItem}
              >
                <Badge status={status} />
                <strong className="ksr-chip-count">{count}</strong>
              </motion.div>
            );
          })}
        </motion.div>
      </section>

      <section className="ksr-panel ksr-queue-panel" aria-labelledby="order-queue-title">
        <header className="ksr-panel-head">
          <div>
            <h2 id="order-queue-title">Antrian Pesanan</h2>
            <span className="ksr-panel-sub">Pesanan terbaru yang perlu dipantau atau diproses.</span>
          </div>
          <button type="button" className="ksr-link-button" onClick={() => navigate('/kasir/orders')}>
            Semua pesanan <ArrowRight size={14} aria-hidden="true" />
          </button>
        </header>

        {recentOrders.length === 0 ? (
          <EmptyState title="Belum Ada Pesanan" description="Pesanan akan muncul di sini setelah ada pelanggan melakukan checkout." />
        ) : (
          <motion.div
            className="ksr-queue-grid"
            variants={staggerContainer(0.05)}
            initial={reduceMotion ? false : 'hidden'}
            animate="show"
          >
            {recentOrders.map((order) => {
              const needsAction = order.status === 'awaiting_confirmation';
              const paymentProof = order as Order & { payment_id?: string; proof_path?: string };
              return (
                <motion.article
                  key={order.id}
                  className={`ksr-queue-card${needsAction ? ' needs-action' : ''}`}
                  variants={staggerItem}
                  layout
                  whileHover={reduceMotion ? undefined : { y: -3 }}
                >
                  {needsAction && <span className="ksr-action-label">Perlu tindakan</span>}
                  <div className="ksr-queue-top">
                    <div>
                      <strong className="ksr-order-code">{order.order_code}</strong>
                      <span className="ksr-order-time">{relativeTime(order.created_at)}</span>
                    </div>
                    <Badge status={order.status} />
                  </div>

                  <div className="ksr-queue-customer">
                    <span className="ksr-customer-avatar" aria-hidden="true">
                      {(order.user_name || '?').charAt(0).toUpperCase()}
                    </span>
                    <div>
                      <strong>{order.user_name}</strong>
                      <span className="ksr-customer-handle">@{order.user_username}</span>
                    </div>
                  </div>

                  <p className="ksr-queue-items">
                    {order.items?.length
                      ? order.items.map((item) => `${item.quantity}× ${item.menu_name}`).join(', ')
                      : 'Rincian item tidak tersedia'}
                  </p>

                  <div className="ksr-queue-foot">
                    <strong className="ksr-queue-total">{formatCurrency(order.total_amount)}</strong>
                    <button
                      type="button"
                      className="ksr-queue-detail"
                      onClick={() => navigate(`/kasir/orders/${order.id}`)}
                    >
                      Lihat detail <ExternalLink size={13} aria-hidden="true" />
                    </button>
                  </div>

                  {needsAction && (
                    <div className="ksr-queue-actions">
                      {paymentProof.proof_path && (
                        <button
                          type="button"
                          className="btn btn-secondary ksr-action-btn"
                          onClick={() => {
                            const paymentId = paymentProof.payment_id;
                            if (paymentId) handleViewProof(paymentId);
                          }}
                        >
                          <ImageIcon size={15} aria-hidden="true" /> Bukti Transfer
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-primary ksr-action-btn ksr-action-confirm"
                        onClick={() => handleConfirmPayment(order.id)}
                        disabled={confirmingOrderId === order.id}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        {confirmingOrderId === order.id ? 'Mengonfirmasi…' : 'Konfirmasi Pembayaran'}
                      </button>
                    </div>
                  )}
                </motion.article>
              );
            })}
          </motion.div>
        )}
      </section>

      {proofUrl && (
        <div className="ksr-proof-overlay" onClick={() => setProofUrl(null)} role="presentation">
          <motion.div
            className="ksr-proof-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Bukti transfer"
            onClick={(event) => event.stopPropagation()}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.22 }}
          >
            <button type="button" className="ksr-proof-close" onClick={() => setProofUrl(null)} aria-label="Tutup">
              <X size={18} aria-hidden="true" />
            </button>
            <img src={proofUrl} alt="Bukti transfer pelanggan" />
          </motion.div>
        </div>
      )}
    </div>
  );
}
