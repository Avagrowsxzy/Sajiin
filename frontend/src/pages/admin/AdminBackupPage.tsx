import { useEffect, useState } from 'react';
import { ArchiveRestore, DatabaseBackup, RefreshCw } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useToast } from '../../hooks/useToast';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorState } from '../../components/ErrorState';
import { Modal } from '../../components/Modal';
import { Spinner } from '../../components/Spinner';
import { SectionHeading } from '../../components/ui/SectionHeading';

type Backup = { id: string; size_bytes: number; status: 'ready' | 'failed' | 'restored'; created_at: string; restored_at: string | null };
type RestoreMode = 'missing_only' | 'full';
const formatSize = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

export function AdminBackupPage() {
  const toast = useToast();
  const [backups, setBackups] = useState<Backup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<Backup | null>(null);
  const [mode, setMode] = useState<RestoreMode>('missing_only');
  const [confirmation, setConfirmation] = useState('');

  const load = () => {
    setLoading(true);
    apiClient.get<{ data: Backup[] }>('/admin/backups')
      .then((response) => { setError(null); setBackups(response.data); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat backup'))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const create = async () => {
    try { setBusy(true); await apiClient.post('/admin/backups', {}); toast.success('Backup terenkripsi berhasil dibuat'); load(); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Backup gagal dibuat'); } finally { setBusy(false); }
  };

  const openRestoreModal = (backup: Backup) => {
    if (backup.status !== 'ready') return;
    setTarget(backup);
    setMode('missing_only');
    setConfirmation('');
  };

  const closeRestoreModal = () => {
    if (busy) return;
    setTarget(null);
    setConfirmation('');
  };

  const confirmRestore = async () => {
    if (!target || confirmation !== 'PULIHKAN') return;
    try {
      setBusy(true);
      const res = await apiClient.post<{ data: { message: string } }>(`/admin/backups/${target.id}/restore`, { confirmation, mode });
      toast.success(res.data.message || 'Database berhasil dipulihkan');
      setTarget(null);
      setConfirmation('');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Recovery gagal');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner center size="lg" />;
  if (error) return <ErrorState message={error} retry={load} />;

  return <div>
    <SectionHeading
      eyebrow="SYSTEM CONFIGURATION"
      title="Backup & Recovery"
      description="Backup terenkripsi dibuat otomatis setiap 24 jam dan dapat dibuat manual. Mode default memulihkan tabel/data yang hilang tanpa menimpa data terbaru; rollback penuh tersedia bila tidak ada data operasional lebih baru."
    />
    <Card style={{ marginBottom: 16 }}>
      <Button loading={busy} onClick={create}><DatabaseBackup size={16} /> Buat Backup Sekarang</Button>
    </Card>
    <Card>
      <div className="table-wrap">
        <table>
          <thead><tr><th scope="col">Waktu</th><th scope="col">Ukuran</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
          <tbody>
            {backups.map((backup) => (
              <tr key={backup.id}>
                <td data-label="Waktu">{new Date(backup.created_at).toLocaleString('id-ID')}</td>
                <td data-label="Ukuran">{formatSize(backup.size_bytes)}</td>
                <td data-label="Status">{backup.status}</td>
                <td data-label="Aksi">
                  <Button variant="secondary" disabled={busy || backup.status !== 'ready'} onClick={() => openRestoreModal(backup)}>
                    <ArchiveRestore size={16} /> Pulihkan
                  </Button>
                </td>
              </tr>
            ))}
            {backups.length === 0 && <tr><td colSpan={4}>Belum ada backup.</td></tr>}
          </tbody>
        </table>
      </div>
      <Button variant="secondary" loading={loading} onClick={load} style={{ marginTop: 16 }}>
        <RefreshCw size={16} /> Muat Ulang
      </Button>
    </Card>

    <Modal
      isOpen={Boolean(target)}
      onClose={closeRestoreModal}
      title="Konfirmasi Recovery Database"
      footer={
        <>
          <Button variant="secondary" onClick={closeRestoreModal} disabled={busy}>Batal</Button>
          <Button
            variant={mode === 'full' ? 'danger' : 'primary'}
            loading={busy}
            disabled={confirmation !== 'PULIHKAN'}
            onClick={confirmRestore}
          >
            {mode === 'missing_only' ? 'Pulihkan yang Hilang' : 'Pulihkan Total'}
          </Button>
        </>
      }
    >
      {target && (
        <div style={{ display: 'grid', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 14 }}>
            Snapshot: <strong>{new Date(target.created_at).toLocaleString('id-ID')}</strong> ({formatSize(target.size_bytes)})
          </p>

          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 10, border: '1px solid var(--border, var(--border))', borderRadius: 8, cursor: 'pointer' }}>
            <input type="radio" name="restore-mode" checked={mode === 'missing_only'} onChange={() => setMode('missing_only')} />
            <div>
              <strong>Mode Aman: Pulihkan Tabel &amp; Data yang Hilang (Default)</strong>
              <div style={{ fontSize: 13, opacity: 0.8 }}>Membuat ulang tabel yang terhapus dan menyisipkan baris yang hilang tanpa menimpa atau menghapus data aktif terbaru.</div>
            </div>
          </label>

          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 10, border: '1px solid var(--border, var(--border))', borderRadius: 8, cursor: 'pointer' }}>
            <input type="radio" name="restore-mode" checked={mode === 'full'} onChange={() => setMode('full')} />
            <div>
              <strong>Mode Rollback Penuh: Pulihkan Total Database</strong>
              <div style={{ fontSize: 13, opacity: 0.8 }}>Mengganti seluruh database persis ke kondisi snapshot ini. Membuat backup darurat terlebih dahulu dan ditolak bila ada data operasional lebih baru.</div>
            </div>
          </label>

          <div>
            <label htmlFor="restore-confirm-input" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Ketik <code>PULIHKAN</code> untuk melanjutkan
            </label>
            <input
              id="restore-confirm-input"
              className="input"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder="PULIHKAN"
              autoComplete="off"
            />
          </div>

          <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
            Catatan: jika seluruh database terhapus (<code>DROP DATABASE</code>), jalankan <code>npm run recover:db -- &lt;file.sql.enc&gt;</code> di terminal server.
          </p>
        </div>
      )}
    </Modal>
  </div>;
}
