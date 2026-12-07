import { useEffect, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { RoleShell } from './RoleShell';
import {
  UsersRound,
  Utensils,
  ScrollText,
  Settings,
  DatabaseBackup,
  LayoutDashboard,
} from 'lucide-react';

/**
 * Konsol admin bergaya liquid glass.
 * Navigasi ada di top bar (RoleShell), jadi layout ini hanya:
 * stage kaca + spotlight kursor yang menulis --mx/--my pada kartu.
 */
const NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/logs', label: 'Log Aktivitas', icon: ScrollText },
  { to: '/admin/menu', label: 'Menu & Kategori', icon: Utensils },
  { to: '/admin/users', label: 'Pengguna & Role', icon: UsersRound },
  { to: '/admin/settings/payment', label: 'Pembayaran', icon: Settings },
  { to: '/admin/settings/backup', label: 'Backup', icon: DatabaseBackup },
];

export function AdminLayout() {
  const stageRef = useRef<HTMLDivElement>(null);

  // Warnai body dengan kanvas admin selama rute admin aktif,
  // supaya tidak ada strip putih milik tema publik di ujung scroll.
  useEffect(() => {
    document.body.classList.add('admin-canvas');
    return () => document.body.classList.remove('admin-canvas');
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const card = target?.closest?.('.card, .kpi-card, .lg-glass') as HTMLElement | null;
      if (!card || !stage.contains(card)) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    };

    stage.addEventListener('pointermove', onMove, { passive: true });
    return () => stage.removeEventListener('pointermove', onMove);
  }, []);

  return (
    <RoleShell
      roleLabel="Admin"
      accent="admin"
      enhanced
      navItems={NAV.map(({ to, label, icon: Icon }) => ({
        to,
        label,
        icon: <Icon size={15} />,
      }))}
    >
      <div className="lg-stage" ref={stageRef}>
        <Outlet />
      </div>
    </RoleShell>
  );
}
