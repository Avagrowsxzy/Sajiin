import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  DatabaseBackup,
  HardDriveDownload,
  KeyRound,
  ListChecks,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  Utensils,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { formatDate } from '../../utils/format';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { SectionHeading } from '../../components/ui/SectionHeading';
import { Skeleton } from '../../components/Skeleton';
import { Reveal, Stagger, StaggerItem } from '../../components/Reveal';
import type { MenuItem, PaginatedResponse } from '../../types';

/**
 * Dashboard Admin = KONSOL SISTEM.
 *
 * Sesuai PROGRES.md & UI.md: dashboard admin adalah Log Aktivitas Sistem,
 * bukan operasional toko. Omset, pesanan, dan validasi pembayaran adalah
 * ranah Kasir. Admin mengurus jejak audit, katalog, pengguna, konfigurasi,
 * dan backup.
 */

interface AdminUserRow {
  id: string;
  full_name: string;
  username: string;
  role_name: string;
  is_active: boolean;
  locked_until?: string | null;
  created_at: string;
}

interface AuditLogRow {
  id: number;
  actor_name: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  created_at: string;
}

interface BackupRow {
  id: string;
  size_bytes: number;
  status: 'ready' | 'failed' | 'restored';
  created_at: string;
}

function isLocked(user: AdminUserRow): boolean {
  return Boolean(user.locked_until && new Date(user.locked_until) > new Date());
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Belum pernah';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'Baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.round(hours / 24)} hari lalu`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatCard({
  label,
  icon,
  value,
  hint,
  tone = 'neutral',
  index,
}: {
  label: string;
  icon: React.ReactNode;
  value: string;
  hint: string;
  tone?: 'neutral' | 'warn' | 'ok';
  index: number;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="kpi-card"
      initial={reduceMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: index * 0.06, ease: [0.22, 1, 0.36, 1] }}
    >
      <p className="kpi-label">
        <span aria-hidden="true">{icon}</span>
        {label}
      </p>
      <p className="kpi-value">{value}</p>
      <p className={`kpi-delta ${tone === 'warn' ? 'down' : tone === 'ok' ? 'up' : 'flat'}`}>{hint}</p>
    </motion.div>
  );
}

export function AdminDashboardPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categoryCount, setCategoryCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [usersRes, logsRes, backupsRes, menuRes, catRes] = await Promise.allSettled([
      apiClient.get<PaginatedResponse<AdminUserRow>>('/admin/users?page=1&limit=100&include_inactive=true'),
      apiClient.get<{ data: AuditLogRow[]; meta: { total: number } }>('/admin/audit/logs?page=1&limit=8'),
      apiClient.get<{ data: BackupRow[] }>('/admin/backups'),
      apiClient.get<PaginatedResponse<MenuItem>>('/admin/menu?page=1&limit=100'),
      apiClient.get<{ data: { id: number; name: string }[] }>('/admin/categories'),
    ]);

    if (usersRes.status === 'rejected' && logsRes.status === 'rejected' && backupsRes.status === 'rejected') {
      setError('Gagal memuat status sistem. Periksa koneksi ke server.');
      setLoading(false);
      return;
    }

    if (usersRes.status === 'fulfilled') {
      setUsers(usersRes.value.data);
      setUsersTotal(usersRes.value.meta?.total ?? usersRes.value.data.length);
    }
    if (logsRes.status === 'fulfilled') {
      setLogs(logsRes.value.data);
      setLogsTotal(logsRes.value.meta?.total ?? logsRes.value.data.length);
    }
    if (backupsRes.status === 'fulfilled') setBackups(backupsRes.value.data);
    if (menuRes.status === 'fulfilled') setMenu(menuRes.value.data);
    if (catRes.status === 'fulfilled') setCategoryCount(catRes.value.data.length);

    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Stream audit log realtime — inti dashboard admin. Bisa dijeda (WCAG 2.2.2).
  useEffect(() => {
    if (!live) return;
    const controller = new AbortController();
    const token = apiClient.getAccessToken();
    if (!token) return () => controller.abort();

    void fetch('/api/v1/admin/audit/logs/stream', {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok || !response.body) return;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const messages = buffer.split('\n\n');
          buffer = messages.pop() || '';
          for (const message of messages) {
            const data = message.split('\n').find((line) => line.startsWith('data: '))?.slice(6);
            if (!data) continue;
            try {
              const log = JSON.parse(data) as AuditLogRow;
              setLogs((current) => (current.some((item) => item.id === log.id) ? current : [log, ...current].slice(0, 8)));
              setLogsTotal((total) => total + 1);
            } catch {
              /* abaikan potongan yang tidak lengkap */
            }
          }
        }
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [live]);

  const stats = useMemo(() => {
    const active = users.filter((user) => user.is_active).length;
    const inactive = users.length - active;
    const locked = users.filter(isLocked).length;
    const unavailable = menu.filter((item) => item.stock <= 0 || !item.is_available).length;
    const latestBackup = [...backups].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )[0];
    return { active, inactive, locked, unavailable, latestBackup, menuTotal: menu.length };
  }, [users, menu, backups]);

  if (loading) {
    return (
      <div>
        <SectionHeading eyebrow="KONSOL SISTEM" title="Dashboard" description="Memuat status sistem…" />
        <div className="kpi-grid">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="skeleton" style={{ height: 118 }} />
          ))}
        </div>
        <Card>
          <Skeleton rows={6} />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <SectionHeading eyebrow="KONSOL SISTEM" title="Dashboard" description="Status sistem dan jejak audit." />
        <Card>
          <EmptyState
            headingLevel={3}
            title="Status sistem tidak tersedia"
            description={error}
            action={<Button onClick={() => void load()}>Coba lagi</Button>}
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <SectionHeading
        eyebrow="KONSOL SISTEM"
        title="Dashboard"
        description="Jejak audit, kesehatan katalog, akun, dan backup. Operasional toko ada di portal Kasir."
        action={
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            <RefreshCw size={15} aria-hidden="true" /> Muat ulang
          </Button>
        }
      />

      <Stagger className="kpi-grid" stagger={0.07}>
        <StaggerItem>
          <StatCard
            index={0}
            label="Pengguna aktif"
            icon={<Users size={14} />}
            value={String(stats.active)}
            hint={stats.inactive > 0 ? `${stats.inactive} nonaktif` : 'Semua akun aktif'}
            tone={stats.inactive > 0 ? 'warn' : 'ok'}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            index={1}
            label="Akun terkunci"
            icon={<ShieldAlert size={14} />}
            value={String(stats.locked)}
            hint={stats.locked > 0 ? 'Perlu ditinjau' : 'Tidak ada lockout'}
            tone={stats.locked > 0 ? 'warn' : 'ok'}
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            index={2}
            label="Log audit"
            icon={<ListChecks size={14} />}
            value={String(logsTotal)}
            hint="Append-only, read-only"
          />
        </StaggerItem>
        <StaggerItem>
          <StatCard
            index={3}
            label="Snapshot backup"
            icon={<DatabaseBackup size={14} />}
            value={String(backups.length)}
            hint={
              stats.latestBackup
                ? `Terakhir ${relativeTime(stats.latestBackup.created_at)} · ${formatBytes(stats.latestBackup.size_bytes)}`
                : 'Belum ada backup'
            }
            tone={stats.latestBackup ? 'ok' : 'warn'}
          />
        </StaggerItem>
      </Stagger>

      <div className="grid-2">
        <Reveal>
          <Card>
            <div className="adm-toolbar">
              <div>
                <h2 className="adm-text-sm adm-heading-tight">Jejak audit terbaru</h2>
                <p className="adm-text-xs adm-muted">Tindakan penting pengguna dan sistem</p>
              </div>
              <div className="adm-adm-row-actions">
                <span className={`log-live-pill ${live ? '' : 'paused'}`}>
                  {live && <span className="adm-adm-live-dot" aria-hidden="true" />}
                  {live ? 'Live' : 'Jeda'}
                </span>
                <Button variant="secondary" size="sm" onClick={() => setLive((value) => !value)} aria-pressed={!live}>
                  {live ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
                  {live ? 'Jeda' : 'Lanjut'}
                </Button>
              </div>
            </div>

            {logs.length === 0 ? (
              <EmptyState title="Belum ada log" description="Aktivitas sistem akan tercatat di sini." />
            ) : (
              <div className="action-list" aria-live="polite" aria-relevant="additions">
                {logs.slice(0, 6).map((log) => (
                  <div className="action-row" key={log.id}>
                    <span className="action-row-main">
                      <span className="action-row-title">{log.action}</span>
                      <span className="action-row-sub">
                        {log.actor_name || 'System'}
                        {log.entity ? ` · ${log.entity}` : ''} · {formatDate(log.created_at)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="adm-divider" />
            <Link to="/admin/logs" className="btn btn-secondary btn-sm">
              Buka log lengkap
            </Link>
          </Card>
        </Reveal>

        <Reveal delay={0.08}>
          <Card>
            <div className="adm-toolbar">
              <div>
                <h2 className="adm-text-sm adm-heading-tight">Kesehatan data</h2>
                <p className="adm-text-xs adm-muted">Katalog dan akun yang perlu perhatian</p>
              </div>
              {stats.unavailable > 0 && <Badge variant="warning">Perlu tindakan</Badge>}
            </div>

            <div className="action-list">
              <Link className="action-row" to="/admin/menu">
                <span className="action-row-main">
                  <span className="action-row-title">
                    {stats.menuTotal} menu · {categoryCount} kategori
                  </span>
                  <span className="action-row-sub">
                    {stats.unavailable > 0
                      ? `${stats.unavailable} menu tidak tersedia (stok 0 / nonaktif)`
                      : 'Semua menu tersedia'}
                  </span>
                </span>
                <Utensils size={16} aria-hidden="true" />
              </Link>

              <Link className="action-row" to="/admin/users">
                <span className="action-row-main">
                  <span className="action-row-title">{usersTotal} akun terdaftar</span>
                  <span className="action-row-sub">
                    {stats.locked > 0 ? `${stats.locked} terkunci` : 'Tidak ada akun terkunci'}
                    {stats.inactive > 0 ? ` · ${stats.inactive} nonaktif` : ''}
                  </span>
                </span>
                <ShieldCheck size={16} aria-hidden="true" />
              </Link>

              <Link className="action-row" to="/admin/settings/backup">
                <span className="action-row-main">
                  <span className="action-row-title">Backup &amp; recovery</span>
                  <span className="action-row-sub">
                    {backups.length} snapshot · terakhir {relativeTime(stats.latestBackup?.created_at)}
                  </span>
                </span>
                <HardDriveDownload size={16} aria-hidden="true" />
              </Link>

              <Link className="action-row" to="/admin/settings/payment">
                <span className="action-row-main">
                  <span className="action-row-title">Konfigurasi pembayaran</span>
                  <span className="action-row-sub">Rekening transfer &amp; instruksi · tercatat di audit</span>
                </span>
                <KeyRound size={16} aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </Reveal>
      </div>
    </div>
  );
}
