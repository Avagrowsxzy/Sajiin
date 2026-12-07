import { ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { NotificationBell } from '../components/NotificationBell';
import { ThemeToggle } from '../components/ThemeToggle';
import { Logo } from '../components/Logo';
import { pageTransition } from '../lib/motion';
import { LogOut, Menu, UserRound } from 'lucide-react';

interface RoleNavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

interface RoleShellProps {
  roleLabel: string;
  accent: 'user' | 'admin' | 'kasir';
  navItems: RoleNavItem[];
  children: ReactNode;
  notificationPrefix?: '/orders' | '/admin/orders' | '/kasir/orders';
  /**
   * Konsol admin: layout top-bar (tanpa sidebar), transisi halaman,
   * pill nav bergerak, dan toggle tema.
   * Default false supaya Kasir tidak berubah sama sekali.
   */
  enhanced?: boolean;
  /**
   * Konsol kasir "Modern Bistro POS": floating glass sidebar, header live,
   * dan transisi halaman. Hanya KasirLayout yang mengirim prop ini, jadi
   * Admin (enhanced) dan User (BuyerShell) tidak terpengaruh.
   */
  kasirModern?: boolean;
}

/** Jam & tanggal WIB real-time untuk header kasir. */
function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const time = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);
  const date = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(now);

  return (
    <div className="ksr-clock" aria-label={`Waktu Indonesia Barat ${time}`}>
      <span className="ksr-clock-time">{time}</span>
      <span className="ksr-clock-date">{date} · WIB</span>
    </div>
  );
}

export function RoleShell({
  roleLabel,
  accent,
  navItems,
  children,
  notificationPrefix,
  enhanced = false,
  kasirModern = false,
}: RoleShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Bar admin menyusut saat di-scroll, seperti navbar halaman publik
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);
  useMotionValueEvent(scrollY, 'change', (latest) => setCompact(latest > 40));
  const [desktopOpen, setDesktopOpen] = useState(false);
  const expanded = mobileOpen || desktopOpen;
  const profilePath = accent === 'admin' ? '/admin/profile' : accent === 'kasir' ? '/kasir/profile' : '/profile';

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const isActive = (to: string) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  /* ------------------------------------------------------------------ */
  /* KONSOL KASIR MODERN — floating glass sidebar + header live          */
  /* Di-scope ke kelas ksr-* supaya CSS Admin/User tidak tersentuh.        */
  /* ------------------------------------------------------------------ */
  if (kasirModern) {
    return (
      <div className={`role-shell role-shell-${accent} ksr-shell`}>
        <AnimatePresence>
          {mobileOpen && (
            <motion.button
              key="ksr-backdrop"
              type="button"
              className="ksr-backdrop"
              aria-label="Tutup navigasi"
              onClick={() => setMobileOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            />
          )}
        </AnimatePresence>

        <aside className={`ksr-sidebar${mobileOpen ? ' is-open' : ''}`}>
          <span className="ksr-sidebar-glow" aria-hidden="true" />

          <Link
            to={navItems[0]?.to || '/'}
            className="ksr-brand"
            onClick={() => setMobileOpen(false)}
            aria-label="Sajiin — ke dashboard kasir"
            title="Sajiin"
          >
            <span className="brand-mark brand-mark-logo ksr-brand-mark">
              <Logo size={30} />
            </span>
            <span className="ksr-brand-name">Sajiin</span>
          </Link>

          <span className="ksr-role-chip">Ruang kerja</span>

          <nav className="ksr-nav" aria-label={`Navigasi ${roleLabel}`}>
            {navItems.map((item) => {
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`ksr-nav-item${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  title={item.label}
                >
                  {active && (
                    <motion.span
                      layoutId="ksr-nav-pill"
                      className="ksr-nav-pill"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="ksr-nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="ksr-nav-label">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="ksr-sidebar-footer">
            <Link
              to={profilePath}
              onClick={() => setMobileOpen(false)}
              className="ksr-nav-item"
              title="Profil akun"
            >
              <UserRound className="ksr-nav-icon" size={18} aria-hidden="true" />
              <span className="ksr-nav-label">Profil akun</span>
            </Link>
            <button type="button" onClick={handleLogout} className="ksr-nav-item" title="Keluar">
              <LogOut className="ksr-nav-icon" size={18} aria-hidden="true" />
              <span className="ksr-nav-label">Keluar</span>
            </button>
          </div>
        </aside>

        <main className="ksr-main" id="main-content">
          <header className="ksr-header">
            <button
              type="button"
              className="ksr-menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka navigasi"
              aria-expanded={mobileOpen}
            >
              <Menu size={20} aria-hidden="true" />
            </button>

            <Link to={navItems[0]?.to || '/'} className="ksr-topbar-brand" aria-label="Sajiin, dashboard kasir">
              <span className="brand-mark brand-mark-logo ksr-topbar-mark">
                <Logo size={28} />
              </span>
              <span>
                <strong>Sajiin</strong>
                <small>Operasional takeaway</small>
              </span>
            </Link>

            <nav className="ksr-topbar-nav" aria-label={`Navigasi ${roleLabel}`}>
              {navItems.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined}>
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="ksr-header-actions">
              <LiveClock />
              {notificationPrefix && <NotificationBell orderPathPrefix={notificationPrefix} />}
              <Link to={profilePath} className="ksr-avatar" aria-label="Profil akun" title="Profil akun">
                {(user?.full_name || roleLabel).charAt(0).toUpperCase()}
              </Link>
              <button type="button" className="ksr-logout" onClick={handleLogout} aria-label="Keluar" title="Keluar">
                <LogOut size={17} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="ksr-content">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                variants={pageTransition}
                initial={reduceMotion ? false : 'hidden'}
                animate="show"
                exit={reduceMotion ? undefined : 'exit'}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /* KONSOL ADMIN — top bar: logo kiri, nav tengah, aksi kanan           */
  /* ------------------------------------------------------------------ */
  if (enhanced) {
    return (
      <div className={`role-shell role-shell-${accent} role-shell-topbar`}>
        <a className="adm-skip-link" href="#main-content">
          Lompat ke konten utama
        </a>

        <motion.header
          className={`adm-topbar${compact ? ' is-compact' : ''}`}
          animate={
            reduceMotion
              ? undefined
              : {
                  maxWidth: compact ? 1000 : 1400,
                  borderRadius: compact ? 999 : 18,
                  paddingTop: compact ? 5 : 8,
                  paddingBottom: compact ? 5 : 8,
                }
          }
          transition={{ type: 'spring', stiffness: 260, damping: 30 }}
        >
          <Link
            to={navItems[0]?.to || '/'}
            className="adm-brand"
            aria-label="Sajiin — ke dashboard"
            title="Sajiin"
          >
            <motion.span
              className="brand-mark brand-mark-logo"
              animate={reduceMotion ? undefined : { scale: compact ? 0.82 : 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            >
              <Logo size={34} />
            </motion.span>
          </Link>

          <nav className="adm-topbar-nav" aria-label={`Navigasi ${roleLabel}`}>
            <div className="lg-tabs">
              {navItems.map((item) => {
                const active = isActive(item.to);
                return (
                  <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined}>
                    {active &&
                      (reduceMotion ? (
                        <span className="lg-tab-pill" aria-hidden="true" />
                      ) : (
                        <motion.span
                          className="lg-tab-pill"
                          aria-hidden="true"
                          layoutId="lg-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        />
                      ))}
                    <span className="lg-tab-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="lg-tab-label">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="adm-topbar-actions">
            <ThemeToggle />
            <Link to={profilePath} className="adm-avatar" aria-label="Profil akun" title="Profil akun">
              {(user?.full_name || roleLabel).charAt(0).toUpperCase()}
            </Link>
            <button type="button" className="adm-logout" onClick={handleLogout} aria-label="Keluar" title="Keluar">
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </motion.header>

        <main className="role-main" id="main-content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              className="role-content"
              variants={pageTransition}
              initial={reduceMotion ? false : 'hidden'}
              animate="show"
              exit={reduceMotion ? undefined : 'exit'}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    );
  }

  /* ------------------------------------------------------------------ */
  /* KASIR — layout sidebar (tidak berubah)                              */
  /* ------------------------------------------------------------------ */
  return (
    <div className={`role-shell role-shell-${accent} ${desktopOpen ? 'desktop-expanded' : ''}`}>
      {mobileOpen && (
        <button className="role-sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-label="Tutup navigasi" />
      )}

      <motion.aside
        className={`role-sidebar ${mobileOpen ? 'open' : ''} ${desktopOpen ? 'desktop-expanded' : ''}`}
        animate={{ width: expanded ? 256 : 76 }}
        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        onMouseEnter={() => setDesktopOpen(true)}
        onMouseLeave={() => setDesktopOpen(false)}
      >
        <div className="role-sidebar-brand">
          <Link to={navItems[0]?.to || '/'} onClick={() => setMobileOpen(false)}>
            <span className="brand-mark brand-mark-logo">
              <Logo size={34} />
            </span>
            <motion.span animate={{ opacity: expanded ? 1 : 0, width: expanded ? 'auto' : 0 }}>
              Sajiin
            </motion.span>
          </Link>
          <motion.span
            className="role-chip"
            animate={{ opacity: expanded ? 1 : 0, width: expanded ? 'auto' : 0 }}
          >
            {roleLabel}
          </motion.span>
        </div>

        <nav className="role-nav" aria-label={`Navigasi ${roleLabel}`}>
          {navItems.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={active ? 'active' : ''}
                aria-current={active ? 'page' : undefined}
              >
                <span className="role-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <motion.span animate={{ opacity: expanded ? 1 : 0, width: expanded ? 'auto' : 0 }}>
                  {item.label}
                </motion.span>
              </Link>
            );
          })}
        </nav>

        <div className="role-sidebar-footer">
          <Link to={profilePath} onClick={() => setMobileOpen(false)}>
            <UserRound className="role-nav-icon" size={18} aria-hidden="true" />
            <motion.span animate={{ opacity: expanded ? 1 : 0, width: expanded ? 'auto' : 0 }}>
              Profil akun
            </motion.span>
          </Link>
          <button onClick={handleLogout}>
            <LogOut className="role-nav-icon" size={18} aria-hidden="true" />
            <motion.span animate={{ opacity: expanded ? 1 : 0, width: expanded ? 'auto' : 0 }}>Keluar</motion.span>
          </button>
        </div>
      </motion.aside>

      <main className="role-main" id="main-content">
        <header className="role-header">
          <button
            className="mobile-menu-button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka navigasi"
            aria-expanded={mobileOpen}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div>
            <p className="role-header-kicker">Ruang kerja {roleLabel.toLowerCase()}</p>
            <h1>{user?.full_name || 'Sajiin'}</h1>
          </div>
          <div className="role-header-actions">
            {notificationPrefix && <NotificationBell orderPathPrefix={notificationPrefix} />}
            <span className="role-avatar" aria-hidden="true">
              {(user?.full_name || roleLabel).charAt(0).toUpperCase()}
            </span>
          </div>
        </header>

        <motion.div
          className="role-content"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}
