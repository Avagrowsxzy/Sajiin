import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { ResizableNavbar } from '../components/ui/ResizableNavbar';
import { Button } from '../components/Button';
import { AuthModal } from '../components/ui/AuthModal';
import { Logo } from '../components/Logo';
import { ShoppingBasket } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

export function PublicLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeAuthMode = location.pathname === '/login' ? 'login' : null;
  const [requestedAuthMode, setRequestedAuthMode] = useState<'login' | null>(routeAuthMode);

  useEffect(() => {
    setRequestedAuthMode(routeAuthMode);
  }, [routeAuthMode]);

  const dashboardPath = user?.role_name === 'admin'
    ? '/admin/dashboard'
    : user?.role_name === 'kasir'
      ? '/kasir/dashboard'
      : '/menu';

  const authActions = user ? (
    <Button variant="primary" onClick={() => navigate(dashboardPath)}>
      Dashboard
    </Button>
  ) : (
    <>
      <Button variant="secondary" onClick={() => setRequestedAuthMode('login')}>Masuk</Button>
    </>
  );

  return (
    <div className={location.pathname === '/' ? 'public-layout-landing' : 'public-layout'}>
      <ResizableNavbar
        items={[{ name: 'Menu', to: '/login' }]}
        authActions={authActions}
      />
      <main className="public-main">
        <Outlet />
      </main>
      <AuthModal
        isOpen={requestedAuthMode !== null}
        initialMode={requestedAuthMode || 'login'}
        onClose={() => { setRequestedAuthMode(null); navigate('/'); }}
      />
    </div>
  );
}

export function UserLayout() {
  const { itemCount } = useCart();
  const location = useLocation();
  const reduceMotion = useReducedMotion();

  const navItems = [
    { to: '/menu', label: 'Menu' },
    { to: '/orders', label: 'Pesanan' },
    { to: '/profile', label: 'Profil' },
  ];

  return (
    <div className="buyer-shell">
      <header className="buyer-topbar">
        <Link className="buyer-brand" to="/menu" aria-label="Sajiin, kembali ke menu">
          <span className="buyer-brand-mark"><Logo size={36} /></span>
          <span><strong>Sajiin</strong><small>Pesan, ambil, nikmati.</small></span>
        </Link>
        <nav className="buyer-topnav" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const active = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
            return <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined}>{item.label}</Link>;
          })}
        </nav>
        <motion.div
          className="buyer-cart-tray"
          animate={reduceMotion ? undefined : { scale: itemCount ? [1, 1.07, 1] : 1 }}
          transition={{ duration: 0.28 }}
        >
          <Link to="/cart" aria-label={`Keranjang, ${itemCount} item`}>
            <ShoppingBasket size={18} aria-hidden="true" />
            <span>Keranjang</span>
            {itemCount > 0 && <b>{itemCount > 9 ? '9+' : itemCount}</b>}
          </Link>
        </motion.div>
      </header>
      <main className="buyer-main"><Outlet /></main>
    </div>
  );
}
