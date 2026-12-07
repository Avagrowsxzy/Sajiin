import { Fragment, useCallback, useEffect, useState } from 'react';
import { Pause, Play, RefreshCw } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { ErrorState } from '../../components/ErrorState';
import { EmptyState } from '../../components/EmptyState';
import { Pagination } from '../../components/Pagination';
import { SectionHeading } from '../../components/ui/SectionHeading';
import { formatDate } from '../../utils/format';

interface AdminLog {
  id: number;
  actor_name: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  old_value: unknown;
  new_value: unknown;
  ip_address: string | null;
  created_at: string;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

interface ChangedField {
  key: string;
  oldValue: unknown;
  newValue: unknown;
}

function changedFields(log: AdminLog): ChangedField[] {
  const oldValue = asObject(log.old_value);
  const newValue = asObject(log.new_value);
  return [...new Set([...Object.keys(oldValue), ...Object.keys(newValue)])]
    .filter((key) => JSON.stringify(oldValue[key]) !== JSON.stringify(newValue[key]))
    .map((key) => ({ key, oldValue: oldValue[key], newValue: newValue[key] }));
}

function markerLabel(log: AdminLog): string {
  const oldValue = asObject(log.old_value);
  const newValue = asObject(log.new_value);
  const markerKeys = ['name', 'full_name', 'username', 'title', 'menu_name', 'category_name'];
  for (const key of markerKeys) {
    const value = newValue[key] ?? oldValue[key];
    if (value !== undefined && value !== null && value !== '') return String(value);
  }
  return log.entity_id ? `#${log.entity_id}` : '-';
}

function renderValue(value: unknown): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function AdminLogsPage() {
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await apiClient.get<{
        data: AdminLog[];
        meta: { page: number; limit: number; total: number; database_log_available?: boolean };
      }>(`/admin/audit/logs?page=${page}&limit=20`);
      setLogs(response.data);
      setTotalPages(Math.max(1, Math.ceil(response.meta.total / response.meta.limit)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat log aktivitas');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  // Stream realtime — hanya berjalan kalau pengguna tidak menekan "Jeda".
  // Kontrol jeda ini wajib untuk konten yang berubah sendiri (WCAG 2.2.2).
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
              const log = JSON.parse(data) as AdminLog;
              setLogs((current) =>
                current.some((item) => item.id === log.id) ? current : [log, ...current].slice(0, 20),
              );
            } catch {
              /* baris tidak lengkap, abaikan */
            }
          }
        }
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [live]);

  return (
    <div>
      <SectionHeading
        eyebrow="SECURITY TRAIL"
        title="Log Aktivitas Sistem"
        description="Catatan tindakan penting pengguna dan sistem. Hanya-baca."
        action={
          <div className="adm-row-actions">
            <span className={`log-live-pill ${live ? '' : 'paused'}`}>
              {live && <span className="adm-live-dot" aria-hidden="true" />}
              {live ? 'Live' : 'Jeda'}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLive((value) => !value)}
              aria-pressed={!live}
            >
              {live ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              {live ? 'Jeda' : 'Lanjutkan'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void fetchLogs()}>
              <RefreshCw size={14} aria-hidden="true" /> Muat ulang
            </Button>
          </div>
        }
      />

      <Card>
        {loading ? (
          <Skeleton rows={8} />
        ) : error ? (
          <ErrorState message={error} retry={() => void fetchLogs()} />
        ) : logs.length === 0 ? (
          <EmptyState
            headingLevel={3}
            title="Belum Ada Log"
            description="Aktivitas sistem akan dicatat di sini."
          />
        ) : (
          <div className="table-wrapper">
            <table className="table table--stack">
              <caption className="sr-only">Log aktivitas sistem, 20 entri per halaman</caption>
              <thead>
                <tr>
                  <th scope="col">Waktu</th>
                  <th scope="col">Aktor</th>
                  <th scope="col">Aksi</th>
                  <th scope="col">Entitas</th>
                  <th scope="col">IP</th>
                  <th scope="col">Perubahan</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const fields = changedFields(log);
                  const isExpanded = expandedId === log.id;
                  return (
                    <Fragment key={log.id}>
                      <tr>
                        <td data-label="Waktu" className="adm-text-xs adm-muted" style={{ whiteSpace: 'nowrap' }}>
                          {formatDate(log.created_at)}
                        </td>
                        <td data-label="Aktor">{log.actor_name || 'System'}</td>
                        <td data-label="Aksi">
                          <strong>{log.action}</strong>
                        </td>
                        <td data-label="Entitas">
                          {log.entity || '-'}
                          <div className="adm-text-xs adm-muted">{markerLabel(log)}</div>
                        </td>
                        <td data-label="IP" className="adm-text-xs adm-muted">
                          {log.ip_address || '-'}
                        </td>
                        <td data-label="Perubahan">
                          {fields.length === 0 ? (
                            <span className="adm-muted adm-text-xs">Tidak ada perubahan field</span>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setExpandedId(isExpanded ? null : log.id)}
                              aria-expanded={isExpanded}
                              aria-controls={`log-diff-${log.id}`}
                            >
                              {isExpanded ? 'Tutup' : `${fields.length} field`}
                            </Button>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`${log.id}-detail`} className="expandable-row">
                          <td colSpan={6}>
                            <div className="log-diff" id={`log-diff-${log.id}`}>
                              {fields.map((field) => (
                                <div className="log-diff-row" key={field.key}>
                                  <span className="log-diff-key">{field.key}</span>
                                  <span>
                                    <span className="log-diff-old">{renderValue(field.oldValue)}</span>
                                    {' → '}
                                    <span className="log-diff-new">{renderValue(field.newValue)}</span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={setPage}
            label="log aktivitas"
          />
        )}
      </Card>
    </div>
  );
}
