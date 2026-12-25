import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  HardHat,
  ShoppingCart,
  Package,
  ClipboardList,
  FileText,
  CreditCard,
  User,
  LogOut,
  Menu,
  X,
  Home,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

export default function PortalLayout() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/portal', label: 'Home', icon: Home, end: true },
    { to: '/portal/catalog', label: 'Catalog', icon: Package },
    ...(user?.role === 'customer'
      ? [
          { to: '/portal/orders', label: 'My Orders', icon: ClipboardList },
          { to: '/portal/invoices', label: 'Invoices', icon: FileText },
          { to: '/portal/payments', label: 'Payments', icon: CreditCard },
          { to: '/portal/profile', label: 'Profile', icon: User },
        ]
      : []),
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-navy-900 text-white border-b border-white/10 sticky top-0 z-40 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen((o) => !o)}
              className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-white/10"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <NavLink to="/portal" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
                <HardHat className="w-5 h-5 text-teal-400" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight">Apex Steel &amp; Cement</div>
                <div className="text-[11px] text-slate-400">Customer Ordering Portal</div>
              </div>
            </NavLink>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <NavLink
              to="/portal/cart"
              className="relative inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium transition-colors"
            >
              <ShoppingCart className="w-4 h-4 text-teal-300" />
              <span className="hidden sm:inline">Cart</span>
              {count > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-teal-500 text-white">
                  {count}
                </span>
              )}
            </NavLink>

            {user ? (
              <div className="flex items-center gap-2">
                {user.role !== 'customer' && (
                  <NavLink
                    to="/admin/dashboard"
                    className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold"
                  >
                    Admin ERP
                  </NavLink>
                )}
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <NavLink
                to="/login"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold"
              >
                Sign In
              </NavLink>
            )}
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden px-4 pb-4 space-y-1 border-t border-white/10 pt-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
                      isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-white/10'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        <Outlet />
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 text-center text-xs text-slate-500 no-print">
        &copy; {new Date().getFullYear()} Apex Steel &amp; Cement Distributors Pvt. Ltd. &bull; GST-Compliant B2B Portal
      </footer>
    </div>
  );
}
